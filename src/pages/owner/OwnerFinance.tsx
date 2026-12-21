import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Trash2, Upload, Info } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatDateTime, EXPENSE_CATEGORY_LABELS } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { useRealtime } from '../../lib/realtime';
import { DateRangeFilter, LoadingSpinner, Modal } from '../../components/ui';

export function OwnerFinance() {
  const { showToast } = useToast();
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('ingredients');
  const [amount, setAmount] = useState<number>(100000);
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom' && from) qs.set('from', from);
      if (range === 'custom' && to) qs.set('to', to);
      setData(await apiFetch(`/api/owner/finance?${qs.toString()}`));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [range, from, to]);

  useEffect(() => {
    load(false);
  }, [load]);

  useRealtime(['order:created', 'order:updated', 'payment:updated', 'finance:updated'], () => load(true));

  const handleUpload = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{ url: string }>('/api/owner/upload-receipt', { method: 'POST', body: fd });
      setReceiptUrl(res.url);
      showToast('Lampiran bukti berhasil diunggah.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/owner/expenses', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          amount: Number(amount),
          expenseDate,
          description,
          receiptUrl: receiptUrl || null,
        }),
      });
      showToast('Pengeluaran operasional tercatat.');
      setTitle('');
      setAmount(100000);
      setDescription('');
      setReceiptUrl('');
      setModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Hapus catatan pengeluaran ini?')) return;
    await apiFetch(`/api/owner/expenses/${id}`, { method: 'DELETE' });
    showToast('Pengeluaran dihapus.');
    load();
  };

  if (loading && !data) return <LoadingSpinner />;
  if (!data) return null;

  const { summary, expenses, recentIncome } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Keuangan & Laba Rugi</h1>
          <p className="text-xs sm:text-sm text-slate-500">Pemisahan tegas antara omzet, HPP, laba kotor, biaya operasional, dan laba bersih.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D57] px-4 text-sm font-semibold text-white shrink-0"
        >
          <Plus className="w-4 h-4" /> Catat Pengeluaran
        </button>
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

      {/* Transparent Formula Callout */}
      <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-950">
        <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#0F766E]" />
        <p>
          <strong>Formula Akuntansi:</strong> Laba Kotor = Penjualan Produk Bersih (Subtotal − Diskon) − HPP.
          Laba Bersih = Laba Kotor − Pengeluaran Operasional. Hanya pesanan terbayar/selesai yang diakui sebagai pendapatan.
        </p>
      </div>

      {/* P&L Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <span className="text-xs text-slate-500">Total Pendapatan</span>
          <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">{formatRupiah(summary.revenue)}</p>
          <p className="text-[10px] text-slate-400">Termasuk ongkir {formatRupiah(summary.deliveryRevenue)}</p>
        </div>
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <span className="text-xs text-slate-500">HPP (COGS)</span>
          <p className="mt-1 text-lg font-bold text-slate-700 tabular-nums">-{formatRupiah(summary.cogs)}</p>
          <p className="text-[10px] text-slate-400">Snapshot modal saat transaksi</p>
        </div>
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <span className="text-xs text-slate-500">Gross Profit</span>
          <p className="mt-1 text-lg font-bold text-emerald-700 tabular-nums">{formatRupiah(summary.grossProfit)}</p>
          <p className="text-[10px] text-slate-400">Margin {summary.grossMarginPct}%</p>
        </div>
        <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4">
          <span className="text-xs text-slate-500">Pengeluaran</span>
          <p className="mt-1 text-lg font-bold text-amber-700 tabular-nums">-{formatRupiah(summary.expenses)}</p>
          <p className="text-[10px] text-slate-400">{expenses.length} catatan biaya</p>
        </div>
        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-[#0F766E]/30 bg-[#E6F4F2] p-4">
          <span className="text-xs font-semibold text-[#0F766E]">Net Profit</span>
          <p className={`mt-1 text-lg font-bold tabular-nums ${summary.netProfit >= 0 ? 'text-[#0F766E]' : 'text-red-700'}`}>
            {formatRupiah(summary.netProfit)}
          </p>
          <p className="text-[10px] text-teal-900">Net Margin {summary.netMarginPct}%</p>
        </div>
      </div>

      {/* Expenses List */}
      <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Riwayat Pengeluaran Operasional</h2>
        {expenses.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">Belum ada pengeluaran tercatat pada periode ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[600px]">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-[#DFE4EC]">
                <tr>
                  <th className="px-3 py-2.5">Tanggal</th>
                  <th className="px-3 py-2.5">Pengeluaran</th>
                  <th className="px-3 py-2.5">Kategori</th>
                  <th className="px-3 py-2.5 text-right">Nominal</th>
                  <th className="px-3 py-2.5 text-right">Bukti</th>
                  <th className="px-3 py-2.5 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((e: any) => (
                  <tr key={e.id}>
                    <td className="px-3 py-2.5 text-xs text-slate-500 whitespace-nowrap">{e.expense_date}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900">{e.title}</p>
                      {e.description && <p className="text-[11px] text-slate-500">{e.description}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-600">{EXPENSE_CATEGORY_LABELS[e.category] || e.category}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-amber-800 tabular-nums">{formatRupiah(e.amount)}</td>
                    <td className="px-3 py-2.5 text-right text-xs">
                      {e.receipt_url ? (
                        <a href={e.receipt_url} target="_blank" rel="noreferrer" className="text-[#0F766E] font-semibold underline">
                          Lihat
                        </a>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" onClick={() => handleDelete(e.id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Income List */}
      <div className="rounded-2xl border border-[#DFE4EC] bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Riwayat Pemasukan (Pesanan Terealisasi)</h2>
        {recentIncome.length === 0 ? (
          <p className="text-xs text-slate-500 py-8 text-center">Belum ada pemasukan terealisasi pada periode ini.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left min-w-[560px]">
              <thead className="bg-slate-50 text-slate-600 border-b border-[#DFE4EC]">
                <tr>
                  <th className="px-3 py-2.5">Waktu</th>
                  <th className="px-3 py-2.5">No. Pesanan</th>
                  <th className="px-3 py-2.5">Pelanggan</th>
                  <th className="px-3 py-2.5 text-right">Penjualan Bersih</th>
                  <th className="px-3 py-2.5 text-right">HPP</th>
                  <th className="px-3 py-2.5 text-right">Laba Kotor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentIncome.map((r: any) => {
                  const netSales = r.subtotal_amount - r.discount_amount;
                  const gp = netSales - r.total_cost_amount;
                  return (
                    <tr key={r.id}>
                      <td className="px-3 py-2.5 text-slate-500 whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                      <td className="px-3 py-2.5 font-semibold tabular-nums">{r.order_number}</td>
                      <td className="px-3 py-2.5">{r.customer_name}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatRupiah(netSales)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-500">{formatRupiah(r.total_cost_amount)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-emerald-700">{formatRupiah(gp)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Catat Pengeluaran Operasional">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pengeluaran *</label>
            <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Belanja bahan baku dapur" className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm">
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal</label>
              <input required type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nominal (IDR) *</label>
            <input required type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="inline-flex w-full min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold hover:bg-slate-100">
              <Upload className="w-4 h-4" />
              {receiptUrl ? 'Lampiran Terunggah (Ganti)' : 'Unggah Nota / Bukti (Opsional)'}
              <input type="file" accept="image/*,application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} />
            </label>
          </div>
          <button type="submit" disabled={saving} className="w-full min-h-[44px] rounded-xl bg-[#0F766E] hover:bg-[#0B5D57] text-sm font-semibold text-white">
            {saving ? 'Menyimpan...' : 'Simpan Pengeluaran'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
