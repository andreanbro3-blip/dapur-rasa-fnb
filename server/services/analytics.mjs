import { db } from '../db.mjs';

function toDateStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function resolveDateRange(range = '30d', from = '', to = '') {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let start = new Date(today);
  let end = new Date(today);

  switch (range) {
    case 'today':
      break;
    case 'yesterday':
      start.setDate(start.getDate() - 1);
      end.setDate(end.getDate() - 1);
      break;
    case '7d':
      start.setDate(start.getDate() - 6);
      break;
    case '30d':
      start.setDate(start.getDate() - 29);
      break;
    case 'month':
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      break;
    case 'year':
      start = new Date(now.getFullYear(), 0, 1);
      break;
    case 'all':
      start = new Date(2020, 0, 1);
      break;
    case 'custom':
      if (/^\d{4}-\d{2}-\d{2}$/.test(from)) start = new Date(`${from}T00:00:00`);
      if (/^\d{4}-\d{2}-\d{2}$/.test(to)) end = new Date(`${to}T00:00:00`);
      if (start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }
      break;
    default:
      start.setDate(start.getDate() - 29);
  }

  const startDate = toDateStr(start);
  const endDate = toDateStr(end);

  // Previous comparison period of equal day count
  const dayCount = Math.max(1, Math.round((end - start) / 86400000) + 1);
  const prevEnd = new Date(start);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (dayCount - 1));

  return {
    range,
    startDate,
    endDate,
    startTs: `${startDate} 00:00:00`,
    endTs: `${endDate} 23:59:59`,
    prevStartDate: toDateStr(prevStart),
    prevEndDate: toDateStr(prevEnd),
    prevStartTs: `${toDateStr(prevStart)} 00:00:00`,
    prevEndTs: `${toDateStr(prevEnd)} 23:59:59`,
    dayCount,
  };
}

// Financial rule:
// - Recognized Revenue for P&L comes from valid orders that are NOT cancelled
//   AND are either completed or have payment status 'paid'.
//   Wait: we also track Total Gross Order Value (all non-cancelled orders) separately
//   so the Owner clearly sees realized revenue vs pending receivables.
const REALIZED_FILTER = `o.status != 'cancelled' AND (o.status = 'completed' OR p.status = 'paid')`;

