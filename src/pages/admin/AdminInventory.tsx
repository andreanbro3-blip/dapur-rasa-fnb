import React, { useEffect, useState, useCallback } from 'react';
import { ArrowDownCircle, ArrowUpCircle, SlidersHorizontal, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatDateTime, MOVEMENT_TYPE_LABELS } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { useRealtime } from '../../lib/realtime';
import { Badge, LoadingSpinner, Modal } from '../../components/ui';

export function AdminInventory() {
  const { showToast } = useToast();
  const [products, setProducts] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);

  const [modalProduct, setModalProduct] = useState<any | null>(null);
  const [movementType, setMovementType] = useState<'stock_in' | 'stock_out' | 'adjustment'>('stock_in');
  const [quantity, setQuantity] = useState(10);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (lowOnly) qs.set('lowOnly', 'true');
      const res = await apiFetch(`/api/admin/inventory?${qs.toString()}`);
      setProducts(res.products);
      setMovements(res.movements);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [search, lowOnly]);

  useEffect(() => {
    load(false);
  }, [load]);

  useRealtime(['stock:updated'], () => load(true));

  const openAdjust = (p: any, type: 'stock_in' | 'stock_out' | 'adjustment') => {
    setModalProduct(p);
    setMovementType(type);
    setQuantity(type === 'adjustment' ? p.stock_qty : 10);
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalProduct) return;
    setSaving(true);
    try {
      await apiFetch('/api/admin/inventory/movements', {
        method: 'POST',
        body: JSON.stringify({ productId: modalProduct.id, movementType, quantity: Number(quantity), notes }),
      });
      showToast('Perubahan stok berhasil disimpan & dicatat.');
      setModalProduct(null);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#171B22]">Manajemen Stok & Gudang</h1>
        <p className="text-xs sm:text-sm text-[#5A6472]">Catat stok masuk, stok keluar, dan penyesuaian. Stok tidak diizinkan menjadi negatif.</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari produk atau SKU..."
            className="w-full min-h-[44px] rounded-xl border border-[#E2E5EA] bg-white pl-10 pr-4 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => setLowOnly((v) => !v)}
          className={`min-h-[44px] rounded-xl border px-4 text-sm font-medium transition-colors ${
            lowOnly ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-[#E2E5EA] text-slate-700'
          }`}
        >
          {lowOnly ? 'Menampilkan Stok Menipis' : 'Filter Stok Menipis'}
        </button>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {products.map((p) => {
            const isLow = p.stock_qty <= p.low_stock_threshold;
            return (
              <div
                key={p.id}
                className={`rounded-2xl border bg-white p-4 space-y-3 ${
                  p.stock_qty === 0 ? 'border-red-300' : isLow ? 'border-amber-300' : 'border-[#E2E5EA]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#171B22] truncate">{p.name}</p>
                    <p className="text-[11px] text-[#5A6472]">{p.category_name} · {p.sku || '-'}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums shrink-0 ${
                      p.stock_qty === 0
                        ? 'bg-red-100 text-red-800'
                        : isLow
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-50 text-emerald-800'
                    }`}
                  >
                    {p.stock_qty} porsi
                  </span>
                </div>
                <p className="text-[11px] text-[#5A6472]">Batas minimum peringatan: {p.low_stock_threshold}</p>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => openAdjust(p, 'stock_in')}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-50 text-emerald-800 text-[11px] font-semibold hover:bg-emerald-100"
                  >
                    <ArrowDownCircle className="w-3.5 h-3.5" /> Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => openAdjust(p, 'stock_out')}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-red-50 text-red-800 text-[11px] font-semibold hover:bg-red-100"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5" /> Keluar
                  </button>
                  <button
                    type="button"
                    onClick={() => openAdjust(p, 'adjustment')}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-slate-100 text-slate-800 text-[11px] font-semibold hover:bg-slate-200"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" /> Opname
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Movement History */}
      <div className="rounded-2xl border border-[#E2E5EA] bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#171B22]">Riwayat Perubahan Stok Terbaru</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-[#5A6472] border-b border-[#E2E5EA]">
              <tr>
                <th className="px-3 py-2.5">Waktu</th>
                <th className="px-3 py-2.5">Produk</th>
                <th className="px-3 py-2.5">Jenis</th>
                <th className="px-3 py-2.5 text-right">Perubahan</th>
                <th className="px-3 py-2.5 text-right">Sebelum → Sesudah</th>
                <th className="px-3 py-2.5">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2.5 whitespace-nowrap text-slate-500">{formatDateTime(m.created_at)}</td>
                  <td className="px-3 py-2.5 font-medium text-[#171B22]">{m.product_name}</td>
                  <td className="px-3 py-2.5">
                    <Badge className={MOVEMENT_TYPE_LABELS[m.movement_type]?.className || ''}>
                      {MOVEMENT_TYPE_LABELS[m.movement_type]?.label || m.movement_type}
                    </Badge>
                  </td>
                  <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${m.quantity_change >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">
                    {m.stock_before} → {m.stock_after}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600">{m.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(modalProduct)}
        onClose={() => setModalProduct(null)}
        title={modalProduct ? `Update Stok: ${modalProduct.name}` : ''}
        subtitle={modalProduct ? `Stok saat ini: ${modalProduct.stock_qty} porsi` : ''}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Perubahan</label>
            <select
              value={movementType}
              onChange={(e) => setMovementType(e.target.value as any)}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            >
              <option value="stock_in">Stok Masuk (+)</option>
              <option value="stock_out">Stok Keluar (-)</option>
              <option value="adjustment">Penyesuaian / Opname (Set Nilai Akhir)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {movementType === 'adjustment' ? 'Stok Akhir Aktual' : 'Jumlah Porsi'}
            </label>
            <input
              type="number"
              min={0}
              required
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Restok pagi dari dapur pusat / bahan rusak"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-xl bg-[#B8421F] text-sm font-semibold text-white"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan Stok'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
