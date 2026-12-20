import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, UPLOADS_DIR } from '../db.mjs';
import { requireRole, logActivity } from '../auth.mjs';
import { expenseSchema, storeSettingsSchema } from '../validators.mjs';
import { getStoreSettings } from '../services/orders.mjs';
import {
  resolveDateRange,
  getOwnerDashboardData,
  getSalesTimeSeries,
  getProductAnalytics,
  getCategorySales,
  getFinanceSummary,
} from '../services/analytics.mjs';
import { broadcastEvent } from '../sse.mjs';

const router = express.Router();
// Strictly OWNER ONLY — admins and customers receive 403 Forbidden
router.use(requireRole('owner'));

const uploadReceipt = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'].includes(ext) ? ext : '.jpg';
      cb(null, `receipt-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
});

router.post('/upload-receipt', uploadReceipt.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File bukti tidak ditemukan.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

router.post('/upload', uploadReceipt.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'File gambar tidak ditemukan.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

router.get('/dashboard', (req, res) => {
  const { range = '30d', from = '', to = '' } = req.query;
  res.json(getOwnerDashboardData(String(range), String(from), String(to)));
});

router.get('/analytics', (req, res) => {
  const { range = '30d', from = '', to = '', granularity = 'day' } = req.query;
  const dr = resolveDateRange(String(range), String(from), String(to));
  const dashboard = getOwnerDashboardData(String(range), String(from), String(to));
  const defaultGran = dr.dayCount > 90 ? 'month' : 'day';
  const series = String(granularity) === defaultGran ? dashboard.salesSeries : getSalesTimeSeries(dr, String(granularity));
  res.json({
    dateRange: dashboard.dateRange,
    granularity,
    series,
    comparison: dashboard.comparison,
    kpis: dashboard.kpis,
    paymentBreakdown: dashboard.paymentBreakdown,
  });
});

router.get('/products', (req, res) => {
  const { range = '30d', from = '', to = '' } = req.query;
  const dr = resolveDateRange(String(range), String(from), String(to));
  const products = getProductAnalytics(dr);
  const categories = getCategorySales(dr);
  res.json({
    dateRange: { range: dr.range, startDate: dr.startDate, endDate: dr.endDate },
    products,
    categories,
  });
});

router.get('/transactions', (req, res) => {
  const { range = '30d', from = '', to = '', method = 'all', status = 'all', paymentStatus = 'all', search = '' } = req.query;
  const dr = resolveDateRange(String(range), String(from), String(to));
  const where = ['o.created_at BETWEEN ? AND ?'];
  const params = [dr.startTs, dr.endTs];

  if (method !== 'all') {
    where.push('p.method = ?');
    params.push(String(method));
  }
  if (status !== 'all') {
    where.push('o.status = ?');
    params.push(String(status));
  }
  if (paymentStatus !== 'all') {
    where.push('p.status = ?');
    params.push(String(paymentStatus));
  }
  if (search && String(search).trim()) {
    const q = `%${String(search).trim()}%`;
    where.push('(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ?)');
    params.push(q, q, q);
  }

  const rows = db
    .prepare(
      `SELECT o.id, o.order_number, o.customer_name, o.customer_phone, o.fulfillment_type,
              o.status AS order_status, o.subtotal_amount, o.discount_amount, o.delivery_fee,
              o.total_amount, o.total_cost_amount, o.promo_code, o.created_at,
              p.method AS payment_method, p.status AS payment_status, p.proof_url, p.reference_code,
              (SELECT GROUP_CONCAT(product_name_snapshot || ' x' || quantity, ', ')
               FROM order_items oi WHERE oi.order_id = o.id) AS items_summary,
              (SELECT COALESCE(SUM(quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) AS total_qty
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE ${where.join(' AND ')}
       ORDER BY o.created_at DESC
       LIMIT 500`
    )
    .all(...params);

  res.json({
    dateRange: { range: dr.range, startDate: dr.startDate, endDate: dr.endDate },
    transactions: rows,
  });
});

// Finance & Expenses CRUD
router.get('/finance', (req, res) => {
  const { range = '30d', from = '', to = '' } = req.query;
  res.json(getFinanceSummary(String(range), String(from), String(to)));
});

router.post('/expenses', (req, res) => {
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  const info = db
    .prepare(
      `INSERT INTO expenses (title, category, amount, expense_date, description, receipt_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(d.title, d.category, d.amount, d.expenseDate, d.description || '', d.receiptUrl || null, req.user.id);

  logActivity({
    actorId: req.user.id,
    actorRole: req.user.role,
    actorName: req.user.fullName,
    action: 'expense.created',
    entityType: 'expense',
    entityId: info.lastInsertRowid,
    details: { title: d.title, category: d.category, amount: d.amount },
  });
  broadcastEvent('finance:updated', { type: 'expense' }, { roles: ['owner'] });
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

router.put('/expenses/:id', (req, res) => {
  const id = Number(req.params.id);
  const parsed = expenseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  db.prepare(
    `UPDATE expenses
     SET title = ?, category = ?, amount = ?, expense_date = ?, description = ?, receipt_url = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(d.title, d.category, d.amount, d.expenseDate, d.description || '', d.receiptUrl || null, id);
  broadcastEvent('finance:updated', { type: 'expense' }, { roles: ['owner'] });
  res.json({ ok: true });
});

router.delete('/expenses/:id', (req, res) => {
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM expenses WHERE id = ?`).run(id);
  broadcastEvent('finance:updated', { type: 'expense' }, { roles: ['owner'] });
  res.json({ ok: true });
});

// Unified reports endpoint powering Excel & PDF exports
router.get('/reports', (req, res) => {
  const { type = 'daily', range = '30d', from = '', to = '' } = req.query;
  const dr = resolveDateRange(String(range), String(from), String(to));
  const settings = getStoreSettings();

  if (type === 'stock') {
    const stockRows = db
      .prepare(
        `SELECT p.sku, p.name, c.name AS category_name, p.stock_qty, p.low_stock_threshold,
                p.cost_price, p.price, (p.stock_qty * p.cost_price) AS stock_value,
                CASE WHEN p.stock_qty = 0 THEN 'Habis'
                     WHEN p.stock_qty <= p.low_stock_threshold THEN 'Menipis'
                     ELSE 'Aman' END AS stock_status
         FROM products p
         JOIN categories c ON c.id = p.category_id
         ORDER BY p.stock_qty ASC`
      )
      .all();
    return res.json({ type, storeName: settings.storeName, dateRange: { startDate: dr.startDate, endDate: dr.endDate }, rows: stockRows });
  }

  if (type === 'products') {
    return res.json({
      type,
      storeName: settings.storeName,
      dateRange: { startDate: dr.startDate, endDate: dr.endDate },
      rows: getProductAnalytics(dr),
    });
  }

  if (type === 'finance') {
    const finance = getFinanceSummary(String(range), String(from), String(to));
    return res.json({
      type,
      storeName: settings.storeName,
      dateRange: finance.dateRange,
      summary: finance.summary,
      expensesByCategory: finance.expensesByCategory,
      expenses: finance.expenses,
    });
  }

  const granularityMap = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' };
  const gran = granularityMap[String(type)] || 'day';
  const series = getSalesTimeSeries(dr, gran);
  const finance = getFinanceSummary(String(range), String(from), String(to));
  res.json({
    type,
    storeName: settings.storeName,
    dateRange: { startDate: dr.startDate, endDate: dr.endDate },
    summary: finance.summary,
    rows: series,
  });
});

// Owner Settings + Activity Logs + Staff overview
router.get('/settings', (_req, res) => {
  const logs = db
    .prepare(`SELECT * FROM activity_logs ORDER BY created_at DESC, id DESC LIMIT 50`)
    .all();
  const staff = db
    .prepare(
      `SELECT p.id, p.full_name, p.email, p.phone, p.is_active, p.created_at, r.name AS role
       FROM profiles p JOIN roles r ON r.id = p.role_id
       WHERE r.name IN ('owner','admin')
       ORDER BY r.name DESC, p.id ASC`
    )
    .all();
  res.json({ settings: getStoreSettings(), logs, staff });
});

router.put('/settings', (req, res) => {
  const parsed = storeSettingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  const current = db.prepare(`SELECT * FROM store_settings WHERE id = 1`).get();

  db.prepare(
    `UPDATE store_settings
     SET store_name = ?, tagline = ?, logo_url = ?, phone = ?, address = ?, open_hours = ?,
         monthly_revenue_target = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    d.storeName ?? current.store_name,
    d.tagline ?? current.tagline,
    d.logoUrl !== undefined ? d.logoUrl : current.logo_url,
    d.phone ?? current.phone,
    d.address ?? current.address,
    d.openHours ?? current.open_hours,
    d.monthlyRevenueTarget ?? current.monthly_revenue_target
  );

  logActivity({
    actorId: req.user.id,
    actorRole: req.user.role,
    actorName: req.user.fullName,
    action: 'owner.settings_updated',
    entityType: 'store_settings',
    entityId: 1,
  });
  broadcastEvent('settings:updated', {});
  res.json({ settings: getStoreSettings() });
});

export default router;
