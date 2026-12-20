import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, UPLOADS_DIR } from '../db.mjs';
import { requireAuth } from '../auth.mjs';
import { createOrderSchema } from '../validators.mjs';
import {
  formatProductRow,
  getStoreSettings,
  evaluatePromo,
  createOrderAtomic,
  getOrderById,
} from '../services/orders.mjs';
import { broadcastEvent } from '../sse.mjs';

const router = express.Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `qris-proof-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});
const uploadProof = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      return cb(new Error('Format file harus JPG, PNG, atau WEBP.'));
    }
    cb(null, true);
  },
});

router.get('/settings', (_req, res) => {
  res.json({ settings: getStoreSettings() });
});

router.get('/categories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, slug, description, sort_order, is_active
       FROM categories
       WHERE is_active = 1
       ORDER BY sort_order ASC, name ASC`
    )
    .all();
  res.json({
    categories: rows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description || '',
      sortOrder: c.sort_order,
    })),
  });
});

router.get('/products', (req, res) => {
  const { category = '', search = '', filter = '', sort = 'popular' } = req.query;
  const where = ['p.is_available = 1'];
  const params = [];

  if (category && category !== 'all') {
    where.push('c.slug = ?');
    params.push(String(category));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(p.name LIKE ? OR p.description LIKE ? OR c.name LIKE ?)');
    params.push(q, q, q);
  }
  if (filter === 'best_seller') where.push('p.is_best_seller = 1');
  if (filter === 'featured') where.push('p.is_featured = 1');
  if (filter === 'new') where.push('p.is_new = 1');

  let orderBy = 'p.is_best_seller DESC, p.is_featured DESC, p.id DESC';
  if (sort === 'price_asc') orderBy = 'p.price ASC';
  else if (sort === 'price_desc') orderBy = 'p.price DESC';
  else if (sort === 'newest') orderBy = 'p.is_new DESC, p.created_at DESC';
  else if (sort === 'name') orderBy = 'p.name ASC';

  const rows = db
    .prepare(
      `SELECT p.*, c.name AS category_name, c.slug AS category_slug
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderBy}`
    )
    .all(...params);

  const variantStmt = db.prepare(
    `SELECT * FROM product_variants WHERE product_id = ? AND is_active = 1 ORDER BY is_default DESC, id ASC`
  );
  const products = rows.map((r) => {
    const p = formatProductRow(r, variantStmt.all(r.id));
    // Never expose internal cost_price (HPP) to public customers!
    const { costPrice, ...safe } = p;
    safe.variants = safe.variants.map(({ costDelta, ...sv }) => sv);
    safe.addons = safe.addons.map(({ cost, ...sa }) => sa);
    return safe;
  });

  res.json({ products });
});

router.get('/promotions', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, code, title, description, discount_type, discount_value, min_order_amount, max_discount_amount
       FROM promotions
       WHERE is_active = 1
       ORDER BY id DESC`
    )
    .all();
  res.json({
    promotions: rows.map((p) => ({
      id: p.id,
      code: p.code,
      title: p.title,
      description: p.description || '',
      discountType: p.discount_type,
      discountValue: p.discount_value,
      minOrderAmount: p.min_order_amount,
      maxDiscountAmount: p.max_discount_amount,
    })),
  });
});

router.post('/promotions/validate', (req, res) => {
  const code = String(req.body?.code || '');
  const subtotal = Math.max(0, Number(req.body?.subtotal) || 0);
  const result = evaluatePromo(code, subtotal);
  if (!result.valid) {
    return res.status(400).json({ valid: false, error: result.reason });
  }
  res.json({
    valid: true,
    code: result.promo.code,
    title: result.promo.title,
    discountAmount: result.discountAmount,
  });
});

router.post('/orders', (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pesanan tidak valid.' });
  }
  try {
    const order = createOrderAtomic(parsed.data, req.user || null);
    // Strip internal cost fields from public response
    const { totalCostAmount, ...safeOrder } = order;
    safeOrder.items = safeOrder.items.map(({ unitCost, lineCostTotal, ...it }) => it);
    res.status(201).json({ order: safeOrder });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Gagal membuat pesanan.' });
  }
});

// Track a specific order by orderNumber (clean lookup, no WhatsApp wall)
router.get('/orders/track/:orderNumber', (req, res) => {
  const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
  const row = db.prepare(`SELECT id FROM orders WHERE UPPER(order_number) = ?`).get(orderNumber);
  if (!row) {
    return res.status(404).json({ error: 'Nomor pesanan tidak ditemukan.' });
  }

  const order = getOrderById(row.id);
  const { totalCostAmount, ...safeOrder } = order;
  safeOrder.items = safeOrder.items.map(({ unitCost, lineCostTotal, ...it }) => it);
  res.json({ order: safeOrder });
});

// Customer's order lookup by Atas Nama (customer name), order number, or phone
router.get('/orders/history', (req, res) => {
  const q = String(req.query.q || req.query.name || req.query.phone || '').trim();
  if (q.length < 2) {
    return res.status(400).json({ error: 'Masukkan minimal 2 karakter atas nama atau nomor pesanan.' });
  }
  const like = `%${q}%`;
  const rows = db
    .prepare(
      `SELECT id FROM orders
       WHERE LOWER(customer_name) LIKE LOWER(?)
          OR UPPER(order_number) LIKE UPPER(?)
          OR (customer_phone != '' AND customer_phone LIKE ?)
       ORDER BY created_at DESC
       LIMIT 30`
    )
    .all(like, like, like);

  const orders = rows.map((r) => {
    const o = getOrderById(r.id);
    const { totalCostAmount, ...safe } = o;
    safe.items = safe.items.map(({ unitCost, lineCostTotal, ...it }) => it);
    return safe;
  });
  res.json({ orders });
});

// Upload QRIS payment proof (by order number)
router.post('/orders/:orderNumber/payment-proof', uploadProof.single('proof'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'File bukti pembayaran wajib diunggah.' });
  }
  const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
  const order = db
    .prepare(`SELECT id, order_number FROM orders WHERE UPPER(order_number) = ?`)
    .get(orderNumber);

  if (!order) {
    return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
  }

  const proofUrl = `/uploads/${req.file.filename}`;
  db.prepare(
    `UPDATE payments
     SET proof_url = ?, status = 'awaiting_verification', updated_at = datetime('now')
     WHERE order_id = ?`
  ).run(proofUrl, order.id);

  broadcastEvent('payment:updated', {
    orderNumber: order.order_number,
    orderId: order.id,
    paymentStatus: 'awaiting_verification',
  });

  const updated = getOrderById(order.id);
  const { totalCostAmount, ...safe } = updated;
  safe.items = safe.items.map(({ unitCost, lineCostTotal, ...it }) => it);
  res.json({ order: safe, proofUrl });
});

export default router;
