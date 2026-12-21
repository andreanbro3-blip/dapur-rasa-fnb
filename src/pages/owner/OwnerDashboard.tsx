import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  ShoppingBag,
  PackageCheck,
  Calculator,
  PiggyBank,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatCompactRupiah, formatDateShort } from '../../lib/format';
import { useRealtime } from '../../lib/realtime';
import { DateRangeFilter, LoadingSpinner } from '../../components/ui';

function DeltaBadge({ pct }: { pct: number }) {
  const positive = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
        positive ? 'text-emerald-700' : 'text-red-700'
      }`}
    >
      {positive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      {positive ? '+' : ''}
      {pct}%
    </span>
  );
}

export function OwnerDashboard() {
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom' && from) qs.set('from', from);
      if (range === 'custom' && to) qs.set('to', to);
      const res = await apiFetch(`/api/owner/dashboard?${qs.toString()}`);
      setData(res);
    } catch (err: any) {
      if (!silent) setErrorMsg(err?.message || 'Gagal memuat data dashboard owner.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    load(false);
  }, [load]);

  // Automatic real-time sync whenever customer orders, admin updates status/payment/stock, or owner adds expense!
  useRealtime(['order:created', 'order:updated', 'payment:updated', 'stock:updated', 'finance:updated'], () => {
    load(true);
  });

  if (loading && !data) return <LoadingSpinner label="Menghitung KPI bisnis..." />;
  if (errorMsg && !data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-red-900">{errorMsg}</p>
        <button type="button" onClick={() => load(false)} className="min-h-[40px] rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white">
          Coba Lagi
        </button>
      </div>
    );
  }
  if (!data) return null;

  const { kpis, comparison, salesSeries, topProducts, paymentBreakdown, lowStockProducts, dateRange } = data;
  const targetPct =
    kpis.monthlyRevenueTarget > 0
      ? Math.min(100, Math.round((kpis.revenue / kpis.monthlyRevenueTarget) * 100))
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Ringkasan Bisnis</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Periode {dateRange.startDate} s/d {dateRange.endDate} · Terhubung real-time ke database utama
          </p>
        </div>
        <DateRangeFilter
          value={range}
          from={from}
          to={to}
          accent="owner"
          onChange={(n) => {
            setRange(n.range);
            if (n.from !== undefined) setFrom(n.from);
            if (n.to !== undefined) setTo(n.to);
          }}
        />
      </div>

      {/* 7 Executive KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Revenue</span>
            <Wallet className="w-4 h-4 text-[#0F766E]" />
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">{formatRupiah(kpis.revenue)}</p>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>vs periode lalu</span>
            <DeltaBadge pct={comparison.revenuePct} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Orders</span>
            <ShoppingBag className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">{kpis.realizedOrders}</p>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>terbayar/selesai</span>
            <DeltaBadge pct={comparison.ordersPct} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Produk Terjual</span>
            <PackageCheck className="w-4 h-4 text-teal-700" />
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">{kpis.productsSold}</p>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>total porsi</span>
            <DeltaBadge pct={comparison.productsSoldPct} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Average Order Value</span>
            <Calculator className="w-4 h-4 text-slate-600" />
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-slate-900 tabular-nums">{formatRupiah(kpis.averageOrderValue)}</p>
          <p className="mt-1 text-[11px] text-slate-500">rata-rata per transaksi</p>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Gross Profit</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-emerald-800 tabular-nums">{formatRupiah(kpis.grossProfit)}</p>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>margin {kpis.grossMarginPct}%</span>
            <DeltaBadge pct={comparison.grossProfitPct} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Net Profit</span>
            <PiggyBank className="w-4 h-4 text-[#0F766E]" />
          </div>
          <p className={`mt-2 text-lg sm:text-2xl font-bold tabular-nums ${kpis.netProfit >= 0 ? 'text-[#0F766E]' : 'text-red-700'}`}>
            {formatRupiah(kpis.netProfit)}
          </p>
          <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
            <span>beban {formatCompactRupiah(kpis.expenses)}</span>
            <DeltaBadge pct={comparison.netProfitPct} />
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pending Orders</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold text-amber-700 tabular-nums">{kpis.livePendingOrders}</p>
          <p className="mt-1 text-[11px] text-slate-500">pesanan aktif saat ini</p>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-[#101824] text-white p-4">
          <span className="text-xs font-medium text-slate-300">Target Bulanan</span>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums">{targetPct}%</p>
          <div className="mt-2 h-2 w-full rounded-full bg-slate-700 overflow-hidden">
            <div className="h-full bg-[#14B8A6] rounded-full transition-all" style={{ width: `${targetPct}%` }} />
          </div>
          <p className="mt-1 text-[10px] text-slate-400 tabular-nums">Target {formatCompactRupiah(kpis.monthlyRevenueTarget)}</p>
        </div>
      </div>

      {/* Zero-state honesty notice */}
      {kpis.realizedOrders === 0 && kpis.expenses === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-4 text-sm text-slate-600">
          Belum ada transaksi terverifikasi atau pengeluaran pada periode ini. Semua angka ditampilkan jujur sebagai <strong>Rp0</strong> dari database utama.
        </div>
      )}

      {/* Main Chart + Payment Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Revenue & Gross Profit Overview</h2>
            <Link to="/owner/analytics" className="text-xs font-semibold text-[#0F766E] hover:underline">
              Detail Analitik →
            </Link>
          </div>
          <div className="h-64 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={salesSeries}>
                <defs>
                  <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F766E" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gpFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bucket" tickFormatter={formatDateShort} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tickFormatter={formatCompactRupiah} tick={{ fontSize: 11, fill: '#64748B' }} width={52} />
                <Tooltip
                  formatter={(v: any, name: any) => [
                    formatRupiah(Number(v)),
                    name === 'revenue' ? 'Omzet' : 'Laba Kotor',
                  ]}
                  labelFormatter={(l) => formatDateShort(String(l))}
                />
                <Area type="monotone" dataKey="revenue" stroke="#0F766E" strokeWidth={2} fill="url(#revFill)" />
                <Area type="monotone" dataKey="grossProfit" stroke="#1D4ED8" strokeWidth={2} fill="url(#gpFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Metode Pembayaran</h2>
          {paymentBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">Belum ada transaksi terbayar.</p>
          ) : (
            <div className="space-y-3">
              {paymentBreakdown.map((pm: any) => (
                <div key={pm.method} className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <div className="flex justify-between text-xs font-semibold uppercase text-slate-700">
                    <span>{pm.method}</span>
                    <span className="tabular-nums">{pm.count} trx</span>
                  </div>
                  <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">{formatRupiah(pm.total)}</p>
                </div>
              ))}
            </div>
          )}

          <div className="border-t border-slate-200 pt-3">
            <h3 className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 mb-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" /> Peringatan Stok Menipis
            </h3>
            {lowStockProducts.length === 0 ? (
              <p className="text-xs text-slate-500">Semua stok aman.</p>
            ) : (
              <div className="space-y-1.5">
                {lowStockProducts.slice(0, 4).map((lp: any) => (
                  <div key={lp.id} className="flex justify-between text-xs">
                    <span className="text-slate-700 truncate">{lp.name}</span>
                    <span className="font-bold text-amber-700 tabular-nums">{lp.stock_qty}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Top Selling Products */}
      <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Produk Terlaris</h2>
          <Link to="/owner/products" className="text-xs font-semibold text-[#0F766E] hover:underline">
            Analisis Lengkap →
          </Link>
        </div>
        {topProducts.every((p: any) => p.qtySold === 0) ? (
          <p className="text-xs text-slate-500 py-6 text-center">Belum ada penjualan produk pada periode ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[520px]">
              <thead className="text-xs font-semibold text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 pr-4">Produk</th>
                  <th className="py-2.5 pr-4">Kategori</th>
                  <th className="py-2.5 pr-4 text-right">Terjual</th>
                  <th className="py-2.5 pr-4 text-right">Pendapatan</th>
                  <th className="py-2.5 text-right">Kontribusi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topProducts.filter((p: any) => p.qtySold > 0).map((p: any) => (
                  <tr key={p.productId}>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">{p.productName}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{p.categoryName}</td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{p.qtySold}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold tabular-nums">{formatRupiah(p.revenue)}</td>
                    <td className="py-2.5 text-right tabular-nums text-[#0F766E] font-semibold">{p.contributionPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
