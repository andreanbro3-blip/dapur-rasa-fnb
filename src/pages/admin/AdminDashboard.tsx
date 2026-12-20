import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingBag,
  Banknote,
  Clock,
  Flame,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatCompactRupiah, formatDateShort, formatDateTime, ORDER_STATUS_META, PAYMENT_STATUS_META } from '../../lib/format';
import { useRealtime } from '../../lib/realtime';
import { Badge, EmptyState, LoadingSpinner } from '../../components/ui';

export function AdminDashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch('/api/admin/dashboard');
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtime(['order:created', 'order:updated', 'payment:updated', 'stock:updated'], () => {
    load();
  });

  if (loading) return <LoadingSpinner label="Memuat dashboard admin..." />;
  if (!data) return null;

  const { kpis, lowStock, topProducts, salesSeries, recentOrders, recentIncome = [] } = data;

  const cards = [
    { label: 'Pemasukan Hari Ini', value: formatRupiah(kpis.todayIncome), icon: Banknote, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Total Pemasukan', value: formatRupiah(kpis.totalIncome), icon: TrendingUp, tone: 'text-teal-700 bg-teal-50' },
    { label: 'Pesanan Masuk', value: String(kpis.incomingOrders), icon: Clock, tone: 'text-amber-700 bg-amber-50' },
    { label: 'Sedang Diproses', value: String(kpis.processingOrders), icon: Flame, tone: 'text-orange-700 bg-orange-50' },
    { label: 'Pesanan Selesai', value: String(kpis.completedTotal), icon: CheckCircle2, tone: 'text-emerald-700 bg-emerald-50' },
    { label: 'Stok Menipis', value: String(kpis.lowStockCount), icon: AlertTriangle, tone: 'text-red-700 bg-red-50' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#171B22]">Dashboard Operasional</h1>
          <p className="text-xs sm:text-sm text-[#5A6472]">
            Kelola status pesanan langsung dari sini. Setiap pesanan yang ditandai <strong>Selesai</strong> otomatis tercatat sebagai <strong>Pemasukan</strong>.
          </p>
        </div>
        <Link
          to="/admin/orders"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B8421F] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#963417]"
        >
          Kelola Pesanan <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-[#E2E5EA] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5A6472]">{c.label}</span>
              <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${c.tone}`}>
                <c.icon className="w-4 h-4" />
              </div>
            </div>
            <p className="mt-2 text-lg sm:text-2xl font-bold text-[#171B22] tabular-nums">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Chart + Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl border border-[#E2E5EA] bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-[#171B22] mb-4">Grafik Pemasukan 7 Hari Terakhir</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E5EA" />
                <XAxis dataKey="bucket" tickFormatter={formatDateShort} tick={{ fontSize: 11, fill: '#5A6472' }} />
                <YAxis tickFormatter={formatCompactRupiah} tick={{ fontSize: 11, fill: '#5A6472' }} width={52} />
                <Tooltip
                  formatter={(v: any) => [formatRupiah(Number(v)), 'Pemasukan']}
                  labelFormatter={(l) => formatDateShort(String(l))}
                />
                <Bar dataKey="revenue" fill="#0F766E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2E5EA] bg-white p-4 sm:p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#171B22]">Stok Hampir Habis</h2>
            <Link to="/admin/inventory" className="text-xs font-semibold text-[#B8421F] hover:underline">
              Restok →
            </Link>
          </div>
          {lowStock.length === 0 ? (
            <p className="text-xs text-[#5A6472] py-6 text-center">Semua stok berada di atas batas minimum.</p>
          ) : (
            <div className="space-y-2.5 flex-1">
              {lowStock.map((p: any) => (
                <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#171B22] truncate">{p.name}</p>
                    <p className="text-[11px] text-[#5A6472]">Min: {p.low_stock_threshold}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${p.stock_qty === 0 ? 'bg-red-100 text-red-800' : 'bg-amber-200 text-amber-900'}`}>
                    {p.stock_qty}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pemasukan dari Pesanan Selesai + Pesanan Terbaru */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#E2E5EA] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#171B22]">Pemasukan Terbaru (Pesanan Selesai)</h2>
            <Link to="/admin/transactions" className="text-xs font-semibold text-[#0F766E] hover:underline">
              Semua →
            </Link>
          </div>
          {recentIncome.length === 0 ? (
            <EmptyState
              icon={Banknote}
              title="Belum ada pemasukan"
              description="Saat admin menekan tombol Selesai pada pesanan, nominalnya otomatis masuk ke daftar pemasukan ini."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentIncome.map((inc: any) => (
                <div key={inc.id} className="py-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#171B22] truncate">{inc.customer_name}</p>
                    <p className="text-[11px] text-[#5A6472] tabular-nums">
                      {inc.order_number} · {inc.payment_method?.toUpperCase()} · {formatDateTime(inc.updated_at || inc.created_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-emerald-700 tabular-nums">+{formatRupiah(inc.total_amount)}</p>
                    <span className="text-[10px] font-semibold text-emerald-700">Lunas</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#E2E5EA] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#171B22]">Antrean Pesanan Terbaru</h2>
            <Link to="/admin/orders" className="text-xs font-semibold text-[#B8421F] hover:underline">
              Kelola →
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="Belum ada pesanan masuk"
              description="Pesanan baru dari website pelanggan akan muncul otomatis di sini."
            />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentOrders.map((o: any) => (
                <div key={o.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#171B22] truncate">{o.customer_name}</p>
                    <p className="text-[11px] text-[#5A6472] tabular-nums">{o.order_number} · {formatDateTime(o.created_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold tabular-nums">{formatRupiah(o.total_amount)}</span>
                    <Badge className={ORDER_STATUS_META[o.status as keyof typeof ORDER_STATUS_META]?.className || ''}>
                      {ORDER_STATUS_META[o.status as keyof typeof ORDER_STATUS_META]?.label || o.status}
                    </Badge>
                    {o.payment_status && (
                      <Badge className={PAYMENT_STATUS_META[o.payment_status as keyof typeof PAYMENT_STATUS_META]?.className || ''}>
                        {o.payment_method?.toUpperCase()}
                      </Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top Products */}
      <div className="rounded-2xl border border-[#E2E5EA] bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-[#171B22] mb-3">Menu Terlaris (7 Hari Terakhir)</h2>
        {topProducts.length === 0 ? (
          <p className="text-xs text-[#5A6472] py-4 text-center">Belum ada penjualan pada 7 hari terakhir.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {topProducts.map((p: any, i: number) => (
              <div key={p.productId} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-slate-500">#{i + 1}</span>
                  <span className="font-semibold text-slate-700 tabular-nums">{p.qtySold} porsi</span>
                </div>
                <p className="text-xs font-semibold text-[#171B22] truncate">{p.productName}</p>
                <p className="text-xs font-bold text-[#0F766E] tabular-nums mt-1">{formatRupiah(p.revenue)}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
