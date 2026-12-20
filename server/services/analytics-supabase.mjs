import { sbFetch } from '../supabase.mjs';

function toDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function resolveDateRange(range = '30d', from = '', to = '') {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = new Date(today);
  let end = new Date(today);

  switch (range) {
    case 'today': break;
    case 'yesterday': start.setDate(start.getDate() - 1); end.setDate(end.getDate() - 1); break;
    case '7d': start.setDate(start.getDate() - 6); break;
    case '30d': start.setDate(start.getDate() - 29); break;
    case 'month': start = new Date(now.getFullYear(), now.getMonth(), 1); break;
    case 'year': start = new Date(now.getFullYear(), 0, 1); break;
    case 'all': start = new Date(2020, 0, 1); break;
    case 'custom':
      if (/^\d{4}-\d{2}-\d{2}$/.test(from)) start = new Date(`${from}T00:00:00`);
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) end = new Date(`${to}T00:00:00`);
      if (start > end) [start, end] = [end, start];
      break;
    default: start.setDate(start.getDate() - 29);
  }

  const startDate = toDateStr(start);
  const endDate = toDateStr(end);
  const dayCount = Math.max(1, Math.round((end - start) / 86400000) + 1);
  const prevEnd = new Date(start); prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd); prevStart.setDate(prevStart.getDate() - (dayCount - 1));

  return {
    range,
    startDate,
    endDate,
    startIso: `${startDate}T00:00:00.000Z`,
    endIso: `${endDate}T23:59:59.999Z`,
    prevStartDate: toDateStr(prevStart),
    prevEndDate: toDateStr(prevEnd),
    prevStartIso: `${toDateStr(prevStart)}T00:00:00.000Z`,
    prevEndIso: `${toDateStr(prevEnd)}T23:59:59.999Z`,
    dayCount,
  };
}

function isRealized(o) {
  const pay = Array.isArray(o.payments) ? o.payments[0] : o.payments;
  return o.status !== 'cancelled' && (o.status === 'completed' || pay?.status === 'paid');
}

