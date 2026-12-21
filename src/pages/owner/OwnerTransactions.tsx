import React, { useEffect, useState, useCallback } from 'react';
import { Receipt, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatDateTime, ORDER_STATUS_META, PAYMENT_STATUS_META } from '../../lib/format';
import { useRealtime } from '../../lib/realtime';
import { Badge, DateRangeFilter, EmptyState, LoadingSpinner } from '../../components/ui';

export function OwnerTransactions() {
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState('all');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({ range, method });
      if (range === 'custom' && from) qs.set('from', from);
      if (range === 'custom' && to) qs.set('to', to);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch(`/api/owner/transactions?${qs.toString()}`);
      setRows(res.transactions);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [range, from, to, method, search]);

  useEffect(() => {
    load(false);
  }, [load]);

  useRealtime(['order:created', 'order:updated', 'payment:updated'], () => load(true));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Monitoring Transaksi</h1>
        <p className="text-xs sm:text-sm text-slate-500">Daftar lengkap seluruh transaksi, produk yang dibeli, dan status pembayaran.</p>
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

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari no. pesanan atau nama pelanggan..."
            className="w-full min-h-[42px] rounded-xl border border-[#DFE4EC] bg-white pl-10 pr-3 text-sm"
          />
        </div>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="min-h-[42px] rounded-xl border border-[#DFE4EC] bg-white px-3 text-sm">
          <option value="all">Semua Metode</option>
          <option value="qris">QRIS</option>
          <option value="cod">COD</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : rows.length === 0 ? (
        <EmptyState icon={Receipt} title="Tidak ada transaksi" description="Belum ada transaksi tercatat pada periode ini." />
      ) : (
        <div className="rounded-2xl border border-[#DFE4EC] bg-white overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[780px]">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-[#DFE4EC]">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">No. Pesanan</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Produk</th>
                <th className="px-4 py-3 text-center">Qty</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(t.created_at)}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{t.order_number}</td>
                  <td className="px-4 py-3">{t.customer_name}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 max-w-[220px] truncate" title={t.items_summary}>
                    {t.items_summary || '-'}
                  </td>
                  <td className="px-4 py-3 text-center tabular-nums">{t.total_qty}</td>
                  <td className="px-4 py-3 uppercase text-xs font-semibold">{t.payment_method}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1 items-start">
                      <Badge className={ORDER_STATUS_META[t.order_status as keyof typeof ORDER_STATUS_META]?.className || ''}>
                        {ORDER_STATUS_META[t.order_status as keyof typeof ORDER_STATUS_META]?.label || t.order_status}
                      </Badge>
                      {t.payment_status && (
                        <span className={`text-[10px] font-semibold ${t.payment_status === 'paid' ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {PAYMENT_STATUS_META[t.payment_status as keyof typeof PAYMENT_STATUS_META]?.label}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums">{formatRupiah(t.total_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
