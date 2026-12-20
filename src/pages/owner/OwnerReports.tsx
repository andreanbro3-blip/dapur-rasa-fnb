import React, { useEffect, useState, useCallback } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah, EXPENSE_CATEGORY_LABELS } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { DateRangeFilter, LoadingSpinner } from '../../components/ui';

const REPORT_TYPES = [
  { id: 'daily', label: 'Harian' },
  { id: 'weekly', label: 'Mingguan' },
  { id: 'monthly', label: 'Bulanan' },
  { id: 'yearly', label: 'Tahunan' },
  { id: 'products', label: 'Produk' },
  { id: 'stock', label: 'Stok' },
  { id: 'finance', label: 'Keuangan' },
];

export function OwnerReports() {
  const { showToast } = useToast();
  const [type, setType] = useState('daily');
  const [range, setRange] = useState('30d');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type, range });
      if (range === 'custom' && from) qs.set('from', from);
      if (range === 'custom' && to) qs.set('to', to);
      setReport(await apiFetch(`/api/owner/reports?${qs.toString()}`));
    } finally {
      setLoading(false);
    }
  }, [type, range, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExcel = async () => {
    if (!report) return;
    setExporting(true);
    try {
      const { exportReportToExcel } = await import('../../lib/export');
      await exportReportToExcel(report);
      showToast('File Excel (.xlsx) berhasil diunduh.');
    } catch (err: any) {
      showToast(err.message || 'Gagal export Excel.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handlePDF = async () => {
    if (!report) return;
    setExporting(true);
    try {
      const { exportReportToPDF } = await import('../../lib/export');
      exportReportToPDF(report);
      showToast('File PDF berhasil diunduh.');
    } catch (err: any) {
      showToast(err.message || 'Gagal export PDF.', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Laporan Bisnis & Ekspor</h1>
          <p className="text-xs sm:text-sm text-slate-500">Hasil unduhan Excel (.xlsx) dan PDF mengikuti filter tanggal yang dipilih.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={exporting || !report}
            onClick={handleExcel}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 text-xs sm:text-sm font-semibold text-white"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            type="button"
            disabled={!report}
            onClick={handlePDF}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#101824] hover:bg-[#1C2738] px-4 text-xs sm:text-sm font-semibold text-white"
          >
            <FileText className="w-4 h-4" /> Export PDF
          </button>
        </div>
      </div>

      {/* Report Type Pills */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.id}
            type="button"
            onClick={() => setType(rt.id)}
            className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-semibold whitespace-nowrap ${
              type === rt.id
                ? 'bg-[#101824] border-[#101824] text-white'
                : 'bg-white border-[#DFE4EC] text-slate-700 hover:bg-slate-50'
            }`}
          >
            Laporan {rt.label}
          </button>
        ))}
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

      {loading ? (
        <LoadingSpinner />
      ) : report ? (
        <div className="rounded-2xl border border-[#DFE4EC] bg-white overflow-x-auto">
          {type === 'stock' ? (
            <table className="w-full text-sm text-left min-w-[620px]">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-[#DFE4EC]">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3 text-right">Stok</th>
                  <th className="px-4 py-3 text-right">Nilai Modal</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(report.rows || []).map((r: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{r.sku || '-'}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.category_name}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.stock_qty}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatRupiah(r.stock_value)}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold">{r.stock_status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : type === 'products' ? (
            <table className="w-full text-sm text-left min-w-[640px]">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-[#DFE4EC]">
                <tr>
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Pendapatan</th>
                  <th className="px-4 py-3 text-right">HPP</th>
                  <th className="px-4 py-3 text-right">Laba Kotor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(report.rows || []).map((r: any) => (
                  <tr key={r.productId}>
                    <td className="px-4 py-2.5 font-semibold">{r.productName}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.categoryName}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.qtySold}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatRupiah(r.revenue)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatRupiah(r.cogs)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-700">{formatRupiah(r.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : type === 'finance' ? (
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500 block">Pendapatan</span><strong className="tabular-nums">{formatRupiah(report.summary.revenue)}</strong></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500 block">HPP</span><strong className="tabular-nums">{formatRupiah(report.summary.cogs)}</strong></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500 block">Laba Kotor</span><strong className="tabular-nums text-emerald-700">{formatRupiah(report.summary.grossProfit)}</strong></div>
                <div className="rounded-xl bg-slate-50 p-3"><span className="text-xs text-slate-500 block">Pengeluaran</span><strong className="tabular-nums text-amber-700">{formatRupiah(report.summary.expenses)}</strong></div>
                <div className="rounded-xl bg-[#E6F4F2] p-3"><span className="text-xs text-[#0F766E] block font-semibold">Laba Bersih</span><strong className="tabular-nums text-[#0F766E]">{formatRupiah(report.summary.netProfit)}</strong></div>
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 border-b">
                  <tr>
                    <th className="px-3 py-2">Tanggal</th>
                    <th className="px-3 py-2">Nama Pengeluaran</th>
                    <th className="px-3 py-2">Kategori</th>
                    <th className="px-3 py-2 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(report.expenses || []).map((e: any) => (
                    <tr key={e.id}>
                      <td className="px-3 py-2">{e.expense_date}</td>
                      <td className="px-3 py-2 font-medium">{e.title}</td>
                      <td className="px-3 py-2">{EXPENSE_CATEGORY_LABELS[e.category] || e.category}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold">{formatRupiah(e.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-[#DFE4EC]">
                <tr>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3 text-right">Order</th>
                  <th className="px-4 py-3 text-right">Omzet</th>
                  <th className="px-4 py-3 text-right">HPP</th>
                  <th className="px-4 py-3 text-right">Laba Kotor</th>
                  <th className="px-4 py-3 text-right">Pengeluaran</th>
                  <th className="px-4 py-3 text-right">Laba Bersih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(report.rows || []).map((r: any) => (
                  <tr key={r.bucket}>
                    <td className="px-4 py-2.5 font-medium tabular-nums">{r.bucket}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.orders}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatRupiah(r.revenue)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatRupiah(r.cogs)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">{formatRupiah(r.grossProfit)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-amber-700">{formatRupiah(r.expenses)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums font-bold">{formatRupiah(r.netProfit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
    </div>
  );
}