function bucketOf(iso, granularity) {
  const datePart = String(iso || '').slice(0, 10);
  if (granularity === 'year') return datePart.slice(0, 4);
  if (granularity === 'month') return datePart.slice(0, 7);
  if (granularity === 'week') {
    const d = new Date(`${datePart}T00:00:00Z`);
    const onejan = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((d - onejan) / 86400000 + onejan.getUTCDay() + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
  }
  return datePart;
}

function computeAgg(orders, expenses) {
  let validOrders = 0;
  let cancelledOrders = 0;
  let pendingOrders = 0;
  let realizedOrders = 0;
  let revenue = 0;
  let netProductSales = 0;
  let deliveryRevenue = 0;
  let totalDiscount = 0;
  let cogs = 0;
  let productsSold = 0;

  for (const o of orders) {
    if (o.status === 'cancelled') cancelledOrders += 1;
    else validOrders += 1;
    if (['pending', 'confirmed', 'preparing', 'ready', 'on_delivery'].includes(o.status)) pendingOrders += 1;
    if (isRealized(o)) {
      realizedOrders += 1;
      revenue += Number(o.total_amount) || 0;
      netProductSales += (Number(o.subtotal_amount) || 0) - (Number(o.discount_amount) || 0);
      deliveryRevenue += Number(o.delivery_fee) || 0;
      totalDiscount += Number(o.discount_amount) || 0;
      cogs += Number(o.total_cost_amount) || 0;
      for (const it of o.order_items || []) productsSold += Number(it.quantity) || 0;
    }
  }

  const totalExp = expenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const grossProfit = netProductSales - cogs;
  const netProfit = grossProfit - totalExp;
  return {
    totalOrders: orders.length,
    validOrders,
    realizedOrders,
    cancelledOrders,
    pendingOrders,
    productsSold,
    revenue,
    netProductSales,
    deliveryRevenue,
    totalDiscount,
    cogs,
    grossProfit,
    grossMarginPct: netProductSales > 0 ? Number(((grossProfit / netProductSales) * 100).toFixed(1)) : 0,
    expenses: totalExp,
    netProfit,
    netMarginPct: netProductSales > 0 ? Number(((netProfit / netProductSales) * 100).toFixed(1)) : 0,
    averageOrderValue: realizedOrders > 0 ? Math.round(revenue / realizedOrders) : 0,
  };
}

function pctChange(cur, prev) {
  if (prev === 0) return cur > 0 ? 100 : 0;
  return Number((((cur - prev) / Math.abs(prev)) * 100).toFixed(1));
}

export async function getRangeData(dr) {
  const [orders, expenses] = await Promise.all([
    sbFetch(
      `orders?created_at=gte.${encodeURIComponent(dr.startIso)}&created_at=lte.${encodeURIComponent(dr.endIso)}&select=*,order_items(*),payments(*)&order=created_at.desc&limit=1000`
    ),
    sbFetch(
      `expenses?expense_date=gte.${dr.startDate}&expense_date=lte.${dr.endDate}&select=*&order=expense_date.desc`
    ),
  ]);
  return { orders: orders || [], expenses: expenses || [] };
}

export function buildTimeSeries(orders, expenses, dr, granularity = 'day') {
  const merged = new Map();
  for (const o of orders) {
    if (!isRealized(o)) continue;
    const b = bucketOf(o.created_at, granularity);
    const cur = merged.get(b) || { bucket: b, orders: 0, revenue: 0, netSales: 0, cogs: 0, expenses: 0, grossProfit: 0, netProfit: 0 };
    cur.orders += 1;
    cur.revenue += Number(o.total_amount) || 0;
    const ns = (Number(o.subtotal_amount) || 0) - (Number(o.discount_amount) || 0);
    cur.netSales += ns;
    cur.cogs += Number(o.total_cost_amount) || 0;
    cur.grossProfit = cur.netSales - cur.cogs;
    cur.netProfit = cur.grossProfit - cur.expenses;
    merged.set(b, cur);
  }
  for (const e of expenses) {
    const b = bucketOf(e.expense_date, granularity);
    const cur = merged.get(b) || { bucket: b, orders: 0, revenue: 0, netSales: 0, cogs: 0, expenses: 0, grossProfit: 0, netProfit: 0 };
    cur.expenses += Number(e.amount) || 0;
    cur.netProfit = cur.grossProfit - cur.expenses;
    merged.set(b, cur);
  }

  if (granularity === 'day' && dr.dayCount <= 31) {
    const result = [];
    const cur = new Date(`${dr.startDate}T00:00:00`);
    const end = new Date(`${dr.endDate}T00:00:00`);
    while (cur <= end) {
      const k = toDateStr(cur);
      result.push(merged.get(k) || { bucket: k, orders: 0, revenue: 0, netSales: 0, cogs: 0, expenses: 0, grossProfit: 0, netProfit: 0 });
      cur.setDate(cur.getDate() + 1);
    }
    return result;
  }
  return Array.from(merged.values()).sort((a, b) => a.bucket.localeCompare(b.bucket));
}

export async function getProductAnalyticsSupabase(orders) {
  const prods = await sbFetch('products?select=id,name,sku,stock_qty,price,categories(name)&order=id.asc');
  const map = new Map();
  for (const p of prods || []) {
    map.set(p.id, {
      productId: p.id,
      productName: p.name,
      sku: p.sku || '',
      categoryName: p.categories?.name || '',
      stockQty: Number(p.stock_qty) || 0,
      currentPrice: Number(p.price) || 0,
      qtySold: 0,
      revenue: 0,
      cogs: 0,
    });
  }
  for (const o of orders) {
    if (!isRealized(o)) continue;
    for (const it of o.order_items || []) {
      const entry = it.product_id && map.get(it.product_id);
      if (entry) {
        entry.qtySold += Number(it.quantity) || 0;
        entry.revenue += Number(it.line_total) || 0;
        entry.cogs += Number(it.line_cost_total) || 0;
      }
    }
  }
  const rows = Array.from(map.values());
  const totalRev = rows.reduce((s, r) => s + r.revenue, 0);
  return rows
    .map((r) => ({
      ...r,
      profit: r.revenue - r.cogs,
      contributionPct: totalRev > 0 ? Number(((r.revenue / totalRev) * 100).toFixed(1)) : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue || b.qtySold - a.qtySold);
}

export function buildCategorySales(orders) {
  const map = new Map();
  for (const o of orders) {
    if (!isRealized(o)) continue;
    for (const it of o.order_items || []) {
      const key = it.category_name_snapshot || 'Tanpa Kategori';
      const cur = map.get(key) || { categoryName: key, qtySold: 0, revenue: 0, cogs: 0, profit: 0 };
      cur.qtySold += Number(it.quantity) || 0;
      cur.revenue += Number(it.line_total) || 0;
      cur.cogs += Number(it.line_cost_total) || 0;
      cur.profit = cur.revenue - cur.cogs;
      map.set(key, cur);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
}

export async function getOwnerDashboardSupabase(range = '30d', from = '', to = '') {
  const dr = resolveDateRange(range, from, to);
  const [{ orders, expenses }, prevOrders, prevExpenses, livePendingRows, allProds, settingsRows] = await Promise.all([
    getRangeData(dr),
    sbFetch(`orders?created_at=gte.${encodeURIComponent(dr.prevStartIso)}&created_at=lte.${encodeURIComponent(dr.prevEndIso)}&select=*,order_items(*),payments(*)`),
    sbFetch(`expenses?expense_date=gte.${dr.prevStartDate}&expense_date=lte.${dr.prevEndDate}&select=amount`),
    sbFetch(`orders?status=in.(pending,confirmed,preparing,ready,on_delivery)&select=id`),
    sbFetch(`products?select=id,name,sku,stock_qty,low_stock_threshold,categories(name)&order=stock_qty.asc`),
    sbFetch(`store_settings?id=eq.1&select=monthly_revenue_target`),
  ]);

  const current = computeAgg(orders, expenses);
  const previous = computeAgg(prevOrders || [], prevExpenses || []);
  const lowStockProducts = (allProds || [])
    .filter((p) => Number(p.stock_qty) <= Number(p.low_stock_threshold))
    .slice(0, 8)
    .map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      stock_qty: p.stock_qty,
      low_stock_threshold: p.low_stock_threshold,
      category_name: p.categories?.name || '',
    }));

  const payMap = new Map();
  for (const o of orders) {
    if (!isRealized(o)) continue;
    const pay = Array.isArray(o.payments) ? o.payments[0] : o.payments;
    if (!pay?.method) continue;
    const cur = payMap.get(pay.method) || { method: pay.method, count: 0, total: 0 };
    cur.count += 1;
    cur.total += Number(o.total_amount) || 0;
    payMap.set(pay.method, cur);
  }

  const productAnalytics = await getProductAnalyticsSupabase(orders);
  const salesSeries = buildTimeSeries(orders, expenses, dr, dr.dayCount > 90 ? 'month' : 'day');

  return {
    dateRange: { range: dr.range, startDate: dr.startDate, endDate: dr.endDate, dayCount: dr.dayCount },
    kpis: {
      ...current,
      livePendingOrders: (livePendingRows || []).length,
      monthlyRevenueTarget: Number(settingsRows?.[0]?.monthly_revenue_target) || 0,
    },
    comparison: {
      revenuePct: pctChange(current.revenue, previous.revenue),
      ordersPct: pctChange(current.realizedOrders, previous.realizedOrders),
      productsSoldPct: pctChange(current.productsSold, previous.productsSold),
      grossProfitPct: pctChange(current.grossProfit, previous.grossProfit),
      netProfitPct: pctChange(current.netProfit, previous.netProfit),
      expensesPct: pctChange(current.expenses, previous.expenses),
    },
    salesSeries,
    topProducts: productAnalytics.slice(0, 5),
    paymentBreakdown: Array.from(payMap.values()),
    lowStockProducts,
  };
}

export async function getFinanceSummarySupabase(range = '30d', from = '', to = '') {
  const dr = resolveDateRange(range, from, to);
  const { orders, expenses } = await getRangeData(dr);
  const summary = computeAgg(orders, expenses);
  const expCatMap = new Map();
  for (const e of expenses) {
    const cur = expCatMap.get(e.category) || { category: e.category, count: 0, total: 0 };
    cur.count += 1;
    cur.total += Number(e.amount) || 0;
    expCatMap.set(e.category, cur);
  }
  const recentIncome = orders
    .filter(isRealized)
    .slice(0, 100)
    .map((o) => {
      const p = Array.isArray(o.payments) ? o.payments[0] : o.payments;
      return {
        id: o.id,
        order_number: o.order_number,
        customer_name: o.customer_name,
        total_amount: o.total_amount,
        subtotal_amount: o.subtotal_amount,
        discount_amount: o.discount_amount,
        delivery_fee: o.delivery_fee,
        total_cost_amount: o.total_cost_amount,
        status: o.status,
        created_at: o.created_at,
        payment_method: p?.method || null,
        payment_status: p?.status || null,
      };
    });

  return {
    dateRange: { range: dr.range, startDate: dr.startDate, endDate: dr.endDate },
    summary,
    expensesByCategory: Array.from(expCatMap.values()).sort((a, b) => b.total - a.total),
    recentIncome,
    expenses,
  };
}
