import { sbFetch } from '../supabase.mjs';
import { broadcastEvent } from '../sse.mjs';
import { logActivity } from '../auth-supabase.mjs';

export function formatProduct(row) {
  const addons = Array.isArray(row.addons_json) ? row.addons_json : [];
  const variants = (row.product_variants || [])
    .slice()
    .sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.id - b.id)
    .map((v) => ({
      id: v.id,
      productId: v.product_id,
      name: v.name,
      priceDelta: Number(v.price_delta) || 0,
      costDelta: Number(v.cost_delta) || 0,
      isDefault: Boolean(v.is_default),
      isActive: Boolean(v.is_active),
    }));

  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.categories?.name || '',
    categorySlug: row.categories?.slug || '',
    sku: row.sku || '',
    name: row.name,
    slug: row.slug,
    description: row.description || '',
    imageUrl: row.image_url || null,
    price: Number(row.price) || 0,
    costPrice: Number(row.cost_price) || 0,
    stockQty: Number(row.stock_qty) || 0,
    lowStockThreshold: Number(row.low_stock_threshold) || 0,
    isAvailable: Boolean(row.is_available),
    isBestSeller: Boolean(row.is_best_seller),
    isFeatured: Boolean(row.is_featured),
    isNew: Boolean(row.is_new),
    addons,
    variants,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getStoreSettings() {
  const rows = await sbFetch('store_settings?id=eq.1&limit=1');
  const s = rows?.[0] || {};
  return {
    storeName: s.store_name || 'Dapur Rasa',
    tagline: s.tagline || 'Masakan rumahan hangat, diracik segar setiap hari.',
    logoUrl: s.logo_url || null,
    phone: s.phone || '',
    address: s.address || '',
    openHours: s.open_hours || 'Senin – Minggu, 09.00 – 21.30 WIB',
    isOpen: s.is_open !== false,
    deliveryEnabled: s.delivery_enabled !== false,
    pickupEnabled: s.pickup_enabled !== false,
    deliveryFee: Number(s.delivery_fee) || 0,
    freeDeliveryMin: Number(s.free_delivery_min) || 0,
    codEnabled: s.cod_enabled !== false,
    qrisEnabled: s.qris_enabled !== false,
    qrisImageUrl: s.qris_image_url || null,
    qrisMerchantName: s.qris_merchant_name || '',
    monthlyRevenueTarget: Number(s.monthly_revenue_target) || 0,
    promoBannerTitle: s.promo_banner_title || '',
    promoBannerSubtitle: s.promo_banner_subtitle || '',
    promoBannerActive: Boolean(s.promo_banner_active),
    updatedAt: s.updated_at,
  };
}

