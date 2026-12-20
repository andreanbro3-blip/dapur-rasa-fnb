import 'dotenv/config';
import { db } from './db.mjs';

const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('VITE_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env');
  process.exit(1);
}

async function sb(path, { method = 'GET', body, prefer } = {}) {
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${method} ${path} -> ${res.status}: ${text}`);
  }
  return text ? JSON.parse(text) : null;
}

async function run() {
  console.log('Menyinkronkan data dari SQLite lokal ke Supabase:', SUPABASE_URL);

  // 1. Store settings (singleton id=1)
  const s = db.prepare(`SELECT * FROM store_settings WHERE id = 1`).get();
  if (s) {
    await sb('store_settings?on_conflict=id', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates',
      body: {
        id: 1,
        store_name: s.store_name,
        tagline: s.tagline,
        logo_url: s.logo_url,
        phone: s.phone,
        address: s.address,
        open_hours: s.open_hours,
        is_open: Boolean(s.is_open),
        delivery_enabled: Boolean(s.delivery_enabled),
        pickup_enabled: Boolean(s.pickup_enabled),
        delivery_fee: s.delivery_fee,
        free_delivery_min: s.free_delivery_min,
        cod_enabled: Boolean(s.cod_enabled),
        qris_enabled: Boolean(s.qris_enabled),
        qris_image_url: s.qris_image_url,
        qris_merchant_name: s.qris_merchant_name,
        monthly_revenue_target: s.monthly_revenue_target,
        promo_banner_title: s.promo_banner_title,
        promo_banner_subtitle: s.promo_banner_subtitle,
        promo_banner_active: Boolean(s.promo_banner_active),
      },
    });
    console.log('PASS: store_settings disinkronkan');
  }

  // 2. Categories (active ones)
  const cats = db.prepare(`SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC`).all();
  await sb('categories?on_conflict=slug', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: cats.map((c) => ({
      name: c.name,
      slug: c.slug,
      description: c.description || '',
      sort_order: c.sort_order,
      is_active: Boolean(c.is_active),
    })),
  });
  const remoteCats = await sb('categories?select=id,slug');
  const slugToId = new Map(remoteCats.map((c) => [c.slug, c.id]));
  console.log(`PASS: ${cats.length} kategori disinkronkan`);

  // 3. Products
  const prods = db
    .prepare(
      `SELECT p.*, c.slug AS category_slug
       FROM products p JOIN categories c ON c.id = p.category_id
       ORDER BY p.id ASC`
    )
    .all();

  await sb('products?on_conflict=slug', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: prods.map((p) => {
      let addons = [];
      try { addons = JSON.parse(p.addons_json || '[]'); } catch { addons = []; }
      return {
        category_id: slugToId.get(p.category_slug) || remoteCats[0]?.id,
        sku: p.sku || null,
        name: p.name,
        slug: p.slug,
        description: p.description || '',
        image_url: p.image_url,
        price: p.price,
        cost_price: p.cost_price,
        stock_qty: p.stock_qty,
        low_stock_threshold: p.low_stock_threshold,
        is_available: Boolean(p.is_available),
        is_best_seller: Boolean(p.is_best_seller),
        is_featured: Boolean(p.is_featured),
        is_new: Boolean(p.is_new),
        addons_json: addons,
      };
    }),
  });
  const remoteProds = await sb('products?select=id,slug');
  const prodSlugToId = new Map(remoteProds.map((p) => [p.slug, p.id]));
  console.log(`PASS: ${prods.length} produk disinkronkan`);

  // 4. Variants (refresh per synced product)
  const localVariants = db
    .prepare(
      `SELECT v.*, p.slug AS product_slug
       FROM product_variants v JOIN products p ON p.id = v.product_id`
    )
    .all();
  const remoteProdIds = Array.from(prodSlugToId.values());
  if (remoteProdIds.length > 0) {
    await sb(`product_variants?product_id=in.(${remoteProdIds.join(',')})`, { method: 'DELETE' });
  }
  if (localVariants.length > 0) {
    await sb('product_variants', {
      method: 'POST',
      body: localVariants
        .filter((v) => prodSlugToId.has(v.product_slug))
        .map((v) => ({
          product_id: prodSlugToId.get(v.product_slug),
          name: v.name,
          price_delta: v.price_delta,
          cost_delta: v.cost_delta,
          is_default: Boolean(v.is_default),
          is_active: Boolean(v.is_active),
        })),
    });
  }
  console.log(`PASS: ${localVariants.length} varian produk disinkronkan`);

  // 5. Promotions
  const promos = db.prepare(`SELECT * FROM promotions`).all();
  if (promos.length > 0) {
    await sb('promotions?on_conflict=code', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates',
      body: promos.map((pr) => ({
        code: pr.code,
        title: pr.title,
        description: pr.description || '',
        discount_type: pr.discount_type,
        discount_value: pr.discount_value,
        min_order_amount: pr.min_order_amount,
        max_discount_amount: pr.max_discount_amount,
        usage_limit: pr.usage_limit,
        usage_count: pr.usage_count,
        is_active: Boolean(pr.is_active),
      })),
    });
  }
  console.log(`PASS: ${promos.length} promo disinkronkan`);

  // 6. Orders & Order Items & Payments (idempotent by order_number)
  const localOrders = db.prepare(`SELECT * FROM orders ORDER BY id ASC`).all();
  let syncedOrders = 0;
  for (const o of localOrders) {
    const existing = await sb(`orders?order_number=eq.${encodeURIComponent(o.order_number)}&select=id`);
    if (existing.length > 0) continue;
    const inserted = await sb('orders', {
      method: 'POST',
      prefer: 'return=representation',
      body: {
        order_number: o.order_number,
        customer_name: o.customer_name,
        customer_phone: o.customer_phone || '',
        fulfillment_type: o.fulfillment_type,
        delivery_address: o.delivery_address || '',
        notes: o.notes || '',
        status: o.status,
        cancellation_reason: o.cancellation_reason || null,
        promo_code: o.promo_code || null,
        subtotal_amount: o.subtotal_amount,
        discount_amount: o.discount_amount,
        delivery_fee: o.delivery_fee,
        total_amount: o.total_amount,
        total_cost_amount: o.total_cost_amount,
        stock_deducted: Boolean(o.stock_deducted),
      },
    });
    const remoteOrderId = inserted[0].id;
    const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(o.id);
    if (items.length > 0) {
      await sb('order_items', {
        method: 'POST',
        body: items.map((it) => {
          let addons = [];
          try { addons = JSON.parse(it.addons_snapshot_json || '[]'); } catch { addons = []; }
          return {
            order_id: remoteOrderId,
            product_name_snapshot: it.product_name_snapshot,
            category_name_snapshot: it.category_name_snapshot || '',
            variant_name_snapshot: it.variant_name_snapshot || null,
            addons_snapshot_json: addons,
            unit_price_snapshot: it.unit_price_snapshot,
            unit_cost_snapshot: it.unit_cost_snapshot,
            addons_total_snapshot: it.addons_total_snapshot,
            quantity: it.quantity,
            line_total: it.line_total,
            line_cost_total: it.line_cost_total,
            item_note: it.item_note || '',
          };
        }),
      });
    }
    const pay = db.prepare(`SELECT * FROM payments WHERE order_id = ?`).get(o.id);
    if (pay) {
      await sb('payments', {
        method: 'POST',
        body: {
          order_id: remoteOrderId,
          method: pay.method,
          status: pay.status,
          amount: pay.amount,
          proof_url: pay.proof_url,
          reference_code: pay.reference_code,
          notes: pay.notes || '',
        },
      });
    }
    syncedOrders += 1;
  }
  console.log(`PASS: ${syncedOrders} pesanan baru disinkronkan (total lokal: ${localOrders.length})`);
  console.log('\nSINKRONISASI SUPABASE SELESAI!');
}

run().catch((err) => {
  console.error('GAGAL sinkronisasi:', err.message);
  process.exit(1);
});
