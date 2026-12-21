import React, { useEffect, useState, useCallback } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  BarChart,
} from 'recharts';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatCompactRupiah, formatDateShort } from '../../lib/format';
import { useRealtime } from '../../lib/realtime';
import { DateRangeFilter, LoadingSpinner } from '../../components/ui';

export function OwnerAnalytics() {
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month' | 'year'>('day');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({ range, granularity });
      if (range === 'custom' && from) qs.set('from', from);
      if (range === 'custom' && to) qs.set('to', to);
      const res = await apiFetch(`/api/owner/analytics?${qs.toString()}`);
      setData(res);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [range, from, to, granularity]);

  useEffect(() => {
    load(false);
  }, [load]);

  useRealtime(['order:created', 'order:updated', 'payment:updated', 'finance:updated'], () => load(true));

  if (loading && !data) return <LoadingSpinner />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Analitik Penjualan</h1>
          <p className="text-xs sm:text-sm text-slate-500">Perbandingan omzet, laba bersih, pengeluaran, dan jumlah transaksi.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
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
          <select
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as any)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
          >
            <option value="day">Harian</option>
            <option value="week">Mingguan</option>
            <option value="month">Bulanan</option>
            <option value="year">Tahunan</option>
          </select>
        </div>
      </div>

      {/* Revenue vs Gross Profit vs Net Profit */}
      <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">Omzet, Pengeluaran & Laba Bersih</h2>
        <div className="h-72 sm:h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data.series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="bucket" tickFormatter={(v) => (granularity === 'day' ? formatDateShort(v) : v)} tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tickFormatter={formatCompactRupiah} tick={{ fontSize: 11, fill: '#64748B' }} width={52} />
              <Tooltip formatter={(v: any) => formatRupiah(Number(v))} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="revenue" name="Omzet" fill="#0F766E" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expenses" name="Pengeluaran" fill="#B45309" radius={[4, 4, 0, 0]} />
              <Line type="monotone" dataKey="netProfit" name="Laba Bersih" stroke="#1D4ED8" strokeWidth={2.5} dot={{ r: 3 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Transaction Count */}
      <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">Volume Transaksi</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="bucket" tickFormatter={(v) => (granularity === 'day' ? formatDateShort(v) : v)} tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} width={36} />
              <Tooltip formatter={(v: any) => [`${v} order`, 'Transaksi']} />
              <Bar dataKey="orders" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
