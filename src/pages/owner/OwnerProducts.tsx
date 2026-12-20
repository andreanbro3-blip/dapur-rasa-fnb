import React, { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatCompactRupiah } from '../../lib/format';
import { DateRangeFilter, LoadingSpinner } from '../../components/ui';

const COLORS = ['#0F766E', '#1D4ED8', '#B45309', '#475569', '#059669', '#64748B'];

export function OwnerProducts() {
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom' && from) qs.set('from', from);
      if (range === 'custom' && to) qs.set('to', to);
      setData(await apiFetch(`/api/owner/products?${qs.toString()}`));
    } finally {
      setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <LoadingSpinner />;
  if (!data) return null;

  const { products, categories } = data;
  const best = [...products].sort((a, b) => b.qtySold - a.qtySold).slice(0, 5);
  const least = [...products].sort((a, b) => a.qtySold - b.qtySold).slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Analisis Produk</h1>
          <p className="text-xs sm:text-sm text-slate-500">Produk terlaris, paling lambat terjual, kontribusi omzet, dan penjualan per kategori.</p>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Pendapatan per Kategori</h2>
          {categories.length === 0 ? (
            <p className="text-xs text-slate-500 py-14 text-center">Belum ada penjualan kategori pada periode ini.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categories} dataKey="revenue" nameKey="categoryName" cx="50%" cy="50%" outerRadius={80} label>
                    {categories.map((_: any, i: number) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => formatRupiah(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">Top 5 Produk berdasarkan Pendapatan</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={best} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" tickFormatter={formatCompactRupiah} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="productName" width={120} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(v: any) => formatRupiah(Number(v))} />
                <Bar dataKey="revenue" fill="#0F766E" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Best vs Least */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-emerald-800 mb-3">Best Selling Products</h2>
          <div className="space-y-2">
            {best.map((p: any) => (
              <div key={p.productId} className="flex justify-between text-xs border-b border-slate-100 pb-2">
                <span className="font-medium text-slate-800">{p.productName}</span>
                <span className="tabular-nums text-slate-600">{p.qtySold} pcs · <strong>{formatRupiah(p.revenue)}</strong></span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-amber-800 mb-3">Least Selling Products</h2>
          <div className="space-y-2">
            {least.map((p: any) => (
              <div key={p.productId} className="flex justify-between text-xs border-b border-slate-100 pb-2">
                <span className="font-medium text-slate-800">{p.productName}</span>
                <span className="tabular-nums text-slate-600">{p.qtySold} pcs · stok {p.stockQty}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Full Table */}
      <div className="rounded-2xl border border-[#DFE4EC] bg-white overflow-x-auto">
        <table className="w-full text-sm text-left min-w-[700px]">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-[#DFE4EC]">
            <tr>
              <th className="px-4 py-3">Produk</th>
              <th className="px-4 py-3">Kategori</th>
              <th className="px-4 py-3 text-right">Qty Terjual</th>
              <th className="px-4 py-3 text-right">Pendapatan</th>
              <th className="px-4 py-3 text-right">HPP</th>
              <th className="px-4 py-3 text-right">Laba Kotor</th>
              <th className="px-4 py-3 text-right">Kontribusi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((p: any) => (
              <tr key={p.productId} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-semibold text-slate-900">{p.productName}</td>
                <td className="px-4 py-3 text-slate-600">{p.categoryName}</td>
                <td className="px-4 py-3 text-right tabular-nums">{p.qtySold}</td>
                <td className="px-4 py-3 text-right tabular-nums font-medium">{formatRupiah(p.revenue)}</td>
                <td className="px-4 py-3 text-right tabular-nums text-slate-500">{formatRupiah(p.cogs)}</td>
                <td className="px-4 py-3 text-right tabular-nums font-semibold text-emerald-700">{formatRupiah(p.profit)}</td>
                <td className="px-4 py-3 text-right tabular-nums font-semibold text-[#0F766E]">{p.contributionPct}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
