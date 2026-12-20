import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Pencil, Trash2, Search, Upload, FolderPlus } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { Badge, Modal, LoadingSpinner } from '../../components/ui';
import type { Category, Product } from '../../types';

interface VariantDraft {
  name: string;
  priceDelta: number;
  costDelta: number;
  isDefault: boolean;
}
interface AddonDraft {
  name: string;
  price: number;
  cost: number;
}

export function AdminProducts() {
  const { showToast } = useToast();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Form states
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState<number>(1);
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [price, setPrice] = useState(0);
  const [costPrice, setCostPrice] = useState(0);
  const [stockQty, setStockQty] = useState(20);
  const [lowStockThreshold, setLowStockThreshold] = useState(8);
  const [isAvailable, setIsAvailable] = useState(true);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [addons, setAddons] = useState<AddonDraft[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '50' });
      if (search.trim()) qs.set('search', search.trim());
      if (catFilter !== 'all') qs.set('categoryId', catFilter);
      const [pRes, cRes] = await Promise.all([
        apiFetch<{ products: Product[] }>(`/api/admin/products?${qs.toString()}`),
        apiFetch<{ categories: Category[] }>('/api/admin/categories'),
      ]);
      setProducts(pRes.products);
      setCategories(cRes.categories);
    } finally {
      setLoading(false);
    }
  }, [search, catFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSku('');
    setCategoryId(categories[0]?.id || 1);
    setDescription('');
    setImageUrl('');
    setPrice(25000);
    setCostPrice(10000);
    setStockQty(20);
    setLowStockThreshold(8);
    setIsAvailable(true);
    setIsBestSeller(false);
    setIsFeatured(false);
    setIsNew(true);
    setVariants([]);
    setAddons([]);
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku || '');
    setCategoryId(p.categoryId);
    setDescription(p.description || '');
    setImageUrl(p.imageUrl || '');
    setPrice(p.price);
    setCostPrice(p.costPrice || 0);
    setStockQty(p.stockQty);
    setLowStockThreshold(p.lowStockThreshold);
    setIsAvailable(p.isAvailable);
    setIsBestSeller(p.isBestSeller);
    setIsFeatured(p.isFeatured);
    setIsNew(p.isNew);
    setVariants(
      p.variants.map((v) => ({
        name: v.name,
        priceDelta: v.priceDelta,
        costDelta: v.costDelta || 0,
        isDefault: Boolean(v.isDefault),
      }))
    );
    setAddons(p.addons.map((a) => ({ name: a.name, price: a.price, cost: a.cost || 0 })));
    setModalOpen(true);
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: form });
      setImageUrl(res.url);
      showToast('Foto produk berhasil diunggah.');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        categoryId: Number(categoryId),
        sku,
        name,
        description,
        imageUrl: imageUrl || null,
        price: Number(price),
        costPrice: Number(costPrice),
        ...(editing ? {} : { stockQty: Number(stockQty) }),
        lowStockThreshold: Number(lowStockThreshold),
        isAvailable,
        isBestSeller,
        isFeatured,
        isNew,
        variants: variants.filter((v) => v.name.trim()),
        addons: addons.filter((a) => a.name.trim()),
      };
      if (editing) {
        await apiFetch(`/api/admin/products/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Produk berhasil diperbarui.');
      } else {
        await apiFetch('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Produk baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!window.confirm(`Hapus produk "${p.name}"? Riwayat transaksi lama tetap aman.`)) return;
    try {
      await apiFetch(`/api/admin/products/${p.id}`, { method: 'DELETE' });
      showToast('Produk dihapus.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName, description: newCatDesc, sortOrder: categories.length + 1, isActive: true }),
      });
      showToast('Kategori baru ditambahkan.');
      setNewCatName('');
      setNewCatDesc('');
      setCatModalOpen(false);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#171B22]">Manajemen Produk</h1>
          <p className="text-xs sm:text-sm text-[#5A6472]">Kelola katalog, harga jual, biaya modal (HPP), varian, dan add-on.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setCatModalOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E2E5EA] bg-white px-3.5 text-xs sm:text-sm font-medium text-[#171B22] hover:bg-slate-50"
          >
            <FolderPlus className="w-4 h-4" /> Kategori
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#B8421F] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#963417]"
          >
            <Plus className="w-4 h-4" /> Tambah Produk
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama produk atau SKU..."
            className="w-full min-h-[44px] rounded-xl border border-[#E2E5EA] bg-white pl-10 pr-4 text-sm"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-[#E2E5EA] bg-white px-3.5 text-sm"
        >
          <option value="all">Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.productCount || 0})
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : (
        <>
          {/* Mobile Card Layout */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {products.map((p) => (
              <div key={p.id} className="rounded-2xl border border-[#E2E5EA] bg-white p-3.5 flex gap-3">
                <div className="h-20 w-20 rounded-xl overflow-hidden bg-slate-100 shrink-0">
                  {p.imageUrl && <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#171B22] truncate">{p.name}</p>
                      <p className="text-[11px] text-[#5A6472]">{p.categoryName} · {p.sku || '-'}</p>
                    </div>
                    <Badge className={p.isAvailable ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-stone-100 text-stone-600 border-stone-200'}>
                      {p.isAvailable ? 'Aktif' : 'Nonaktif'}
                    </Badge>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[#171B22] tabular-nums">{formatRupiah(p.price)}</span>
                      <span className="text-[#5A6472] ml-2 tabular-nums">HPP {formatRupiah(p.costPrice)}</span>
                    </div>
                    <span className={`font-semibold tabular-nums ${p.stockQty <= p.lowStockThreshold ? 'text-amber-700' : 'text-slate-700'}`}>
                      Stok {p.stockQty}
                    </span>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="min-h-[36px] px-3 inline-flex items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table Layout */}
          <div className="hidden md:block rounded-2xl border border-[#E2E5EA] bg-white overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-semibold text-[#5A6472] border-b border-[#E2E5EA]">
                <tr>
                  <th className="px-4 py-3">Produk</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3 text-right">Harga Jual</th>
                  <th className="px-4 py-3 text-right">Biaya Modal (HPP)</th>
                  <th className="px-4 py-3 text-right">Stok</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-11 w-11 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          {p.imageUrl && <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />}
                        </div>
                        <div>
                          <p className="font-semibold text-[#171B22]">{p.name}</p>
                          <p className="text-[11px] text-[#5A6472]">{p.sku || '-'} · {p.variants.length} varian</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{p.categoryName}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatRupiah(p.price)}</td>
                    <td className="px-4 py-3 text-right text-slate-600 tabular-nums">{formatRupiah(p.costPrice)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className={p.stockQty <= p.lowStockThreshold ? 'font-bold text-amber-700' : 'text-slate-800'}>
                        {p.stockQty}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={p.isAvailable ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-stone-100 text-stone-600 border-stone-200'}>
                        {p.isAvailable ? 'Tersedia' : 'Nonaktif'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(p)}
                          aria-label={`Edit ${p.name}`}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          aria-label={`Hapus ${p.name}`}
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Product Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Produk: ${editing.name}` : 'Tambah Produk Baru'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Produk *</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SKU</label>
              <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="MKN-010" className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori *</label>
              <select value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm">
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Foto Produk</label>
              <div className="flex gap-2">
                <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="/images/... atau upload" className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs" />
                <label className="inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold hover:bg-slate-100">
                  <Upload className="w-3.5 h-3.5" />
                  {uploading ? '...' : 'Upload'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleUploadImage} className="sr-only" />
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Harga Jual (IDR) *</label>
              <input required type="number" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Biaya Modal / HPP (IDR) *</label>
              <input required type="number" min={0} value={costPrice} onChange={(e) => setCostPrice(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
            {!editing && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Stok Awal</label>
                <input type="number" min={0} value={stockQty} onChange={(e) => setStockQty(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Peringatan Stok Menipis</label>
              <input type="number" min={0} value={lowStockThreshold} onChange={(e) => setLowStockThreshold(Number(e.target.value))} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi</label>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>

          <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-700">
            <label className="flex items-center gap-2"><input type="checkbox" checked={isAvailable} onChange={(e) => setIsAvailable(e.target.checked)} className="accent-[#B8421F]" /> Tersedia</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={isBestSeller} onChange={(e) => setIsBestSeller(e.target.checked)} className="accent-[#B8421F]" /> Best Seller</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} className="accent-[#B8421F]" /> Rekomendasi</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={isNew} onChange={(e) => setIsNew(e.target.checked)} className="accent-[#B8421F]" /> Menu Baru</label>
          </div>

          {/* Variants */}
          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">Varian Produk</span>
              <button
                type="button"
                onClick={() => setVariants((prev) => [...prev, { name: '', priceDelta: 0, costDelta: 0, isDefault: prev.length === 0 }])}
                className="text-xs font-semibold text-[#B8421F]"
              >
                + Tambah Varian
              </button>
            </div>
            <div className="space-y-2">
              {variants.map((v, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input placeholder="Nama varian" value={v.name} onChange={(e) => setVariants((p) => p.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} className="col-span-5 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs" />
                  <input type="number" placeholder="+Harga" value={v.priceDelta} onChange={(e) => setVariants((p) => p.map((x, i) => i === idx ? { ...x, priceDelta: Number(e.target.value) } : x))} className="col-span-3 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs tabular-nums" />
                  <input type="number" placeholder="+HPP" value={v.costDelta} onChange={(e) => setVariants((p) => p.map((x, i) => i === idx ? { ...x, costDelta: Number(e.target.value) } : x))} className="col-span-3 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs tabular-nums" />
                  <button type="button" onClick={() => setVariants((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-red-600 text-xs font-bold">×</button>
                </div>
              ))}
            </div>
          </div>

          {/* Add-ons */}
          <div className="border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800">Add-on / Topping</span>
              <button
                type="button"
                onClick={() => setAddons((prev) => [...prev, { name: '', price: 5000, cost: 2000 }])}
                className="text-xs font-semibold text-[#B8421F]"
              >
                + Tambah Add-on
              </button>
            </div>
            <div className="space-y-2">
              {addons.map((a, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input placeholder="Nama topping" value={a.name} onChange={(e) => setAddons((p) => p.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} className="col-span-5 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs" />
                  <input type="number" placeholder="Harga" value={a.price} onChange={(e) => setAddons((p) => p.map((x, i) => i === idx ? { ...x, price: Number(e.target.value) } : x))} className="col-span-3 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs tabular-nums" />
                  <input type="number" placeholder="HPP" value={a.cost} onChange={(e) => setAddons((p) => p.map((x, i) => i === idx ? { ...x, cost: Number(e.target.value) } : x))} className="col-span-3 min-h-[38px] rounded-lg border border-slate-300 px-2.5 text-xs tabular-nums" />
                  <button type="button" onClick={() => setAddons((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-red-600 text-xs font-bold">×</button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="min-h-[42px] rounded-xl border border-slate-300 px-4 text-sm font-medium">
              Batal
            </button>
            <button type="submit" disabled={saving} className="min-h-[42px] rounded-xl bg-[#B8421F] hover:bg-[#963417] px-5 text-sm font-semibold text-white">
              {saving ? 'Menyimpan...' : 'Simpan Produk'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Category Modal */}
      <Modal open={catModalOpen} onClose={() => setCatModalOpen(false)} title="Tambah Kategori Baru">
        <form onSubmit={handleCreateCategory} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kategori *</label>
            <input required value={newCatName} onChange={(e) => setNewCatName(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi</label>
            <input value={newCatDesc} onChange={(e) => setNewCatDesc(e.target.value)} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <button type="submit" className="w-full min-h-[44px] rounded-xl bg-[#B8421F] text-sm font-semibold text-white">
            Simpan Kategori
          </button>
        </form>
      </Modal>
    </div>
  );
}
