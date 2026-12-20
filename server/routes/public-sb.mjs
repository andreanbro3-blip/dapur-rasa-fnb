import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { sbFetch } from '../supabase.mjs';
const UPLOADS_DIR = process.env.NETLIFY
  ? '/tmp/uploads'
  : path.resolve(path.dirname(import.meta.url ? fileURLToPath(import.meta.url) : process.cwd()), '..', '..', 'uploads');
import { createOrderSchema } from '../validators.mjs';
import {
  formatProduct,
  getStoreSettings,
  evaluatePromo,
  createOrderSupabase,
  formatOrderRow,
  stripOrderCosts,
} from '../services/orders-supabase.mjs';
import { broadcastEvent } from '../sse.mjs';

const router = express.Router();

const uploadProof = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
      cb(null, `qris-proof-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.get('/settings', async (_req, res) => {
  try {
    res.json({ settings: await getStoreSettings() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/categories', async (_req, res) => {
  try {
    const rows = await sbFetch('categories?is_active=eq.true&order=sort_order.asc,name.asc');
    res.json({
      categories: (rows || []).map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description || '',
        sortOrder: c.sort_order,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/products', async (req, res) => {
  try {
    const { category = '', search = '', filter = '', sort = 'popular' } = req.query;
    const rows = await sbFetch(
      'products?is_available=eq.true&select=*,categories(name,slug),product_variants(*)&order=is_best_seller.desc,is_featured.desc,id.desc'
    );

    let list = (rows || []).map((r) => {
      const p = formatProduct(r);
      const { costPrice, ...safe } = p;
      safe.variants = safe.variants.filter((v) => v.isActive !== false).map(({ costDelta, ...sv }) => sv);
      safe.addons = safe.addons.map(({ cost, ...sa }) => sa);
      return safe;
    });

    if (category && category !== 'all') {
      list = list.filter((p) => p.categorySlug === String(category));
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
      );
    }
    if (filter === 'best_seller') list = list.filter((p) => p.isBestSeller);
    if (filter === 'featured') list = list.filter((p) => p.isFeatured);
    if (filter === 'new') list = list.filter((p) => p.isNew);

    if (sort === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sort === 'price_desc') list.sort((a, b) => b.price - a.price);
    else if (sort === 'newest') list.sort((a, b) => Number(b.isNew) - Number(a.isNew));
    else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));

    res.json({ products: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/promotions', async (_req, res) => {
  try {
    const rows = await sbFetch('promotions?is_active=eq.true&order=id.desc');
    res.json({
      promotions: (rows || []).map((p) => ({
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
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/promotions/validate', async (req, res) => {
  try {
    const code = String(req.body?.code || '');
    const subtotal = Math.max(0, Number(req.body?.subtotal) || 0);
    const result = await evaluatePromo(code, subtotal);
    if (!result.valid) return res.status(400).json({ valid: false, error: result.reason });
    res.json({
      valid: true,
      code: result.promo.code,
      title: result.promo.title,
      discountAmount: result.discountAmount,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/orders', async (req, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pesanan tidak valid.' });
  }
  try {
    const order = await createOrderSupabase(parsed.data, req.user || null);
    res.status(201).json({ order: stripOrderCosts(order) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Gagal membuat pesanan.' });
  }
});

router.get('/orders/track/:orderNumber', async (req, res) => {
  try {
    const ordNum = String(req.params.orderNumber || '').trim().toUpperCase();
    const rows = await sbFetch(
      `orders?order_number=ilike.${encodeURIComponent(ordNum)}&select=*,order_items(*),payments(*)&limit=1`
    );
    if (!rows?.[0]) return res.status(404).json({ error: 'Nomor pesanan tidak ditemukan.' });
    res.json({ order: stripOrderCosts(formatOrderRow(rows[0])) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/orders/history', async (req, res) => {
  try {
    const q = String(req.query.q || req.query.name || req.query.phone || '').trim();
    if (q.length < 2) {
      return res.status(400).json({ error: 'Masukkan minimal 2 karakter atas nama atau nomor pesanan.' });
    }
    const pat = encodeURIComponent(`*${q}*`);
    const rows = await sbFetch(
      `orders?or=(customer_name.ilike.${pat},order_number.ilike.${pat},customer_phone.ilike.${pat})&select=*,order_items(*),payments(*)&order=created_at.desc&limit=30`
    );
    res.json({ orders: (rows || []).map((r) => stripOrderCosts(formatOrderRow(r))) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/orders/:orderNumber/payment-proof', uploadProof.single('proof'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'File bukti pembayaran wajib diunggah.' });
    const ordNum = String(req.params.orderNumber || '').trim().toUpperCase();
    const rows = await sbFetch(
      `orders?order_number=ilike.${encodeURIComponent(ordNum)}&select=id,order_number&limit=1`
    );
    const order = rows?.[0];
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    const proofUrl = `/uploads/${req.file.filename}`;
    await sbFetch(`payments?order_id=eq.${order.id}`, {
      method: 'PATCH',
      body: { proof_url: proofUrl, status: 'awaiting_verification', updated_at: new Date().toISOString() },
    });

    broadcastEvent('payment:updated', { orderNumber: order.order_number, orderId: order.id, paymentStatus: 'awaiting_verification' });
    const updated = await sbFetch(`orders?id=eq.${order.id}&select=*,order_items(*),payments(*)&limit=1`);
    res.json({ order: stripOrderCosts(formatOrderRow(updated[0])), proofUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