function getPeriodAggregates(startTs, endTs, startDate, endDate) {
  const orderRow = db
    .prepare(
      `SELECT
         COUNT(*) AS total_orders,
         COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN 1 ELSE 0 END), 0) AS valid_orders,
         COALESCE(SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END), 0) AS cancelled_orders,
         COALESCE(SUM(CASE WHEN o.status IN ('pending','confirmed','preparing','ready','on_delivery') THEN 1 ELSE 0 END), 0) AS pending_orders,
         COALESCE(SUM(CASE WHEN ${REALIZED_FILTER} THEN o.total_amount ELSE 0 END), 0) AS revenue,
         COALESCE(SUM(CASE WHEN ${REALIZED_FILTER} THEN (o.subtotal_amount - o.discount_amount) ELSE 0 END), 0) AS net_product_sales,
         COALESCE(SUM(CASE WHEN ${REALIZED_FILTER} THEN o.delivery_fee ELSE 0 END), 0) AS delivery_revenue,
         COALESCE(SUM(CASE WHEN ${REALIZED_FILTER} THEN o.discount_amount ELSE 0 END), 0) AS total_discount,
         COALESCE(SUM(CASE WHEN ${REALIZED_FILTER} THEN o.total_cost_amount ELSE 0 END), 0) AS cogs,
         COALESCE(SUM(CASE WHEN ${REALIZED_FILTER} THEN 1 ELSE 0 END), 0) AS realized_orders
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.created_at BETWEEN ? AND ?`
    )
    .get(startTs, endTs);

  const itemsSoldRow = db
    .prepare(
      `SELECT COALESCE(SUM(oi.quantity), 0) AS qty_sold
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.created_at BETWEEN ? AND ? AND ${REALIZED_FILTER}`
    )
    .get(startTs, endTs);

  const expenseRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total_expenses
       FROM expenses
       WHERE expense_date BETWEEN ? AND ?`
    )
    .get(startDate, endDate);

  const revenue = Number(orderRow.revenue) || 0;
  const netProductSales = Number(orderRow.net_product_sales) || 0;
  const deliveryRevenue = Number(orderRow.delivery_revenue) || 0;
  const cogs = Number(orderRow.cogs) || 0;
  const expenses = Number(expenseRow.total_expenses) || 0;
  const grossProfit = netProductSales - cogs;
  const netProfit = grossProfit - expenses;
  const realizedOrders = Number(orderRow.realized_orders) || 0;
  const aov = realizedOrders > 0 ? Math.round(revenue / realizedOrders) : 0;

  return {
    totalOrders: Number(orderRow.total_orders) || 0,
    validOrders: Number(orderRow.valid_orders) || 0,
    realizedOrders,
    cancelledOrders: Number(orderRow.cancelled_orders) || 0,
    pendingOrders: Number(orderRow.pending_orders) || 0,
    productsSold: Number(itemsSoldRow.qty_sold) || 0,
    revenue,
    netProductSales,
    deliveryRevenue,
    totalDiscount: Number(orderRow.total_discount) || 0,
    cogs,
    grossProfit,
    grossMarginPct: netProductSales > 0 ? Number(((grossProfit / netProductSales) * 100).toFixed(1)) : 0,
    expenses,
    netProfit,
    netMarginPct: netProductSales > 0 ? Number(((netProfit / netProductSales) * 100).toFixed(1)) : 0,
    averageOrderValue: aov,
  };
}

function pctChange(current, previous) {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / Math.abs(previous)) * 100).toFixed(1));
}

export function getOwnerDashboardData(range = '30d', from = '', to = '') {
  const dr = resolveDateRange(range, from, to);
  const current = getPeriodAggregates(dr.startTs, dr.endTs, dr.startDate, dr.endDate);
  const previous = getPeriodAggregates(dr.prevStartTs, dr.prevEndTs, dr.prevStartDate, dr.prevEndDate);

  // Also count global live pending orders across all time so owner never misses active queue
  const livePendingRow = db
    .prepare(
      `SELECT COUNT(*) AS c FROM orders WHERE status IN ('pending','confirmed','preparing','ready','on_delivery')`
    )
    .get();

  const lowStockProducts = db
    .prepare(
      `SELECT p.id, p.name, p.sku, p.stock_qty, p.low_stock_threshold, c.name AS category_name
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.stock_qty <= p.low_stock_threshold
       ORDER BY p.stock_qty ASC
       LIMIT 8`
    )
    .all();

  const salesSeries = getSalesTimeSeries(dr, dr.dayCount > 90 ? 'month' : 'day');
  const topProducts = getProductAnalytics(dr).slice(0, 5);
  const paymentBreakdown = db
    .prepare(
      `SELECT p.method, COUNT(*) AS count, COALESCE(SUM(o.total_amount), 0) AS total
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       WHERE o.created_at BETWEEN ? AND ? AND ${REALIZED_FILTER}
       GROUP BY p.method`
    )
    .all(dr.startTs, dr.endTs);

  const settings = db.prepare(`SELECT monthly_revenue_target FROM store_settings WHERE id = 1`).get();

  return {
    dateRange: {
      range: dr.range,
      startDate: dr.startDate,
      endDate: dr.endDate,
      dayCount: dr.dayCount,
    },
    kpis: {
      ...current,
      livePendingOrders: Number(livePendingRow.c) || 0,
      monthlyRevenueTarget: settings ? Number(settings.monthly_revenue_target) : 0,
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
    topProducts,
    paymentBreakdown,
    lowStockProducts,
  };
}

export function getSalesTimeSeries(dr, granularity = 'day') {
  let bucketExpr;
  if (granularity === 'year') {
    bucketExpr = `strftime('%Y', o.created_at)`;
  } else if (granularity === 'month') {
    bucketExpr = `strftime('%Y-%m', o.created_at)`;
  } else if (granularity === 'week') {
    bucketExpr = `strftime('%Y-W%W', o.created_at)`;
  } else {
    bucketExpr = `strftime('%Y-%m-%d', o.created_at)`;
  }

  const salesRows = db
    .prepare(
      `SELECT
         ${bucketExpr} AS bucket,
         COUNT(*) AS orders,
         COALESCE(SUM(o.total_amount), 0) AS revenue,
         COALESCE(SUM(o.subtotal_amount - o.discount_amount), 0) AS net_sales,
         COALESCE(SUM(o.total_cost_amount), 0) AS cogs
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.created_at BETWEEN ? AND ? AND ${REALIZED_FILTER}
       GROUP BY bucket
       ORDER BY bucket ASC`
    )
    .all(dr.startTs, dr.endTs);

  let expBucketExpr;
  if (granularity === 'year') expBucketExpr = `strftime('%Y', expense_date)`;
  else if (granularity === 'month') expBucketExpr = `strftime('%Y-%m', expense_date)`;
  else if (granularity === 'week') expBucketExpr = `strftime('%Y-W%W', expense_date)`;
  else expBucketExpr = `expense_date`;

  const expRows = db
    .prepare(
      `SELECT ${expBucketExpr} AS bucket, COALESCE(SUM(amount), 0) AS expenses
       FROM expenses
       WHERE expense_date BETWEEN ? AND ?
       GROUP BY bucket
       ORDER BY bucket ASC`
    )
    .all(dr.startDate, dr.endDate);

  const merged = new Map();
  for (const r of salesRows) {
    merged.set(r.bucket, {
      bucket: r.bucket,
      orders: Number(r.orders) || 0,
      revenue: Number(r.revenue) || 0,
      netSales: Number(r.net_sales) || 0,
      cogs: Number(r.cogs) || 0,
      expenses: 0,
      grossProfit: (Number(r.net_sales) || 0) - (Number(r.cogs) || 0),
      netProfit: (Number(r.net_sales) || 0) - (Number(r.cogs) || 0),
    });
  }
  for (const e of expRows) {
    const existing = merged.get(e.bucket) || {
      bucket: e.bucket,
      orders: 0,
      revenue: 0,
      netSales: 0,
      cogs: 0,
      expenses: 0,
      grossProfit: 0,
      netProfit: 0,
    };
    existing.expenses = Number(e.expenses) || 0;
    existing.netProfit = existing.grossProfit - existing.expenses;
    merged.set(e.bucket, existing);
  }

  // For daily range <= 31 days, fill empty days so chart axis is accurate
  if (granularity === 'day' && dr.dayCount <= 31) {
    const result = [];
    const cur = new Date(`${dr.startDate}T00:00:00`);
    const end = new Date(`${dr.endDate}T00:00:00`);
    while (cur <= end) {
      const key = toDateStr(cur);
      result.push(
        merged.get(key) || {
          bucket: key,
          orders: 0,
          revenue: 0,
          netSales: 0,
          cogs: 0,
          expenses: 0,
          grossProfit: 0,
          netProfit: 0,
        }
      );
      cur.setDate(cur.getDate() + 1);
    }
    return result;
  }

  return Array.from(merged.values()).sort((a, b) => a.bucket.localeCompare(b.bucket));
}

export function getProductAnalytics(dr) {
  const rows = db
    .prepare(
      `SELECT
         p.id AS product_id,
         p.name AS product_name,
         p.sku,
         p.stock_qty,
         p.price AS current_price,
         c.name AS category_name,
         COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.quantity ELSE 0 END), 0) AS qty_sold,
         COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.line_total ELSE 0 END), 0) AS revenue,
         COALESCE(SUM(CASE WHEN o.id IS NOT NULL THEN oi.line_cost_total ELSE 0 END), 0) AS cogs
       FROM products p
       JOIN categories c ON c.id = p.category_id
       LEFT JOIN order_items oi ON oi.product_id = p.id
       LEFT JOIN orders o ON o.id = oi.order_id AND o.created_at BETWEEN ? AND ?
       LEFT JOIN payments pm ON pm.order_id = o.id
       WHERE o.id IS NULL OR (o.status != 'cancelled' AND (o.status = 'completed' OR pm.status = 'paid'))
       GROUP BY p.id
       ORDER BY revenue DESC, qty_sold DESC`
    )
    .all(dr.startTs, dr.endTs);

  const totalRevenue = rows.reduce((sum, r) => sum + Number(r.revenue || 0), 0);
  return rows.map((r) => {
    const rev = Number(r.revenue) || 0;
    const cogs = Number(r.cogs) || 0;
    return {
      productId: r.product_id,
      productName: r.product_name,
      sku: r.sku || '',
      categoryName: r.category_name,
      stockQty: Number(r.stock_qty) || 0,
      currentPrice: Number(r.current_price) || 0,
      qtySold: Number(r.qty_sold) || 0,
      revenue: rev,
      cogs,
      profit: rev - cogs,
      contributionPct: totalRevenue > 0 ? Number(((rev / totalRevenue) * 100).toFixed(1)) : 0,
    };
  });
}

export function getCategorySales(dr) {
  const rows = db
    .prepare(
      `SELECT
         oi.category_name_snapshot AS category_name,
         COALESCE(SUM(oi.quantity), 0) AS qty_sold,
         COALESCE(SUM(oi.line_total), 0) AS revenue,
         COALESCE(SUM(oi.line_cost_total), 0) AS cogs
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.created_at BETWEEN ? AND ? AND ${REALIZED_FILTER}
       GROUP BY oi.category_name_snapshot
       ORDER BY revenue DESC`
    )
    .all(dr.startTs, dr.endTs);
  return rows.map((r) => ({
    categoryName: r.category_name || 'Tanpa Kategori',
    qtySold: Number(r.qty_sold) || 0,
    revenue: Number(r.revenue) || 0,
    cogs: Number(r.cogs) || 0,
    profit: (Number(r.revenue) || 0) - (Number(r.cogs) || 0),
  }));
}

export function getFinanceSummary(range = '30d', from = '', to = '') {
  const dr = resolveDateRange(range, from, to);
  const summary = getPeriodAggregates(dr.startTs, dr.endTs, dr.startDate, dr.endDate);

  const expensesByCategory = db
    .prepare(
      `SELECT category, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
       FROM expenses
       WHERE expense_date BETWEEN ? AND ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(dr.startDate, dr.endDate);

  const recentIncome = db
    .prepare(
      `SELECT o.id, o.order_number, o.customer_name, o.total_amount, o.subtotal_amount,
              o.discount_amount, o.delivery_fee, o.total_cost_amount, o.status,
              o.created_at, p.method AS payment_method, p.status AS payment_status
       FROM orders o
       LEFT JOIN payments p ON p.order_id = o.id
       WHERE o.created_at BETWEEN ? AND ? AND ${REALIZED_FILTER}
       ORDER BY o.created_at DESC
       LIMIT 100`
    )
    .all(dr.startTs, dr.endTs);

  const expensesList = db
    .prepare(
      `SELECT e.*, pr.full_name AS created_by_name
       FROM expenses e
       LEFT JOIN profiles pr ON pr.id = e.created_by
       WHERE e.expense_date BETWEEN ? AND ?
       ORDER BY e.expense_date DESC, e.id DESC`
    )
    .all(dr.startDate, dr.endDate);

  return {
    dateRange: { range: dr.range, startDate: dr.startDate, endDate: dr.endDate },
    summary,
    expensesByCategory,
    recentIncome,
    expenses: expensesList,
  };
}
