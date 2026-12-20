import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sbFetch } from '../supabase.mjs';
const UPLOADS_DIR = process.env.NETLIFY
  ? '/tmp/uploads'
  : path.resolve(path.dirname(import.meta.url ? fileURLToPath(import.meta.url) : process.cwd()), '..', '..', 'uploads');
import { requireRole, logActivity } from '../auth-supabase.mjs';
import { expenseSchema, storeSettingsSchema } from '../validators.mjs';
import { getStoreSettings } from '../services/orders-supabase.mjs';
import {
  resolveDateRange,
  getRangeData,
  buildTimeSeries,
  getOwnerDashboardSupabase,
  getProductAnalyticsSupabase,
  buildCategorySales,
  getFinanceSummarySupabase,
} from '../services/analytics-supabase.mjs';
import { broadcastEvent } from '../sse.mjs';

const router = express.Router();
router.use(requireRole('owner'));

const uploadFile = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'].includes(ext) ? ext : '.jpg';
      cb(null, `owner-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
});

router.post('/upload-receipt', uploadFile.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File bukti tidak ditemukan.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

router.post('/upload', uploadFile.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File gambar tidak ditemukan.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

router.get('/dashboard', async (req, res) => {
  try {
    const { range = '30d', from = '', to = '' } = req.query;
    res.json(await getOwnerDashboardSupabase(String(range), String(from), String(to)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/analytics', async (req, res) => {
  try {
    const { range = '30d', from = '', to = '', granularity = 'day' } = req.query;
    const dr = resolveDateRange(String(range), String(from), String(to));
    const [dashboard, data] = await Promise.all([
      getOwnerDashboardSupabase(String(range), String(from), String(to)),
      getRangeData(dr),
    ]);
    const series = buildTimeSeries(data.orders, data.expenses, dr, String(granularity));
    res.json({ dateRange: dashboard.dateRange, granularity, series, comparison: dashboard.comparison, kpis: dashboard.kpis, paymentBreakdown: dashboard.paymentBreakdown });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/products', async (req, res) => {
  try {
    const { range = '30d', from = '', to = '' } = req.query;
    const dr = resolveDateRange(String(range), String(from), String(to));
    const { orders } = await getRangeData(dr);
    res.json({
      dateRange: { range: dr.range, startDate: dr.startDate, endDate: dr.endDate },
      products: await getProductAnalyticsSupabase(orders),
      categories: buildCategorySales(orders),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/transactions', async (req, res) => {
  try {
    const { range = '30d', from = '', to = '', method = 'all', search = '' } = req.query;
    const dr = resolveDateRange(String(range), String(from), String(to));
    const { orders } = await getRangeData(dr);
    let list = orders.map((o) => {
      const p = Array.isArray(o.payments) ? o.payments[0] : o.payments;
      const items = o.order_items || [];
      return {
        id: o.id, order_number: o.order_number, customer_name: o.customer_name, customer_phone: o.customer_phone,
        fulfillment_type: o.fulfillment_type, order_status: o.status, subtotal_amount: o.subtotal_amount,
        discount_amount: o.discount_amount, delivery_fee: o.delivery_fee, total_amount: o.total_amount,
        total_cost_amount: o.total_cost_amount, promo_code: o.promo_code, created_at: o.created_at,
        payment_method: p?.method || null, payment_status: p?.status || null, proof_url: p?.proof_url || null,
        items_summary: items.map((it) => `${it.product_name_snapshot} x${it.quantity}`).join(', '),
        total_qty: items.reduce((s, it) => s + Number(it.quantity || 0), 0),
      };
    });
    if (method !== 'all') list = list.filter((t) => t.payment_method === method);
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter((t) => t.order_number.toLowerCase().includes(q) || t.customer_name.toLowerCase().includes(q));
    }
    res.json({ dateRange: { range: dr.range, startDate: dr.startDate, endDate: dr.endDate }, transactions: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/finance', async (req, res) => {
  try {
    const { range = '30d', from = '', to = '' } = req.query;
    res.json(await getFinanceSummarySupabase(String(range), String(from), String(to)));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/expenses', async (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  try {
    const [created] = await sbFetch('expenses', {
      method: 'POST', prefer: 'return=representation',
      body: { title: d.title, category: d.category, amount: d.amount, expense_date: d.expenseDate, description: d.description || '', receipt_url: d.receiptUrl || null, created_by: req.user.id },
    });
    await logActivity({ actorId: req.user.id, actorRole: req.user.role, actorName: req.user.fullName, action: 'expense.created', entityType: 'expense', entityId: created.id, details: { title: d.title, amount: d.amount } });
    broadcastEvent('finance:updated', { type: 'expense' }, { roles: ['owner'] });
    res.status(201).json({ id: created.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/expenses/:id', async (req, res) => {
  try {
    await sbFetch(`expenses?id=eq.${Number(req.params.id)}`, { method: 'DELETE' });
    broadcastEvent('finance:updated', { type: 'expense' }, { roles: ['owner'] });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/reports', async (req, res) => {
  try {
    const { type = 'daily', range = '30d', from = '', to = '' } = req.query;
    const dr = resolveDateRange(String(range), String(from), String(to));
    const settings = await getStoreSettings();
    if (type === 'stock') {
      const prods = await sbFetch('products?select=sku,name,stock_qty,low_stock_threshold,cost_price,price,categories(name)&order=stock_qty.asc');
      const rows = (prods || []).map((p) => ({
        sku: p.sku, name: p.name, category_name: p.categories?.name || '', stock_qty: p.stock_qty,
        low_stock_threshold: p.low_stock_threshold, cost_price: p.cost_price, price: p.price,
        stock_value: Number(p.stock_qty) * Number(p.cost_price),
        stock_status: p.stock_qty === 0 ? 'Habis' : p.stock_qty <= p.low_stock_threshold ? 'Menipis' : 'Aman',
      }));
      return res.json({ type, storeName: settings.storeName, dateRange: { startDate: dr.startDate, endDate: dr.endDate }, rows });
    }
    const finance = await getFinanceSummarySupabase(String(range), String(from), String(to));
    if (type === 'finance') {
      return res.json({ type, storeName: settings.storeName, dateRange: finance.dateRange, summary: finance.summary, expensesByCategory: finance.expensesByCategory, expenses: finance.expenses });
    }
    const { orders, expenses } = await getRangeData(dr);
    if (type === 'products') {
      return res.json({ type, storeName: settings.storeName, dateRange: { startDate: dr.startDate, endDate: dr.endDate }, rows: await getProductAnalyticsSupabase(orders) });
    }
    const granMap = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' };
    res.json({ type, storeName: settings.storeName, dateRange: { startDate: dr.startDate, endDate: dr.endDate }, summary: finance.summary, rows: buildTimeSeries(orders, expenses, dr, granMap[String(type)] || 'day') });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/settings', async (_req, res) => {
  try {
    const [settings, logs, profiles] = await Promise.all([
      getStoreSettings(),
      sbFetch('activity_logs?order=created_at.desc&limit=50'),
      sbFetch('profiles?select=id,full_name,email,phone,is_active,created_at,roles(name)&order=id.asc'),
    ]);
    const staff = (profiles || [])
      .filter((p) => ['owner', 'admin'].includes(p.roles?.name))
      .map((p) => ({ ...p, role: p.roles?.name }));
    res.json({ settings, logs: logs || [], staff });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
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
    if (d.monthlyRevenueTarget !== undefined) body.monthly_revenue_target = d.monthlyRevenueTarget;
    await sbFetch('store_settings?id=eq.1', { method: 'PATCH', body });
    broadcastEvent('settings:updated', {});
    res.json({ settings: await getStoreSettings() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
