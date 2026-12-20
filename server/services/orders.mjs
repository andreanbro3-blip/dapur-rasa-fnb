import { db } from '../db.mjs';
import { broadcastEvent } from '../sse.mjs';
import { logActivity } from '../auth.mjs';

export function formatProductRow(row, variants = []) {
  let addons = [];
  try {
    addons = JSON.parse(row.addons_json || '[]');
  } catch {
    addons = [];
  }
  return {
    id: row.id,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    categorySlug: row.category_slug || '',
    sku: row.sku || '',
    name: row.name,
    slug: row.slug,
    description: row.description || '',
    imageUrl: row.image_url || null,
    price: row.price,
    costPrice: row.cost_price,
    stockQty: row.stock_qty,
    lowStockThreshold: row.low_stock_threshold,
    isAvailable: Boolean(row.is_available),
    isBestSeller: Boolean(row.is_best_seller),
    isFeatured: Boolean(row.is_featured),
    isNew: Boolean(row.is_new),
    addons,
    variants: variants.map((v) => ({
      id: v.id,
      productId: v.product_id,
      name: v.name,
      priceDelta: v.price_delta,
      costDelta: v.cost_delta,
      isDefault: Boolean(v.is_default),
      isActive: Boolean(v.is_active),
    })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getStoreSettings() {
  const s = db.prepare('SELECT * FROM store_settings WHERE id = 1').get();
  return {
    storeName: s.store_name,
    tagline: s.tagline,
    logoUrl: s.logo_url,
    phone: s.phone,
    address: s.address,
    openHours: s.open_hours,
    isOpen: Boolean(s.is_open),
    deliveryEnabled: Boolean(s.delivery_enabled),
    pickupEnabled: Boolean(s.pickup_enabled),
    deliveryFee: s.delivery_fee,
    freeDeliveryMin: s.free_delivery_min,
    codEnabled: Boolean(s.cod_enabled),
    qrisEnabled: Boolean(s.qris_enabled),
    qrisImageUrl: s.qris_image_url,
    qrisMerchantName: s.qris_merchant_name,
    monthlyRevenueTarget: s.monthly_revenue_target,
    promoBannerTitle: s.promo_banner_title,
    promoBannerSubtitle: s.promo_banner_subtitle,
    promoBannerActive: Boolean(s.promo_banner_active),
    updatedAt: s.updated_at,
  };
}

function generateOrderNumber() {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const prefix = `DR-${y}${m}${d}-`;
  const last = db
    .prepare(`SELECT order_number FROM orders WHERE order_number LIKE ? ORDER BY id DESC LIMIT 1`)
    .get(`${prefix}%`);
  let seq = 1;
  if (last && last.order_number) {
    const tail = Number(last.order_number.slice(prefix.length));
    if (!Number.isNaN(tail)) seq = tail + 1;
  }
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

export function evaluatePromo(code, subtotal) {
  if (!code) return { valid: false, promo: null, discountAmount: 0, reason: null };
  const cleanCode = String(code).trim().toUpperCase();
  const promo = db.prepare(`SELECT * FROM promotions WHERE UPPER(code) = ?`).get(cleanCode);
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
      reason: `Minimum belanja untuk kode ${promo.code} adalah Rp${promo.min_order_amount.toLocaleString('id-ID')}.`,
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

export function getOrderById(orderId) {
  const order = db
    .prepare(
      `SELECT o.*,
              p.id AS payment_id, p.method AS payment_method, p.status AS payment_status,
              p.amount AS payment_amount, p.proof_url AS payment_proof_url,
              p.reference_code AS payment_reference, p.verified_at AS payment_verified_at,
              p.notes AS payment_notes
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.id = ?`
    )
    .get(orderId);
  if (!order) return null;
  const items = db
    .prepare(`SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC`)
    .all(order.id)
    .map((it) => {
      let addons = [];
      try {
        addons = JSON.parse(it.addons_snapshot_json || '[]');
      } catch {
        addons = [];
      }
      return {
        id: it.id,
        productId: it.product_id,
        productName: it.product_name_snapshot,
        categoryName: it.category_name_snapshot,
        variantId: it.variant_id,
        variantName: it.variant_name_snapshot,
        addons,
        unitPrice: it.unit_price_snapshot,
        unitCost: it.unit_cost_snapshot,
        addonsTotal: it.addons_total_snapshot,
        quantity: it.quantity,
        lineTotal: it.line_total,
        lineCostTotal: it.line_cost_total,
        itemNote: it.item_note || '',
      };
    });

  return {
    id: order.id,
    orderNumber: order.order_number,
    customerId: order.customer_id,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    fulfillmentType: order.fulfillment_type,
    deliveryAddress: order.delivery_address || '',
    notes: order.notes || '',
    status: order.status,
    cancellationReason: order.cancellation_reason || '',
    promoCode: order.promo_code || null,
    subtotalAmount: order.subtotal_amount,
    discountAmount: order.discount_amount,
    deliveryFee: order.delivery_fee,
    totalAmount: order.total_amount,
    totalCostAmount: order.total_cost_amount,
    stockDeducted: Boolean(order.stock_deducted),
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    payment: order.payment_id
      ? {
          id: order.payment_id,
          method: order.payment_method,
          status: order.payment_status,
          amount: order.payment_amount,
          proofUrl: order.payment_proof_url,
          referenceCode: order.payment_reference,
          verifiedAt: order.payment_verified_at,
          notes: order.payment_notes || '',
        }
      : null,
    items,
  };
}

export function createOrderAtomic(input, actorUser = null) {
  const settings = getStoreSettings();
  if (!settings.isOpen) {
    throw Object.assign(new Error('Maaf, toko sedang tutup sementara dan belum menerima pesanan baru.'), { status: 400 });
  }
  if (input.fulfillmentType === 'delivery' && !settings.deliveryEnabled) {
    throw Object.assign(new Error('Layanan pengantaran sedang dinonaktifkan.'), { status: 400 });
  }
  if (input.fulfillmentType === 'pickup' && !settings.pickupEnabled) {
    throw Object.assign(new Error('Layanan ambil di tempat (pickup) sedang dinonaktifkan.'), { status: 400 });
  }
  if (input.fulfillmentType === 'delivery' && (!input.deliveryAddress || input.deliveryAddress.trim().length < 8)) {
    throw Object.assign(new Error('Alamat pengantaran wajib diisi minimal 8 karakter.'), { status: 400 });
  }
  if (input.paymentMethod === 'cod' && !settings.codEnabled) {
    throw Object.assign(new Error('Metode pembayaran COD sedang tidak tersedia.'), { status: 400 });
  }
  if (input.paymentMethod === 'qris' && !settings.qrisEnabled) {
    throw Object.assign(new Error('Metode pembayaran QRIS sedang tidak tersedia.'), { status: 400 });
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    // Aggregate requested qty per product to guarantee atomic non-negative stock check
    const qtyByProduct = new Map();
    const preparedItems = [];
    let subtotal = 0;
    let totalCost = 0;

    for (const rawItem of input.items) {
      const product = db
        .prepare(
          `SELECT p.*, c.name AS category_name
           FROM products p
           JOIN categories c ON c.id = p.category_id
           WHERE p.id = ?`
        )
        .get(rawItem.productId);

      if (!product) {
        throw Object.assign(new Error(`Produk dengan ID ${rawItem.productId} tidak ditemukan.`), { status: 400 });
      }
      if (!product.is_available) {
        throw Object.assign(new Error(`Produk "${product.name}" sedang tidak tersedia.`), { status: 400 });
      }

      const prevRequested = qtyByProduct.get(product.id) || 0;
      const newRequested = prevRequested + rawItem.quantity;
      if (newRequested > product.stock_qty) {
        throw Object.assign(
          new Error(`Stok "${product.name}" tidak mencukupi. Tersisa ${product.stock_qty} porsi.`),
          { status: 409 }
        );
      }
      qtyByProduct.set(product.id, newRequested);

      // Validate variant strictly from database
      let variant = null;
      if (rawItem.variantId) {
        variant = db
          .prepare(`SELECT * FROM product_variants WHERE id = ? AND product_id = ? AND is_active = 1`)
          .get(rawItem.variantId, product.id);
        if (!variant) {
          throw Object.assign(new Error(`Varian untuk "${product.name}" tidak valid.`), { status: 400 });
        }
      }

      // Validate add-ons strictly from database JSON
      let catalogAddons = [];
      try {
        catalogAddons = JSON.parse(product.addons_json || '[]');
      } catch {
        catalogAddons = [];
      }
      const addonMap = new Map(catalogAddons.map((a) => [a.name, a]));
      const chosenAddons = [];
      let addonsPriceTotal = 0;
      let addonsCostTotal = 0;
      const seenAddons = new Set();
      for (const addonName of rawItem.selectedAddons || []) {
        if (seenAddons.has(addonName)) continue;
        seenAddons.add(addonName);
        const found = addonMap.get(addonName);
        if (found) {
          const aPrice = Number(found.price) || 0;
          const aCost = Number(found.cost) || 0;
          chosenAddons.push({ name: found.name, price: aPrice, cost: aCost });
          addonsPriceTotal += aPrice;
          addonsCostTotal += aCost;
        }
      }

      const unitPrice = Math.max(0, product.price + (variant ? variant.price_delta : 0));
      const unitCost = Math.max(0, product.cost_price + (variant ? variant.cost_delta : 0));
      const lineTotal = (unitPrice + addonsPriceTotal) * rawItem.quantity;
      const lineCostTotal = (unitCost + addonsCostTotal) * rawItem.quantity;

      subtotal += lineTotal;
      totalCost += lineCostTotal;

      preparedItems.push({
        productId: product.id,
        productName: product.name,
        categoryName: product.category_name,
        variantId: variant ? variant.id : null,
        variantName: variant ? variant.name : null,
        chosenAddons,
        unitPrice,
        unitCost,
        addonsPriceTotal,
        quantity: rawItem.quantity,
        lineTotal,
        lineCostTotal,
        itemNote: rawItem.itemNote || '',
      });
    }

    // Evaluate promo strictly server-side
    let promoId = null;
    let promoCode = null;
    let discountAmount = 0;
    if (input.promoCode && input.promoCode.trim()) {
      const promoResult = evaluatePromo(input.promoCode, subtotal);
      if (!promoResult.valid) {
        throw Object.assign(new Error(promoResult.reason || 'Kode promo tidak valid.'), { status: 400 });
      }
      promoId = promoResult.promo.id;
      promoCode = promoResult.promo.code;
      discountAmount = promoResult.discountAmount;
      db.prepare(`UPDATE promotions SET usage_count = usage_count + 1 WHERE id = ?`).run(promoId);
    }

    const netAfterDiscount = Math.max(0, subtotal - discountAmount);
    const deliveryFee =
      input.fulfillmentType === 'delivery'
        ? settings.freeDeliveryMin > 0 && netAfterDiscount >= settings.freeDeliveryMin
          ? 0
          : settings.deliveryFee
        : 0;
    const totalAmount = netAfterDiscount + deliveryFee;
    const orderNumber = generateOrderNumber();

    const insertOrder = db.prepare(
      `INSERT INTO orders (
        order_number, customer_id, customer_name, customer_phone,
        fulfillment_type, delivery_address, notes, status,
        promo_id, promo_code, subtotal_amount, discount_amount,
        delivery_fee, total_amount, total_cost_amount, stock_deducted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    const orderRes = insertOrder.run(
      orderNumber,
      actorUser ? actorUser.id : null,
      input.customerName.trim(),
      input.customerPhone.trim(),
      input.fulfillmentType,
      input.fulfillmentType === 'delivery' ? input.deliveryAddress.trim() : '',
      (input.notes || '').trim(),
      promoId,
      promoCode,
      subtotal,
      discountAmount,
      deliveryFee,
      totalAmount,
      totalCost
    );
    const orderId = Number(orderRes.lastInsertRowid);

    const insertItem = db.prepare(
      `INSERT INTO order_items (
        order_id, product_id, product_name_snapshot, category_name_snapshot,
        variant_id, variant_name_snapshot, addons_snapshot_json,
        unit_price_snapshot, unit_cost_snapshot, addons_total_snapshot,
        quantity, line_total, line_cost_total, item_note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of preparedItems) {
      insertItem.run(
        orderId,
        it.productId,
        it.productName,
        it.categoryName,
        it.variantId,
        it.variantName,
        JSON.stringify(it.chosenAddons),
        it.unitPrice,
        it.unitCost,
        it.addonsPriceTotal,
        it.quantity,
        it.lineTotal,
        it.lineCostTotal,
        it.itemNote
      );
    }

    // Atomic stock deduction + movement log
    const updateStock = db.prepare(
      `UPDATE products SET stock_qty = stock_qty - ?, updated_at = datetime('now') WHERE id = ? AND stock_qty >= ?`
    );
    const getStock = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`);
    const insertMovement = db.prepare(
      `INSERT INTO stock_movements (
        product_id, movement_type, quantity_change, stock_before, stock_after,
        reference_type, reference_id, notes, created_by
      ) VALUES (?, 'sale', ?, ?, ?, 'order', ?, ?, ?)`
    );
    for (const [productId, qty] of qtyByProduct.entries()) {
      const before = getStock.get(productId).stock_qty;
      const upd = updateStock.run(qty, productId, qty);
      if (upd.changes !== 1) {
        throw Object.assign(new Error('Stok berubah saat proses checkout. Silakan ulangi.'), { status: 409 });
      }
      insertMovement.run(
        productId,
        -qty,
        before,
        before - qty,
        orderNumber,
        `Penjualan pesanan ${orderNumber}`,
        actorUser ? actorUser.id : null
      );
    }

    // Create payment record
    db.prepare(
      `INSERT INTO payments (order_id, method, status, amount) VALUES (?, ?, 'unpaid', ?)`
    ).run(orderId, input.paymentMethod, totalAmount);

    db.exec('COMMIT;');

    const created = getOrderById(orderId);
    logActivity({
      actorId: actorUser ? actorUser.id : null,
      actorRole: actorUser ? actorUser.role : 'guest',
      actorName: actorUser ? actorUser.fullName : input.customerName.trim(),
      action: 'order.created',
      entityType: 'order',
      entityId: orderNumber,
      details: { totalAmount, paymentMethod: input.paymentMethod, itemCount: preparedItems.length },
    });

    broadcastEvent('order:created', { orderNumber, orderId, status: created.status, totalAmount });
    broadcastEvent('stock:updated', { productIds: Array.from(qtyByProduct.keys()) });
    return created;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function updateOrderStatusAtomic(orderId, nextStatus, cancellationReason, actorUser) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
    if (!existing) {
      throw Object.assign(new Error('Pesanan tidak ditemukan.'), { status: 404 });
    }
    if (existing.status === 'cancelled' && nextStatus !== 'cancelled') {
      throw Object.assign(new Error('Pesanan yang sudah dibatalkan tidak dapat diaktifkan kembali.'), { status: 400 });
    }
    if (nextStatus === 'cancelled' && (!cancellationReason || cancellationReason.trim().length < 3)) {
      throw Object.assign(new Error('Alasan pembatalan wajib diisi minimal 3 karakter.'), { status: 400 });
    }

    let stockDeducted = existing.stock_deducted;
    if (nextStatus === 'cancelled' && existing.stock_deducted) {
      // Restore stock for each item atomically
      const items = db.prepare(`SELECT product_id, quantity FROM order_items WHERE order_id = ?`).all(orderId);
      const getStock = db.prepare(`SELECT stock_qty FROM products WHERE id = ?`);
      const restock = db.prepare(`UPDATE products SET stock_qty = stock_qty + ?, updated_at = datetime('now') WHERE id = ?`);
      const insertMovement = db.prepare(
        `INSERT INTO stock_movements (
          product_id, movement_type, quantity_change, stock_before, stock_after,
          reference_type, reference_id, notes, created_by
        ) VALUES (?, 'cancellation_restock', ?, ?, ?, 'order', ?, ?, ?)`
      );
      for (const it of items) {
        if (!it.product_id) continue;
        const p = getStock.get(it.product_id);
        if (!p) continue;
        restock.run(it.quantity, it.product_id);
        insertMovement.run(
          it.product_id,
          it.quantity,
          p.stock_qty,
          p.stock_qty + it.quantity,
          existing.order_number,
          `Pengembalian stok pembatalan ${existing.order_number}: ${cancellationReason.trim()}`,
          actorUser.id
        );
      }
      stockDeducted = 0;
    }

    db.prepare(
      `UPDATE orders
       SET status = ?, cancellation_reason = ?, stock_deducted = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      nextStatus,
      nextStatus === 'cancelled' ? cancellationReason.trim() : existing.cancellation_reason,
      stockDeducted,
      orderId
    );

    // When admin marks an order "completed" (Selesai), automatically record its payment as paid
    // so it enters Admin Pemasukan & Owner Revenue/Profit immediately.
    let paymentAutoPaid = false;
    if (nextStatus === 'completed') {
      const payment = db.prepare(`SELECT id, status FROM payments WHERE order_id = ?`).get(orderId);
      if (payment && (payment.status === 'unpaid' || payment.status === 'awaiting_verification')) {
        db.prepare(
          `UPDATE payments
           SET status = 'paid', verified_by = ?, verified_at = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(actorUser.id, new Date().toISOString(), payment.id);
        paymentAutoPaid = true;
      }
    }

    db.exec('COMMIT;');

    const updated = getOrderById(orderId);
    logActivity({
      actorId: actorUser.id,
      actorRole: actorUser.role,
      actorName: actorUser.fullName,
      action: paymentAutoPaid ? 'order.completed_and_paid' : 'order.status_updated',
      entityType: 'order',
      entityId: existing.order_number,
      details: {
        from: existing.status,
        to: nextStatus,
        paymentAutoPaid,
        totalAmount: existing.total_amount,
        cancellationReason: cancellationReason || null,
      },
    });
    broadcastEvent('order:updated', { orderNumber: existing.order_number, orderId, status: nextStatus, paymentAutoPaid }, { orderNumber: existing.order_number });
    if (paymentAutoPaid) {
      broadcastEvent('payment:updated', { orderNumber: existing.order_number, orderId, paymentStatus: 'paid' }, { orderNumber: existing.order_number });
    }
    if (nextStatus === 'cancelled') {
      broadcastEvent('stock:updated', { reason: 'cancellation' });
    }
    return updated;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function verifyPaymentAtomic(orderId, { status, referenceCode, notes }, actorUser) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId);
    if (!order) throw Object.assign(new Error('Pesanan tidak ditemukan.'), { status: 404 });
    const payment = db.prepare(`SELECT * FROM payments WHERE order_id = ?`).get(orderId);
    if (!payment) throw Object.assign(new Error('Data pembayaran tidak ditemukan.'), { status: 404 });

    const verifiedAt = status === 'paid' ? new Date().toISOString() : payment.verified_at;
    db.prepare(
      `UPDATE payments
       SET status = ?, reference_code = ?, notes = ?, verified_by = ?, verified_at = ?, updated_at = datetime('now')
       WHERE order_id = ?`
    ).run(
      status,
      referenceCode || payment.reference_code || null,
      notes || payment.notes || null,
      actorUser.id,
      verifiedAt,
      orderId
    );

    // If order is still pending and payment is verified paid, keep it simple and don't force status unless admin chooses
    db.exec('COMMIT;');

    const updated = getOrderById(orderId);
    logActivity({
      actorId: actorUser.id,
      actorRole: actorUser.role,
      actorName: actorUser.fullName,
      action: 'payment.verified',
      entityType: 'payment',
      entityId: order.order_number,
      details: { method: payment.method, from: payment.status, to: status, referenceCode: referenceCode || null },
    });
    broadcastEvent('payment:updated', { orderNumber: order.order_number, orderId, paymentStatus: status }, { orderNumber: order.order_number });
    return updated;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
