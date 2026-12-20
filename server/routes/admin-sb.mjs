import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sbFetch, slugify } from '../supabase.mjs';
const UPLOADS_DIR = process.env.NETLIFY
  ? '/tmp/uploads'
  : path.resolve(path.dirname(import.meta.url ? fileURLToPath(import.meta.url) : process.cwd()), '..', '..', 'uploads');
import { requireRole, logActivity } from '../auth-supabase.mjs';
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
  formatProduct,
  getStoreSettings,
  formatOrderRow,
  updateOrderStatusSupabase,
  verifyPaymentSupabase,
} from '../services/orders-supabase.mjs';
import {
  resolveDateRange,
  getRangeData,
  buildTimeSeries,
  getProductAnalyticsSupabase,
} from '../services/analytics-supabase.mjs';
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
});

router.post('/upload', uploadImage.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File gambar tidak ditemukan.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

router.get('/dashboard', async (_req, res) => {
  try {
    const drToday = resolveDateRange('today');
    const dr7d = resolveDateRange('7d');
    const [allOrders, prods, weekData] = await Promise.all([
      sbFetch('orders?select=id,order_number,customer_name,status,total_amount,fulfillment_type,created_at,updated_at,payments(method,status)&order=created_at.desc&limit=500'),
      sbFetch('products?select=id,name,sku,stock_qty,low_stock_threshold,categories(name)&order=stock_qty.asc'),
      getRangeData(dr7d),
    ]);

    const orders = allOrders || [];
    const todayPrefix = drToday.startDate;
    let todayOrders = 0;
    let todaySales = 0;
    let todayIncome = 0;
    let todayCompleted = 0;
    let incomingOrders = 0;
    let processingOrders = 0;
    let completedTotal = 0;
    let totalIncome = 0;
    let awaitingPayments = 0;
    const recentIncome = [];

    for (const o of orders) {
      const pay = Array.isArray(o.payments) ? o.payments[0] : o.payments;
      const isPaidOrDone = o.status !== 'cancelled' && (o.status === 'completed' || pay?.status === 'paid');
      const isToday = String(o.created_at || '').slice(0, 10) === todayPrefix;

      if (isToday) {
        todayOrders += 1;
        if (o.status !== 'cancelled') todaySales += Number(o.total_amount) || 0;
        if (isPaidOrDone) todayIncome += Number(o.total_amount) || 0;
        if (o.status === 'completed') todayCompleted += 1;
      }
      if (o.status === 'pending') incomingOrders += 1;
      if (['confirmed', 'preparing', 'ready', 'on_delivery'].includes(o.status)) processingOrders += 1;
      if (o.status === 'completed') completedTotal += 1;
      if (isPaidOrDone) {
        totalIncome += Number(o.total_amount) || 0;
        if (recentIncome.length < 8) {
          recentIncome.push({
            id: o.id,
            order_number: o.order_number,
            customer_name: o.customer_name,
            total_amount: o.total_amount,
            status: o.status,
            updated_at: o.updated_at,
            created_at: o.created_at,
            payment_method: pay?.method || null,
            payment_status: pay?.status || null,
          });
        }
      }
      if (pay?.status === 'awaiting_verification') awaitingPayments += 1;
    }

    const lowStock = (prods || [])
      .filter((p) => Number(p.stock_qty) <= Number(p.low_stock_threshold))
      .map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        stock_qty: p.stock_qty,
        low_stock_threshold: p.low_stock_threshold,
        category_name: p.categories?.name || '',
      }));

    const topProducts = (await getProductAnalyticsSupabase(weekData.orders)).filter((p) => p.qtySold > 0).slice(0, 5);
    const salesSeries = buildTimeSeries(weekData.orders, weekData.expenses, dr7d, 'day');

    res.json({
      kpis: { todayOrders, todaySales, todayIncome, todayCompleted, totalIncome, completedTotal, incomingOrders, processingOrders, awaitingPayments, lowStockCount: lowStock.length },
      lowStock,
      topProducts,
      salesSeries,
      recentOrders: orders.slice(0, 8).map((o) => {
        const pay = Array.isArray(o.payments) ? o.payments[0] : o.payments;
        return { ...o, payment_method: pay?.method || null, payment_status: pay?.status || null };
      }),
      recentIncome,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Categories
router.get('/categories', async (_req, res) => {
  try {
    const [cats, prods] = await Promise.all([
      sbFetch('categories?order=sort_order.asc,name.asc'),
      sbFetch('products?select=category_id'),
    ]);
    const counts = new Map();
    for (const p of prods || []) counts.set(p.category_id, (counts.get(p.category_id) || 0) + 1);
    res.json({
      categories: (cats || []).map((c) => ({
        id: c.id, name: c.name, slug: c.slug, description: c.description || '',
        sortOrder: c.sort_order, isActive: Boolean(c.is_active), productCount: counts.get(c.id) || 0,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/categories', async (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const [created] = await sbFetch('categories', {
      method: 'POST', prefer: 'return=representation',
      body: { name: parsed.data.name, slug: slugify(parsed.data.name), description: parsed.data.description, sort_order: parsed.data.sortOrder, is_active: parsed.data.isActive },
    });
    broadcastEvent('catalog:updated', { type: 'category' });
    res.status(201).json({ id: created.id, name: created.name, slug: created.slug });
  } catch (err) {
    res.status(409).json({ error: 'Kategori sudah ada atau gagal disimpan.' });
  }
});

// Products CRUD
router.get('/products', async (req, res) => {
  try {
    const { search = '', categoryId = '', lowStock = '' } = req.query;
    const rows = await sbFetch('products?select=*,categories(name,slug),product_variants(*)&order=id.desc');
    let list = (rows || []).map(formatProduct);
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.categoryName.toLowerCase().includes(q));
    }
    if (categoryId && categoryId !== 'all') list = list.filter((p) => p.categoryId === Number(categoryId));
    if (lowStock === 'true') list = list.filter((p) => p.stockQty <= p.lowStockThreshold);
    res.json({ products: list, pagination: { page: 1, limit: list.length || 20, total: list.length, totalPages: 1 } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/products', async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  try {
    const slug = `${slugify(d.name)}-${Date.now().toString().slice(-4)}`;
    const [created] = await sbFetch('products', {
      method: 'POST', prefer: 'return=representation',
      body: {
        category_id: d.categoryId, sku: d.sku || null, name: d.name, slug,
        description: d.description, image_url: d.imageUrl || null, price: d.price,
        cost_price: d.costPrice, stock_qty: d.stockQty ?? 0, low_stock_threshold: d.lowStockThreshold,
        is_available: d.isAvailable, is_best_seller: d.isBestSeller, is_featured: d.isFeatured,
        is_new: d.isNew, addons_json: d.addons || [],
      },
    });
    if ((d.variants || []).length > 0) {
      await sbFetch('product_variants', {
        method: 'POST',
        body: d.variants.map((v) => ({ product_id: created.id, name: v.name, price_delta: v.priceDelta, cost_delta: v.costDelta, is_default: Boolean(v.isDefault) })),
      });
    }
    await logActivity({ actorId: req.user.id, actorRole: req.user.role, actorName: req.user.fullName, action: 'product.created', entityType: 'product', entityId: created.id, details: { name: d.name } });
    broadcastEvent('catalog:updated', { productId: created.id });
    res.status(201).json({ id: created.id });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  try {
    await sbFetch(`products?id=eq.${id}`, {
      method: 'PATCH',
      body: {
        category_id: d.categoryId, sku: d.sku || null, name: d.name, description: d.description,
        image_url: d.imageUrl !== undefined ? d.imageUrl : null, price: d.price, cost_price: d.costPrice,
        low_stock_threshold: d.lowStockThreshold, is_available: d.isAvailable, is_best_seller: d.isBestSeller,
        is_featured: d.isFeatured, is_new: d.isNew, addons_json: d.addons || [], updated_at: new Date().toISOString(),
      },
    });
    if (Array.isArray(d.variants)) {
      await sbFetch(`product_variants?product_id=eq.${id}`, { method: 'DELETE' });
      if (d.variants.length > 0) {
        await sbFetch('product_variants', {
          method: 'POST',
          body: d.variants.map((v) => ({ product_id: id, name: v.name, price_delta: v.priceDelta, cost_delta: v.costDelta, is_default: Boolean(v.isDefault) })),
        });
      }
    }
    broadcastEvent('catalog:updated', { productId: id });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/products/:id', async (req, res) => {
  try {
    await sbFetch(`products?id=eq.${Number(req.params.id)}`, { method: 'DELETE' });
    broadcastEvent('catalog:updated', { productId: Number(req.params.id) });
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Orders Management
router.get('/orders', async (req, res) => {
  try {
    const { status = 'all', search = '' } = req.query;
    const rows = await sbFetch('orders?select=*,order_items(*),payments(*)&order=created_at.desc&limit=100');
    let list = (rows || []).map(formatOrderRow);
    if (status && status !== 'all') list = list.filter((o) => o.status === String(status));
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter((o) => o.orderNumber.toLowerCase().includes(q) || o.customerName.toLowerCase().includes(q) || o.customerPhone.toLowerCase().includes(q));
    }
    res.json({ orders: list, pagination: { page: 1, limit: 100, total: list.length, totalPages: 1 } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/orders/:id/status', async (req, res) => {
  const parsed = orderStatusSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const order = await updateOrderStatusSupabase(Number(req.params.id), parsed.data.status, parsed.data.cancellationReason, req.user);
    res.json({ order });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

router.patch('/orders/:id/payment', async (req, res) => {
  const parsed = paymentVerifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  try {
    const order = await verifyPaymentSupabase(Number(req.params.id), parsed.data, req.user);
    res.json({ order });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Inventory
router.get('/inventory', async (req, res) => {
  try {
    const { search = '', lowOnly = 'false' } = req.query;
    const [prods, moves] = await Promise.all([
      sbFetch('products?select=id,sku,name,image_url,stock_qty,low_stock_threshold,cost_price,price,is_available,categories(name)&order=stock_qty.asc'),
      sbFetch('stock_movements?select=*,products(name,sku),profiles(full_name)&order=created_at.desc&limit=100'),
    ]);
    let list = (prods || []).map((p) => ({ ...p, category_name: p.categories?.name || '' }));
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q));
    }
    if (lowOnly === 'true') list = list.filter((p) => Number(p.stock_qty) <= Number(p.low_stock_threshold));
    res.json({
      products: list,
      movements: (moves || []).map((m) => ({ ...m, product_name: m.products?.name || '', sku: m.products?.sku || '', actor_name: m.profiles?.full_name || '' })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/inventory/movements', async (req, res) => {
  const parsed = stockMovementSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const { productId, movementType, quantity, notes } = parsed.data;
  try {
    const [p] = await sbFetch(`products?id=eq.${productId}&select=id,name,stock_qty`);
    if (!p) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    let nextStock = Number(p.stock_qty);
    let delta = 0;
    if (movementType === 'stock_in') { delta = quantity; nextStock += quantity; }
    else if (movementType === 'stock_out') {
      if (quantity > nextStock) return res.status(400).json({ error: `Stok tidak boleh negatif. Tersisa ${nextStock}.` });
      delta = -quantity; nextStock -= quantity;
    } else {
      nextStock = quantity; delta = quantity - Number(p.stock_qty);
    }
    await sbFetch(`products?id=eq.${productId}`, { method: 'PATCH', body: { stock_qty: nextStock, updated_at: new Date().toISOString() } });
    await sbFetch('stock_movements', {
      method: 'POST',
      body: { product_id: productId, movement_type: movementType, quantity_change: delta, stock_before: p.stock_qty, stock_after: nextStock, reference_type: 'manual', notes: notes || 'Penyesuaian admin', created_by: req.user.id },
    });
    broadcastEvent('stock:updated', { productId, stockQty: nextStock });
    res.status(201).json({ stockBefore: p.stock_qty, stockAfter: nextStock, delta });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/transactions', async (req, res) => {
  try {
    const { range = '30d', from = '', to = '', method = 'all', paymentStatus = 'all', search = '' } = req.query;
    const dr = resolveDateRange(String(range), String(from), String(to));
    const { orders } = await getRangeData(dr);
    let list = orders.map((o) => {
      const p = Array.isArray(o.payments) ? o.payments[0] : o.payments;
      return {
        id: o.id, order_number: o.order_number, customer_name: o.customer_name, customer_phone: o.customer_phone,
        fulfillment_type: o.fulfillment_type, order_status: o.status, total_amount: o.total_amount,
        subtotal_amount: o.subtotal_amount, discount_amount: o.discount_amount, delivery_fee: o.delivery_fee,
        created_at: o.created_at, payment_method: p?.method || null, payment_status: p?.status || null,
        proof_url: p?.proof_url || null, reference_code: p?.reference_code || null,
      };
    });
    if (method !== 'all') list = list.filter((t) => t.payment_method === method);
    if (paymentStatus !== 'all') list = list.filter((t) => t.payment_status === paymentStatus);
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter((t) => t.order_number.toLowerCase().includes(q) || t.customer_name.toLowerCase().includes(q));
    }
    res.json({ transactions: list, dateRange: { startDate: dr.startDate, endDate: dr.endDate } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/settings', async (_req, res) => {
  try { res.json({ settings: await getStoreSettings() }); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.put('/settings', async (req, res) => {
  const parsed = storeSettingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  try {
    const body = { updated_at: new Date().toISOString() };
    if (d.storeName !== undefined) body.store_name = d.storeName;
    if (d.tagline !== undefined) body.tagline = d.tagline;
    if (d.logoUrl !== undefined) body.logo_url = d.logoUrl;
    if (d.phone !== undefined) body.phone = d.phone;
    if (d.address !== undefined) body.address = d.address;
    if (d.openHours !== undefined) body.open_hours = d.openHours;
    if (d.isOpen !== undefined) body.is_open = d.isOpen;
    if (d.deliveryEnabled !== undefined) body.delivery_enabled = d.deliveryEnabled;
    if (d.pickupEnabled !== undefined) body.pickup_enabled = d.pickupEnabled;
    if (d.deliveryFee !== undefined) body.delivery_fee = d.deliveryFee;
    if (d.freeDeliveryMin !== undefined) body.free_delivery_min = d.freeDeliveryMin;
    if (d.codEnabled !== undefined) body.cod_enabled = d.codEnabled;
    if (d.qrisEnabled !== undefined) body.qris_enabled = d.qrisEnabled;
    if (d.qrisImageUrl !== undefined) body.qris_image_url = d.qrisImageUrl;
    if (d.qrisMerchantName !== undefined) body.qris_merchant_name = d.qrisMerchantName;
    if (d.promoBannerTitle !== undefined) body.promo_banner_title = d.promoBannerTitle;
    if (d.promoBannerSubtitle !== undefined) body.promo_banner_subtitle = d.promoBannerSubtitle;
    if (d.promoBannerActive !== undefined) body.promo_banner_active = d.promoBannerActive;
    await sbFetch('store_settings?id=eq.1', { method: 'PATCH', body });
    broadcastEvent('settings:updated', {});
    res.json({ settings: await getStoreSettings() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/promotions', async (_req, res) => {
  try { res.json({ promotions: await sbFetch('promotions?order=id.desc') }); } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/promotions', async (req, res) => {
  const parsed = promotionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  try {
    const [created] = await sbFetch('promotions', {
      method: 'POST', prefer: 'return=representation',
      body: { code: d.code, title: d.title, description: d.description, discount_type: d.discountType, discount_value: d.discountValue, min_order_amount: d.minOrderAmount, max_discount_amount: d.maxDiscountAmount || null, is_active: d.isActive },
    });
    broadcastEvent('catalog:updated', { type: 'promotion' });
    res.status(201).json({ id: created.id });
  } catch (err) {
    res.status(409).json({ error: 'Kode promo sudah digunakan.' });
  }
});

router.patch('/promotions/:id/toggle', async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [p] = await sbFetch(`promotions?id=eq.${id}&select=is_active`);
    await sbFetch(`promotions?id=eq.${id}`, { method: 'PATCH', body: { is_active: !p?.is_active } });
    broadcastEvent('catalog:updated', { type: 'promotion' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/promotions/:id', async (req, res) => {
  try {
    await sbFetch(`promotions?id=eq.${Number(req.params.id)}`, { method: 'DELETE' });
    broadcastEvent('catalog:updated', { type: 'promotion' });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
