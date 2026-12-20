import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, UPLOADS_DIR } from '../db.mjs';
import { requireRole, logActivity } from '../auth.mjs';
import {
  productSchema,
  categorySchema,
  stockMovementSchema,
  orderStatusSchema,
  paymentVerifySchema,
  storeSettingsSchema,
  promotionSchema,
} from '../validators.mjs';
import {
  formatProductRow,
  getStoreSettings,
  getOrderById,
  updateOrderStatusAtomic,
  verifyPaymentAtomic,
} from '../services/orders.mjs';
import { resolveDateRange, getSalesTimeSeries, getProductAnalytics } from '../services/analytics.mjs';
import { broadcastEvent } from '../sse.mjs';

const router = express.Router();
router.use(requireRole('admin', 'owner'));

const uploadImage = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
      cb(null, `asset-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return cb(new Error('Format gambar harus JPG, PNG, atau WEBP.'));
    }
    cb(null, true);
  },
});

function slugify(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

// Generic authenticated image upload (product images, logo, QRIS)
router.post('/upload', uploadImage.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File gambar tidak ditemukan.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

// Admin dashboard summary
router.get('/dashboard', (_req, res) => {
  const drToday = resolveDateRange('today');
  const dr7d = resolveDateRange('7d');

  const todayStats = db
    .prepare(
      `SELECT
         COUNT(*) AS today_orders,
         COALESCE(SUM(CASE WHEN o.status != 'cancelled' AND (o.status = 'completed' OR p.status = 'paid') THEN o.total_amount ELSE 0 END), 0) AS today_income,
         COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total_amount ELSE 0 END), 0) AS today_sales,
         COALESCE(SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END), 0) AS today_completed
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.created_at BETWEEN ? AND ?`
    )
    .get(drToday.startTs, drToday.endTs);

  const globalQueue = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN o.status = 'pending' THEN 1 ELSE 0 END), 0) AS incoming,
         COALESCE(SUM(CASE WHEN o.status IN ('confirmed','preparing','ready','on_delivery') THEN 1 ELSE 0 END), 0) AS processing,
         COALESCE(SUM(CASE WHEN o.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_total,
         COALESCE(SUM(CASE WHEN o.status != 'cancelled' AND (o.status = 'completed' OR p.status = 'paid') THEN o.total_amount ELSE 0 END), 0) AS total_income
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id`
    )
    .get();

  const awaitingPayments = db
    .prepare(`SELECT COUNT(*) AS c FROM payments WHERE status = 'awaiting_verification'`)
    .get().c;

  const lowStock = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.stock_qty, p.low_stock_threshold, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.stock_qty <= p.low_stock_threshold
       ORDER BY p.stock_qty ASC`
    )
    .all();

  const recentOrders = db
    .prepare(
      `SELECT o.id, o.order_number, o.customer_name, o.status, o.total_amount, o.fulfillment_type,
              o.created_at, p.method AS payment_method, p.status AS payment_status
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       ORDER BY o.created_at DESC
       LIMIT 8`
    )
    .all();

  const recentIncome = db
    .prepare(
      `SELECT o.id, o.order_number, o.customer_name, o.total_amount, o.status,
              o.updated_at, o.created_at, p.method AS payment_method, p.status AS payment_status
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.status != 'cancelled' AND (o.status = 'completed' OR p.status = 'paid')
       ORDER BY o.updated_at DESC, o.id DESC
       LIMIT 8`
    )
    .all();

  res.json({
    kpis: {
      todayOrders: Number(todayStats.today_orders) || 0,
      todaySales: Number(todayStats.today_sales) || 0,
      todayIncome: Number(todayStats.today_income) || 0,
      todayCompleted: Number(todayStats.today_completed) || 0,
      totalIncome: Number(globalQueue.total_income) || 0,
      completedTotal: Number(globalQueue.completed_total) || 0,
      incomingOrders: Number(globalQueue.incoming) || 0,
      processingOrders: Number(globalQueue.processing) || 0,
      awaitingPayments: Number(awaitingPayments) || 0,
      lowStockCount: lowStock.length,
    },
    lowStock,
    topProducts: getProductAnalytics(dr7d).filter((p) => p.qtySold > 0).slice(0, 5),
    salesSeries: getSalesTimeSeries(dr7d, 'day'),
    recentOrders,
    recentIncome,
  });
});

// Categories CRUD
router.get('/categories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS product_count
       FROM categories c
       ORDER BY c.sort_order ASC, c.name ASC`
    )
    .all();
  res.json({
    categories: rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description || '',
      sortOrder: c.sort_order,
      isActive: Boolean(c.is_active),
      productCount: Number(c.product_count) || 0,
    })),
  });
});