async function generateOrderNumber() {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const prefix = `DR-${y}${m}${d}-`;
  const rows = await sbFetch(
    `orders?order_number=like.${encodeURIComponent(prefix + '*')}&select=order_number&order=id.desc&limit=1`
  );
  let seq = 1;
  if (rows?.[0]?.order_number) {
    const tail = Number(rows[0].order_number.slice(prefix.length));
    if (!Number.isNaN(tail)) seq = tail + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

export async function evaluatePromo(code, subtotal) {
  if (!code) return { valid: false, promo: null, discountAmount: 0, reason: null };
  const clean = String(code).trim().toUpperCase();
  const rows = await sbFetch(`promotions?code=ilike.${encodeURIComponent(clean)}&limit=1`);
  const promo = rows?.[0];
  if (!promo || !promo.is_active) {
    return { valid: false, promo: null, discountAmount: 0, reason: 'Kode promo tidak ditemukan atau sudah tidak aktif.' };
  }
  const nowIso = new Date().toISOString();
  if (promo.starts_at && nowIso < promo.starts_at) {
    return { valid: false, promo: null, discountAmount: 0, reason: 'Promo belum dimulai.' };
  }
  if (promo.ends_at && nowIso > promo.ends_at) {
    return { valid: false, promo: null, discountAmount: 0, reason: 'Promo sudah berakhir.' };
  }
  if (promo.usage_limit && promo.usage_count >= promo.usage_limit) {
    return { valid: false, promo: null, discountAmount: 0, reason: 'Kuota promo sudah habis.' };
  }
  if (subtotal < promo.min_order_amount) {
    return {
      valid: false,
      promo: null,
      discountAmount: 0,
      reason: `Minimum belanja untuk kode ${promo.code} adalah Rp${Number(promo.min_order_amount).toLocaleString('id-ID')}.`,
    };
  }
  let discount = 0;
  if (promo.discount_type === 'percent') {
    discount = Math.round((subtotal * promo.discount_value) / 100);
    if (promo.max_discount_amount && discount > promo.max_discount_amount) {
      discount = promo.max_discount_amount;
    }
  } else {
    discount = promo.discount_value;
  }
  discount = Math.min(discount, subtotal);
  return { valid: true, promo, discountAmount: discount, reason: null };
}

export function formatOrderRow(o) {
  const paymentRow = Array.isArray(o.payments) ? o.payments[0] : o.payments;
  const items = (o.order_items || [])
    .slice()
    .sort((a, b) => a.id - b.id)
    .map((it) => ({
      id: it.id,
      productId: it.product_id,
      productName: it.product_name_snapshot,
      categoryName: it.category_name_snapshot || '',
      variantId: it.variant_id,
      variantName: it.variant_name_snapshot || null,
      addons: Array.isArray(it.addons_snapshot_json) ? it.addons_snapshot_json : [],
      unitPrice: Number(it.unit_price_snapshot) || 0,
      unitCost: Number(it.unit_cost_snapshot) || 0,
      addonsTotal: Number(it.addons_total_snapshot) || 0,
      quantity: Number(it.quantity) || 0,
      lineTotal: Number(it.line_total) || 0,
      lineCostTotal: Number(it.line_cost_total) || 0,
      itemNote: it.item_note || '',
    }));

  return {
    id: o.id,
    orderNumber: o.order_number,
    customerId: o.customer_id,
    customerName: o.customer_name,
    customerPhone: o.customer_phone || '',
    fulfillmentType: o.fulfillment_type,
    deliveryAddress: o.delivery_address || '',
    notes: o.notes || '',
    status: o.status,
    cancellationReason: o.cancellation_reason || '',
    promoCode: o.promo_code || null,
    subtotalAmount: Number(o.subtotal_amount) || 0,
    discountAmount: Number(o.discount_amount) || 0,
    deliveryFee: Number(o.delivery_fee) || 0,
    totalAmount: Number(o.total_amount) || 0,
    totalCostAmount: Number(o.total_cost_amount) || 0,
    stockDeducted: Boolean(o.stock_deducted),
    createdAt: o.created_at,
    updatedAt: o.updated_at,
    payment: paymentRow
      ? {
          id: paymentRow.id,
          method: paymentRow.method,
          status: paymentRow.status,
          amount: Number(paymentRow.amount) || 0,
          proofUrl: paymentRow.proof_url || null,
          referenceCode: paymentRow.reference_code || null,
          verifiedAt: paymentRow.verified_at || null,
          notes: paymentRow.notes || '',
        }
      : null,
    items,
  };
}

export function stripOrderCosts(order) {
  if (!order) return null;
  const { totalCostAmount, ...safe } = order;
  safe.items = (safe.items || []).map(({ unitCost, lineCostTotal, ...it }) => it);
  return safe;
}

export async function getOrderById(orderId) {
  const rows = await sbFetch(
    `orders?id=eq.${orderId}&select=*,order_items(*),payments(*)`
  );
  return rows?.[0] ? formatOrderRow(rows[0]) : null;
}

export async function createOrderSupabase(input, actorUser = null) {
  const settings = await getStoreSettings();
  if (!settings.isOpen) {
    throw Object.assign(new Error('Maaf, toko sedang tutup sementara.'), { status: 400 });
  }
  if (input.fulfillmentType === 'delivery' && !settings.deliveryEnabled) {
    throw Object.assign(new Error('Layanan pengantaran sedang dinonaktifkan.'), { status: 400 });
  }
  if (input.fulfillmentType === 'pickup' && !settings.pickupEnabled) {
    throw Object.assign(new Error('Layanan ambil di tempat sedang dinonaktifkan.'), { status: 400 });
  }
  if (input.fulfillmentType === 'delivery' && (!input.deliveryAddress || input.deliveryAddress.trim().length < 8)) {
    throw Object.assign(new Error('Alamat pengantaran wajib diisi minimal 8 karakter.'), { status: 400 });
  }

  const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
  const prodRows = await sbFetch(
    `products?id=in.(${productIds.join(',')})&select=*,categories(name,slug),product_variants(*)`
  );
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  const qtyByProduct = new Map();
  const preparedItems = [];
  let subtotal = 0;
  let totalCost = 0;

  for (const raw of input.items) {
    const product = prodMap.get(raw.productId);
    if (!product) throw Object.assign(new Error(`Produk ID ${raw.productId} tidak ditemukan.`), { status: 400 });
    if (!product.is_available) throw Object.assign(new Error(`Produk "${product.name}" sedang tidak tersedia.`), { status: 400 });

    const newReq = (qtyByProduct.get(product.id) || 0) + raw.quantity;
    if (newReq > product.stock_qty) {
      throw Object.assign(new Error(`Stok "${product.name}" tidak mencukupi. Tersisa ${product.stock_qty}.`), { status: 409 });
    }
    qtyByProduct.set(product.id, newReq);

    let variant = null;
    if (raw.variantId) {
      variant = (product.product_variants || []).find((v) => v.id === raw.variantId && v.is_active !== false);
      if (!variant) throw Object.assign(new Error(`Varian untuk "${product.name}" tidak valid.`), { status: 400 });
    }

    const catalogAddons = Array.isArray(product.addons_json) ? product.addons_json : [];
    const addonMap = new Map(catalogAddons.map((a) => [a.name, a]));
    const chosenAddons = [];
    let addonsPrice = 0;
    let addonsCost = 0;
    for (const aName of new Set(raw.selectedAddons || [])) {
      const found = addonMap.get(aName);
      if (found) {
        chosenAddons.push({ name: found.name, price: Number(found.price) || 0, cost: Number(found.cost) || 0 });
        addonsPrice += Number(found.price) || 0;
        addonsCost += Number(found.cost) || 0;
      }
    }

    const unitPrice = Math.max(0, Number(product.price) + (variant ? Number(variant.price_delta) : 0));
    const unitCost = Math.max(0, Number(product.cost_price) + (variant ? Number(variant.cost_delta) : 0));
    const lineTotal = (unitPrice + addonsPrice) * raw.quantity;
    const lineCostTotal = (unitCost + addonsCost) * raw.quantity;

    subtotal += lineTotal;
    totalCost += lineCostTotal;

    preparedItems.push({
      product_id: product.id,
      product_name_snapshot: product.name,
      category_name_snapshot: product.categories?.name || '',
      variant_id: variant ? variant.id : null,
      variant_name_snapshot: variant ? variant.name : null,
      addons_snapshot_json: chosenAddons,
      unit_price_snapshot: unitPrice,
      unit_cost_snapshot: unitCost,
      addons_total_snapshot: addonsPrice,
      quantity: raw.quantity,
      line_total: lineTotal,
      line_cost_total: lineCostTotal,
      item_note: raw.itemNote || '',
    });
  }

  let promoId = null;
  let promoCode = null;
  let discountAmount = 0;
  if (input.promoCode && input.promoCode.trim()) {
    const pr = await evaluatePromo(input.promoCode, subtotal);
    if (!pr.valid) throw Object.assign(new Error(pr.reason || 'Kode promo tidak valid.'), { status: 400 });
    promoId = pr.promo.id;
    promoCode = pr.promo.code;
    discountAmount = pr.discountAmount;
    await sbFetch(`promotions?id=eq.${promoId}`, {
      method: 'PATCH',
      body: { usage_count: (pr.promo.usage_count || 0) + 1 },
    });
  }

  const net = Math.max(0, subtotal - discountAmount);
  const deliveryFee =
    input.fulfillmentType === 'delivery'
      ? settings.freeDeliveryMin > 0 && net >= settings.freeDeliveryMin
        ? 0
        : settings.deliveryFee
      : 0;
  const totalAmount = net + deliveryFee;
  const orderNumber = await generateOrderNumber();

  const [createdOrder] = await sbFetch('orders', {
    method: 'POST',
    prefer: 'return=representation',
    body: {
      order_number: orderNumber,
      customer_id: actorUser ? actorUser.id : null,
      customer_name: input.customerName.trim(),
      customer_phone: (input.customerPhone || '').trim(),
      fulfillment_type: input.fulfillmentType,
      delivery_address: input.fulfillmentType === 'delivery' ? input.deliveryAddress.trim() : '',
      notes: (input.notes || '').trim(),
      status: 'pending',
      promo_id: promoId,
      promo_code: promoCode,
      subtotal_amount: subtotal,
      discount_amount: discountAmount,
      delivery_fee: deliveryFee,
      total_amount: totalAmount,
      total_cost_amount: totalCost,
      stock_deducted: true,
    },
  });

  await sbFetch('order_items', {
    method: 'POST',
    body: preparedItems.map((it) => ({ ...it, order_id: createdOrder.id })),
  });

  await sbFetch('payments', {
    method: 'POST',
    body: {
      order_id: createdOrder.id,
      method: input.paymentMethod,
      status: 'unpaid',
      amount: totalAmount,
    },
  });

  // Deduct stock & record movement in Supabase
  for (const [productId, qty] of qtyByProduct.entries()) {
    const p = prodMap.get(productId);
    const after = Math.max(0, Number(p.stock_qty) - qty);
    await sbFetch(`products?id=eq.${productId}`, {
      method: 'PATCH',
      body: { stock_qty: after, updated_at: new Date().toISOString() },
    });
    await sbFetch('stock_movements', {
      method: 'POST',
      body: {
        product_id: productId,
        movement_type: 'sale',
        quantity_change: -qty,
        stock_before: p.stock_qty,
        stock_after: after,
        reference_type: 'order',
        reference_id: orderNumber,
        notes: `Penjualan pesanan ${orderNumber}`,
        created_by: actorUser ? actorUser.id : null,
      },
    });
  }

  const fullOrder = await getOrderById(createdOrder.id);
  await logActivity({
    actorId: actorUser?.id || null,
    actorRole: actorUser?.role || 'guest',
    actorName: actorUser?.fullName || input.customerName.trim(),
    action: 'order.created',
    entityType: 'order',
    entityId: orderNumber,
    details: { totalAmount, paymentMethod: input.paymentMethod },
  });
  broadcastEvent('order:created', { orderNumber, orderId: createdOrder.id, status: 'pending', totalAmount });
  broadcastEvent('stock:updated', { productIds: Array.from(qtyByProduct.keys()) });
  return fullOrder;
}

export async function updateOrderStatusSupabase(orderId, nextStatus, cancellationReason, actorUser) {
  const existing = await getOrderById(orderId);
  if (!existing) throw Object.assign(new Error('Pesanan tidak ditemukan.'), { status: 404 });
  if (existing.status === 'cancelled' && nextStatus !== 'cancelled') {
    throw Object.assign(new Error('Pesanan yang sudah dibatalkan tidak dapat diaktifkan kembali.'), { status: 400 });
  }
  if (nextStatus === 'cancelled' && (!cancellationReason || cancellationReason.trim().length < 3)) {
    throw Object.assign(new Error('Alasan pembatalan wajib diisi minimal 3 karakter.'), { status: 400 });
  }

  let stockDeducted = existing.stockDeducted;
  if (nextStatus === 'cancelled' && existing.stockDeducted) {
    for (const it of existing.items) {
      if (!it.productId) continue;
      const [p] = await sbFetch(`products?id=eq.${it.productId}&select=stock_qty`);
      if (!p) continue;
      const after = Number(p.stock_qty) + Number(it.quantity);
      await sbFetch(`products?id=eq.${it.productId}`, {
        method: 'PATCH',
        body: { stock_qty: after, updated_at: new Date().toISOString() },
      });
      await sbFetch('stock_movements', {
        method: 'POST',
        body: {
          product_id: it.productId,
          movement_type: 'cancellation_restock',
          quantity_change: it.quantity,
          stock_before: p.stock_qty,
          stock_after: after,
          reference_type: 'order',
          reference_id: existing.orderNumber,
          notes: `Pengembalian stok pembatalan ${existing.orderNumber}: ${cancellationReason.trim()}`,
          created_by: actorUser.id,
        },
      });
    }
    stockDeducted = false;
  }

  await sbFetch(`orders?id=eq.${orderId}`, {
    method: 'PATCH',
    body: {
      status: nextStatus,
      cancellation_reason: nextStatus === 'cancelled' ? cancellationReason.trim() : existing.cancellationReason || null,
      stock_deducted: stockDeducted,
      updated_at: new Date().toISOString(),
    },
  });

  // Auto-mark paid when completed (enters Admin Pemasukan & Owner Revenue immediately)
  let paymentAutoPaid = false;
  if (nextStatus === 'completed' && existing.payment && ['unpaid', 'awaiting_verification'].includes(existing.payment.status)) {
    await sbFetch(`payments?id=eq.${existing.payment.id}`, {
      method: 'PATCH',
      body: {
        status: 'paid',
        verified_by: actorUser.id,
        verified_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    });
    paymentAutoPaid = true;
  }

  const updated = await getOrderById(orderId);
  await logActivity({
    actorId: actorUser.id,
    actorRole: actorUser.role,
    actorName: actorUser.fullName,
    action: paymentAutoPaid ? 'order.completed_and_paid' : 'order.status_updated',
    entityType: 'order',
    entityId: existing.orderNumber,
    details: { from: existing.status, to: nextStatus, paymentAutoPaid },
  });
  broadcastEvent('order:updated', { orderNumber: existing.orderNumber, orderId, status: nextStatus }, { orderNumber: existing.orderNumber });
  if (paymentAutoPaid) {
    broadcastEvent('payment:updated', { orderNumber: existing.orderNumber, orderId, paymentStatus: 'paid' }, { orderNumber: existing.orderNumber });
  }
  if (nextStatus === 'cancelled') broadcastEvent('stock:updated', { reason: 'cancellation' });
  return updated;
}

export async function verifyPaymentSupabase(orderId, { status, referenceCode, notes }, actorUser) {
  const existing = await getOrderById(orderId);
  if (!existing || !existing.payment) throw Object.assign(new Error('Data pembayaran tidak ditemukan.'), { status: 404 });

  await sbFetch(`payments?id=eq.${existing.payment.id}`, {
    method: 'PATCH',
    body: {
      status,
      reference_code: referenceCode || existing.payment.referenceCode || null,
      notes: notes || existing.payment.notes || null,
      verified_by: actorUser.id,
      verified_at: status === 'paid' ? new Date().toISOString() : existing.payment.verifiedAt,
      updated_at: new Date().toISOString(),
    },
  });

  const updated = await getOrderById(orderId);
  await logActivity({
    actorId: actorUser.id,
    actorRole: actorUser.role,
    actorName: actorUser.fullName,
    action: 'payment.verified',
    entityType: 'payment',
    entityId: existing.orderNumber,
    details: { method: existing.payment.method, to: status },
  });
  broadcastEvent('payment:updated', { orderNumber: existing.orderNumber, orderId, paymentStatus: status }, { orderNumber: existing.orderNumber });
  return updated;
}
