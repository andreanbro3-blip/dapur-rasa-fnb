import React, { useEffect, useState, useCallback } from 'react';
import { Receipt, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatDateTime, ORDER_STATUS_META, PAYMENT_STATUS_META } from '../../lib/format';
import { useRealtime } from '../../lib/realtime';
import { Badge, DateRangeFilter, EmptyState, LoadingSpinner } from '../../components/ui';

export function AdminTransactions() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState('all');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [search, setSearch] = useState('');

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({ range, method, paymentStatus });
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch(`/api/admin/transactions?${qs.toString()}`);
      setRows(res.transactions);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [range, from, to, method, paymentStatus, search]);

  useEffect(() => {
    load(false);
  }, [load]);

  useRealtime(['order:created', 'order:updated', 'payment:updated'], () => load(true));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#171B22]">Riwayat Transaksi</h1>
        <p className="text-xs sm:text-sm text-[#5A6472]">Semua transaksi pembayaran COD & QRIS dari website pelanggan.</p>
      </div>

      <DateRangeFilter
        value={range}
        from={from}
        to={to}
        accent="admin"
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
            placeholder="Cari no. pesanan, nama, atau referensi..."
            className="w-full min-h-[42px] rounded-xl border border-[#E2E5EA] bg-white pl-10 pr-3 text-sm"
          />
        </div>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className="min-h-[42px] rounded-xl border border-[#E2E5EA] bg-white px-3 text-sm">
          <option value="all">Semua Metode</option>
          <option value="qris">QRIS</option>
          <option value="cod">COD</option>
        </select>
        <select value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} className="min-h-[42px] rounded-xl border border-[#E2E5EA] bg-white px-3 text-sm">
          <option value="all">Semua Status Bayar</option>
          <option value="unpaid">Belum Dibayar</option>
          <option value="awaiting_verification">Menunggu Verifikasi</option>
          <option value="paid">Lunas</option>
          <option value="rejected">Ditolak</option>
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : rows.length === 0 ? (
        <EmptyState icon={Receipt} title="Belum ada transaksi" description="Tidak ada transaksi pada periode atau filter yang dipilih." />
      ) : (
        <div className="rounded-2xl border border-[#E2E5EA] bg-white overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[680px]">
            <thead className="bg-slate-50 text-xs font-semibold text-[#5A6472] border-b border-[#E2E5EA]">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">No. Pesanan</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Metode</th>
                <th className="px-4 py-3">Status Bayar</th>
                <th className="px-4 py-3">Status Order</th>
                <th className="px-4 py-3 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDateTime(t.created_at)}</td>
                  <td className="px-4 py-3 font-semibold tabular-nums">{t.order_number}</td>
                  <td className="px-4 py-3">{t.customer_name}</td>
                  <td className="px-4 py-3 uppercase text-xs font-semibold">{t.payment_method || '-'}</td>
                  <td className="px-4 py-3">
                    {t.payment_status && (
                      <Badge className={PAYMENT_STATUS_META[t.payment_status as keyof typeof PAYMENT_STATUS_META]?.className || ''}>
                        {PAYMENT_STATUS_META[t.payment_status as keyof typeof PAYMENT_STATUS_META]?.label || t.payment_status}
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge className={ORDER_STATUS_META[t.order_status as keyof typeof ORDER_STATUS_META]?.className || ''}>
                      {ORDER_STATUS_META[t.order_status as keyof typeof ORDER_STATUS_META]?.label || t.order_status}
                    </Badge>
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