router.post('/categories', (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const slug = slugify(parsed.data.name);
  try {
    const info = db
      .prepare(`INSERT INTO categories (name, slug, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)`)
      .run(parsed.data.name, slug, parsed.data.description, parsed.data.sortOrder, parsed.data.isActive ? 1 : 0);
    logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorName: req.user.fullName,
      action: 'category.created',
      entityType: 'category',
      entityId: info.lastInsertRowid,
      details: { name: parsed.data.name },
    });
    broadcastEvent('catalog:updated', { type: 'category' });
    res.status(201).json({ id: Number(info.lastInsertRowid), name: parsed.data.name, slug });
  } catch (err) {
    res.status(409).json({ error: 'Kategori dengan nama tersebut sudah ada.' });
  }
});

router.put('/categories/:id', (req, res) => {
  const id = Number(req.params.id);
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const slug = slugify(parsed.data.name);
  db.prepare(
    `UPDATE categories SET name = ?, slug = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?`
  ).run(parsed.data.name, slug, parsed.data.description, parsed.data.sortOrder, parsed.data.isActive ? 1 : 0, id);
  broadcastEvent('catalog:updated', { type: 'category' });
  res.json({ ok: true });
});

// Products CRUD
router.get('/products', (req, res) => {
  const { search = '', categoryId = '', lowStock = '', page = '1', limit = '20' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR c.name LIKE ?)');
    params.push(q, q, q);
  }
  if (categoryId && categoryId !== 'all') {
    where.push('p.category_id = ?');
    params.push(Number(categoryId));
  }
  if (lowStock === 'true') {
    where.push('p.stock_qty <= p.low_stock_threshold');
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(limit) || 20));
  const offset = (pageNum - 1) * pageSize;

  const total = db
    .prepare(`SELECT COUNT(*) AS c FROM products p JOIN categories c ON c.id = p.category_id WHERE ${where.join(' AND ')}`)
    .get(...params).c;

  const rows = db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  const variantStmt = db.prepare(`SELECT * FROM product_variants WHERE product_id = ? ORDER BY is_default DESC, id ASC`);
  res.json({
    products: rows.map((r) => formatProductRow(r, variantStmt.all(r.id))),
    pagination: { page: pageNum, limit: pageSize, total: Number(total), totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

router.post('/products', (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  const baseSlug = slugify(d.name);
  const exists = db.prepare(`SELECT id FROM products WHERE slug = ?`).get(baseSlug);
  const slug = exists ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
  const stockQty = d.stockQty ?? 0;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const info = db
      .prepare(
        `INSERT INTO products (
          category_id, sku, name, slug, description, image_url,
          price, cost_price, stock_qty, low_stock_threshold,
          is_available, is_best_seller, is_featured, is_new, addons_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        d.categoryId,
        d.sku || null,
        d.name,
        slug,
        d.description,
        d.imageUrl || null,
        d.price,
        d.costPrice,
        stockQty,
        d.lowStockThreshold,
        d.isAvailable ? 1 : 0,
        d.isBestSeller ? 1 : 0,
        d.isFeatured ? 1 : 0,
        d.isNew ? 1 : 0,
        JSON.stringify(d.addons || [])
      );
    const productId = Number(info.lastInsertRowid);

    const insertVar = db.prepare(
      `INSERT INTO product_variants (product_id, name, price_delta, cost_delta, is_default)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const v of d.variants || []) {
      insertVar.run(productId, v.name, v.priceDelta, v.costDelta, v.isDefault ? 1 : 0);
    }

    if (stockQty > 0) {
      db.prepare(
        `INSERT INTO stock_movements (product_id, movement_type, quantity_change, stock_before, stock_after, reference_type, notes, created_by)
         VALUES (?, 'stock_in', ?, 0, ?, 'product_created', 'Stok awal produk baru', ?)`
      ).run(productId, stockQty, stockQty, req.user.id);
    }

    db.exec('COMMIT;');
    logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorName: req.user.fullName,
      action: 'product.created',
      entityType: 'product',
      entityId: productId,
      details: { name: d.name, price: d.price, stockQty },
    });
    broadcastEvent('catalog:updated', { productId });
    res.status(201).json({ id: productId });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: err.message || 'Gagal menambah produk.' });
  }
});

router.put('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Produk tidak ditemukan.' });

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE products
       SET category_id = ?, sku = ?, name = ?, description = ?, image_url = ?,
           price = ?, cost_price = ?, low_stock_threshold = ?,
           is_available = ?, is_best_seller = ?, is_featured = ?, is_new = ?,
           addons_json = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      d.categoryId,
      d.sku || null,
      d.name,
      d.description,
      d.imageUrl !== undefined ? d.imageUrl : existing.image_url,
      d.price,
      d.costPrice,
      d.lowStockThreshold,
      d.isAvailable ? 1 : 0,
      d.isBestSeller ? 1 : 0,
      d.isFeatured ? 1 : 0,
      d.isNew ? 1 : 0,
      JSON.stringify(d.addons || []),
      id
    );

    // Replace variants if supplied
    if (Array.isArray(d.variants)) {
      db.prepare(`DELETE FROM product_variants WHERE product_id = ?`).run(id);
      const insertVar = db.prepare(
        `INSERT INTO product_variants (product_id, name, price_delta, cost_delta, is_default)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (const v of d.variants) {
        insertVar.run(id, v.name, v.priceDelta, v.costDelta, v.isDefault ? 1 : 0);
      }
    }

    db.exec('COMMIT;');
    logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorName: req.user.fullName,
      action: 'product.updated',
      entityType: 'product',
      entityId: id,
      details: { name: d.name, oldPrice: existing.price, newPrice: d.price },
    });
    broadcastEvent('catalog:updated', { productId: id });
    res.json({ ok: true });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: err.message || 'Gagal memperbarui produk.' });
  }
});

router.delete('/products/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare(`SELECT name FROM products WHERE id = ?`).get(id);
  if (!existing) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
  db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
  logActivity({
    actorId: req.user.id,
    actorRole: req.user.role,
    actorName: req.user.fullName,
    action: 'product.deleted',
    entityType: 'product',
    entityId: id,
    details: { name: existing.name },
  });
  broadcastEvent('catalog:updated', { productId: id });
  res.json({ ok: true });
});

// Orders Management
router.get('/orders', (req, res) => {
  const { status = 'all', paymentStatus = 'all', search = '', page = '1', limit = '20' } = req.query;
  const where = ['1=1'];
  const params = [];

  if (status && status !== 'all') {
    where.push('o.status = ?');
    params.push(String(status));
  }
  if (paymentStatus && paymentStatus !== 'all') {
    where.push('p.status = ?');
    params.push(String(paymentStatus));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ?)');
    params.push(q, q, q);
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(limit) || 20));
  const offset = (pageNum - 1) * pageSize;

  const total = db
    .prepare(`SELECT COUNT(*) AS c FROM orders o LEFT JOIN payments p ON p.order_id = o.id WHERE ${where.join(' AND ')}`)
    .get(...params).c;

  const ids = db
    .prepare(
      `SELECT o.id FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE ${where.join(' AND ')}
       ORDER BY o.created_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  res.json({
    orders: ids.map((r) => getOrderById(r.id)),
    pagination: { page: pageNum, limit: pageSize, total: Number(total), totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

router.patch('/orders/:id/status', (req, res) => {
  const parsed = orderStatusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const order = updateOrderStatusAtomic(Number(req.params.id), parsed.data.status, parsed.data.cancellationReason, req.user);
    res.json({ order });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.patch('/orders/:id/payment', (req, res) => {
  const parsed = paymentVerifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const order = verifyPaymentAtomic(Number(req.params.id), parsed.data, req.user);
    res.json({ order });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Inventory & Stock Movements
router.get('/inventory', (req, res) => {
  const { search = '', lowOnly = 'false' } = req.query;
  const where = ['1=1'];
  const params = [];
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR c.name LIKE ?)');
    params.push(q, q, q);
  }
  if (lowOnly === 'true') {
    where.push('p.stock_qty <= p.low_stock_threshold');
  }
  const products = db
    .prepare(
      `SELECT p.id, p.sku, p.name, p.image_url, p.stock_qty, p.low_stock_threshold,
              p.cost_price, p.price, p.is_available, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY (p.stock_qty <= p.low_stock_threshold) DESC, p.stock_qty ASC, p.name ASC`
    )
    .all(...params);

  const movements = db
    .prepare(
      `SELECT sm.*, p.name AS product_name, p.sku, pr.full_name AS actor_name
       FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id
       LEFT JOIN profiles pr ON pr.id = sm.created_by
       ORDER BY sm.created_at DESC, sm.id DESC
       LIMIT 100`
    )
    .all();

  res.json({ products, movements });
});

router.post('/inventory/movements', (req, res) => {
  const parsed = stockMovementSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const { productId, movementType, quantity, notes } = parsed.data;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const product = db.prepare(`SELECT id, name, stock_qty FROM products WHERE id = ?`).get(productId);
    if (!product) throw Object.assign(new Error('Produk tidak ditemukan.'), { status: 404 });

    let nextStock = product.stock_qty;
    let delta = 0;
    if (movementType === 'stock_in') {
      if (quantity <= 0) throw Object.assign(new Error('Jumlah stok masuk harus lebih dari 0.'), { status: 400 });
      delta = quantity;
      nextStock = product.stock_qty + quantity;
    } else if (movementType === 'stock_out') {
      if (quantity <= 0) throw Object.assign(new Error('Jumlah stok keluar harus lebih dari 0.'), { status: 400 });
      if (quantity > product.stock_qty) {
        throw Object.assign(
          new Error(`Stok tidak boleh menjadi negatif. Stok saat ini: ${product.stock_qty}.`),
          { status: 400 }
        );
      }
      delta = -quantity;
      nextStock = product.stock_qty - quantity;
    } else if (movementType === 'adjustment') {
      if (quantity < 0) throw Object.assign(new Error('Stok penyesuaian tidak boleh negatif.'), { status: 400 });
      nextStock = quantity;
      delta = quantity - product.stock_qty;
    }

    db.prepare(`UPDATE products SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?`).run(nextStock, productId);
    db.prepare(
      `INSERT INTO stock_movements (product_id, movement_type, quantity_change, stock_before, stock_after, reference_type, notes, created_by)
       VALUES (?, ?, ?, ?, ?, 'manual', ?, ?)`
    ).run(productId, movementType, delta, product.stock_qty, nextStock, notes || 'Penyesuaian stok admin', req.user.id);

    db.exec('COMMIT;');
    logActivity({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorName: req.user.fullName,
      action: 'inventory.updated',
      entityType: 'product',
      entityId: productId,
      details: { name: product.name, movementType, before: product.stock_qty, after: nextStock },
    });
    broadcastEvent('stock:updated', { productId, stockQty: nextStock });
    res.status(201).json({ stockBefore: product.stock_qty, stockAfter: nextStock, delta });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Transactions listing
router.get('/transactions', (req, res) => {
  const { method = 'all', paymentStatus = 'all', search = '', range = '30d', from = '', to = '' } = req.query;
  const dr = resolveDateRange(String(range), String(from), String(to));
  const where = ['o.created_at BETWEEN ? AND ?'];
  const params = [dr.startTs, dr.endTs];

  if (method !== 'all') {
    where.push('p.method = ?');
    params.push(String(method));
  }
  if (paymentStatus !== 'all') {
    where.push('p.status = ?');
    params.push(String(paymentStatus));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(o.order_number LIKE ? OR o.customer_name LIKE ? OR p.reference_code LIKE ?)');
    params.push(q, q, q);
  }

  const rows = db
    .prepare(
      `SELECT o.id, o.order_number, o.customer_name, o.customer_phone, o.fulfillment_type,
              o.status AS order_status, o.total_amount, o.subtotal_amount, o.discount_amount,
              o.delivery_fee, o.created_at,
              p.method AS payment_method, p.status AS payment_status, p.proof_url, p.reference_code, p.verified_at,
              (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE ${where.join(' AND ')}
       ORDER BY o.created_at DESC
       LIMIT 300`
    )
    .all(...params);

  res.json({ transactions: rows, dateRange: { startDate: dr.startDate, endDate: dr.endDate } });
});

// Settings & Promotions
router.get('/settings', (_req, res) => {
  res.json({ settings: getStoreSettings() });
});

router.put('/settings', (req, res) => {
  const parsed = storeSettingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  const current = db.prepare(`SELECT * FROM store_settings WHERE id = 1`).get();

  db.prepare(
    `UPDATE store_settings
     SET store_name = ?, tagline = ?, logo_url = ?, phone = ?, address = ?, open_hours = ?,
         is_open = ?, delivery_enabled = ?, pickup_enabled = ?, delivery_fee = ?, free_delivery_min = ?,
         cod_enabled = ?, qris_enabled = ?, qris_image_url = ?, qris_merchant_name = ?,
         promo_banner_title = ?, promo_banner_subtitle = ?, promo_banner_active = ?,
         updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    d.storeName ?? current.store_name,
    d.tagline ?? current.tagline,
    d.logoUrl !== undefined ? d.logoUrl : current.logo_url,
    d.phone ?? current.phone,
    d.address ?? current.address,
    d.openHours ?? current.open_hours,
    d.isOpen !== undefined ? (d.isOpen ? 1 : 0) : current.is_open,
    d.deliveryEnabled !== undefined ? (d.deliveryEnabled ? 1 : 0) : current.delivery_enabled,
    d.pickupEnabled !== undefined ? (d.pickupEnabled ? 1 : 0) : current.pickup_enabled,
    d.deliveryFee ?? current.delivery_fee,
    d.freeDeliveryMin ?? current.free_delivery_min,
    d.codEnabled !== undefined ? (d.codEnabled ? 1 : 0) : current.cod_enabled,
    d.qrisEnabled !== undefined ? (d.qrisEnabled ? 1 : 0) : current.qris_enabled,
    d.qrisImageUrl !== undefined ? d.qrisImageUrl : current.qris_image_url,
    d.qrisMerchantName ?? current.qris_merchant_name,
    d.promoBannerTitle ?? current.promo_banner_title,
    d.promoBannerSubtitle ?? current.promo_banner_subtitle,
    d.promoBannerActive !== undefined ? (d.promoBannerActive ? 1 : 0) : current.promo_banner_active
  );

  logActivity({
    actorId: req.user.id,
    actorRole: req.user.role,
    actorName: req.user.fullName,
    action: 'settings.updated',
    entityType: 'store_settings',
    entityId: 1,
  });
  broadcastEvent('settings:updated', {});
  res.json({ settings: getStoreSettings() });
});

router.get('/promotions', (_req, res) => {
  const rows = db.prepare(`SELECT * FROM promotions ORDER BY id DESC`).all();
  res.json({ promotions: rows });
});

router.post('/promotions', (req, res) => {
  const parsed = promotionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  try {
    const info = db
      .prepare(
        `INSERT INTO promotions (code, title, description, discount_type, discount_value, min_order_amount, max_discount_amount, starts_at, ends_at, usage_limit, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        d.code,
        d.title,
        d.description,
        d.discountType,
        d.discountValue,
        d.minOrderAmount,
        d.maxDiscountAmount || null,
        d.startsAt || null,
        d.endsAt || null,
        d.usageLimit || null,
        d.isActive ? 1 : 0
      );
    broadcastEvent('catalog:updated', { type: 'promotion' });
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Kode promo sudah digunakan.' });
  }
});

router.patch('/promotions/:id/toggle', (req, res) => {
  const id = Number(req.params.id);
  db.prepare(`UPDATE promotions SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END WHERE id = ?`).run(id);
  broadcastEvent('catalog:updated', { type: 'promotion' });
  res.json({ ok: true });
});

router.delete('/promotions/:id', (req, res) => {
  db.prepare(`DELETE FROM promotions WHERE id = ?`).run(Number(req.params.id));
  broadcastEvent('catalog:updated', { type: 'promotion' });
  res.json({ ok: true });
});

export default router;
