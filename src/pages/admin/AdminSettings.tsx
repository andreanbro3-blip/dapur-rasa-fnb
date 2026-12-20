import React, { useEffect, useState } from 'react';
import { Upload, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { useStore } from '../../contexts/StoreContext';
import { LoadingSpinner } from '../../components/ui';
import type { StoreSettings } from '../../types';

export function AdminSettings() {
  const { showToast } = useToast();
  const { refreshSettings } = useStore();
  const [form, setForm] = useState<StoreSettings | null>(null);
  const [promotions, setPromotions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [promoCode, setPromoCode] = useState('');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState(10);
  const [promoMin, setPromoMin] = useState(50000);

  const load = async () => {
    setLoading(true);
    try {
      const [sRes, pRes] = await Promise.all([
        apiFetch<{ settings: StoreSettings }>('/api/admin/settings'),
        apiFetch<{ promotions: any[] }>('/api/admin/promotions'),
      ]);
      setForm(sRes.settings);
      setPromotions(pRes.promotions);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const uploadAsset = async (field: 'logoUrl' | 'qrisImageUrl', file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setForm((prev) => (prev ? { ...prev, [field]: res.url } : prev));
      showToast('Gambar berhasil diunggah. Klik Simpan Pengaturan.');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(form) });
      await refreshSettings();
      showToast('Pengaturan gerai berhasil disimpan.');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const addPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/promotions', {
        method: 'POST',
        body: JSON.stringify({
          code: promoCode,
          title: promoTitle,
          discountType: promoType,
          discountValue: Number(promoValue),
          minOrderAmount: Number(promoMin),
          isActive: true,
        }),
      });
      setPromoCode('');
      setPromoTitle('');
      showToast('Kode promo ditambahkan.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const togglePromo = async (id: number) => {
    await apiFetch(`/api/admin/promotions/${id}/toggle`, { method: 'PATCH' });
    load();
  };

  const deletePromo = async (id: number) => {
    await apiFetch(`/api/admin/promotions/${id}`, { method: 'DELETE' });
    load();
  };

  if (loading || !form) return <LoadingSpinner />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#171B22]">Pengaturan Toko & Promosi</h1>
        <p className="text-xs sm:text-sm text-[#5A6472]">Perubahan langsung tampil di Website Pelanggan secara real-time.</p>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-[#E2E5EA] bg-white p-5 space-y-5">
        {/* Logo Bisnis Preview + Upload + Paste (Ctrl+V) */}
        <div
          tabIndex={0}
          onPaste={(e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of Array.from(items)) {
              if (item.type.startsWith('image/')) {
                const file = item.getAsFile();
                if (file) {
                  e.preventDefault();
                  uploadAsset('logoUrl', file);
                }
                break;
              }
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file && file.type.startsWith('image/')) uploadAsset('logoUrl', file);
          }}
          className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#B8421F] bg-slate-50 p-4 transition-colors outline-none"
        >
          <div className="h-16 w-16 rounded-2xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
            {form.logoUrl ? (
              <img src={form.logoUrl} alt="Logo bisnis" className="h-full w-full object-cover" />
            ) : (
              <span className="text-[11px] font-medium text-slate-400 text-center px-1">Belum ada</span>
            )}
          </div>
          <div className="flex-1 min-w-[200px] space-y-1">
            <p className="text-xs font-semibold text-slate-800">Logo Bisnis (Tampil di Customer, Admin, Owner & Tab Browser)</p>
            <p className="text-[11px] text-slate-500">Klik <strong>Upload Logo</strong>, seret file gambar ke kotak ini, atau klik kotak ini lalu tekan <strong>Ctrl + V</strong> untuk tempel logo.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#B8421F] hover:bg-[#963417] px-3.5 text-xs font-semibold text-white">
                <Upload className="w-3.5 h-3.5" />
                {form.logoUrl ? 'Ganti Logo' : 'Upload Logo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadAsset('logoUrl', e.target.files[0])} />
              </label>
              {form.logoUrl && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, logoUrl: null })}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus Logo
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Bisnis</label>
            <input value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Telepon / WhatsApp</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline Beranda</label>
            <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Gerai</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Operasional</label>
            <input value={form.openHours} onChange={(e) => setForm({ ...form, openHours: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Biaya Pengiriman (IDR)</label>
            <input type="number" min={0} value={form.deliveryFee} onChange={(e) => setForm({ ...form, deliveryFee: Number(e.target.value) })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Minimal Gratis Ongkir (IDR)</label>
            <input type="number" min={0} value={form.freeDeliveryMin} onChange={(e) => setForm({ ...form, freeDeliveryMin: Number(e.target.value) })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Merchant QRIS</label>
            <input value={form.qrisMerchantName} onChange={(e) => setForm({ ...form, qrisMerchantName: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Unggah Gambar QRIS Resmi</label>
            <label className="inline-flex w-full min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold hover:bg-slate-100">
              <Upload className="w-4 h-4" /> {form.qrisImageUrl ? 'Ganti Gambar QRIS' : 'Upload QRIS'}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && uploadAsset('qrisImageUrl', e.target.files[0])} />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-5 pt-2 border-t border-slate-200 text-xs font-medium text-slate-700">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.isOpen} onChange={(e) => setForm({ ...form, isOpen: e.target.checked })} className="accent-[#B8421F]" /> Toko Buka</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.deliveryEnabled} onChange={(e) => setForm({ ...form, deliveryEnabled: e.target.checked })} className="accent-[#B8421F]" /> Aktifkan Delivery</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.pickupEnabled} onChange={(e) => setForm({ ...form, pickupEnabled: e.target.checked })} className="accent-[#B8421F]" /> Aktifkan Pickup</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.codEnabled} onChange={(e) => setForm({ ...form, codEnabled: e.target.checked })} className="accent-[#B8421F]" /> Terima COD</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.qrisEnabled} onChange={(e) => setForm({ ...form, qrisEnabled: e.target.checked })} className="accent-[#B8421F]" /> Terima QRIS</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.promoBannerActive} onChange={(e) => setForm({ ...form, promoBannerActive: e.target.checked })} className="accent-[#B8421F]" /> Tampilkan Banner Promo</label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Banner Promo</label>
            <input value={form.promoBannerTitle} onChange={(e) => setForm({ ...form, promoBannerTitle: e.target.value })} className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subjudul Banner Promo</label>
            <input value={form.promoBannerSubtitle} onChange={(e) => setForm({ ...form, promoBannerSubtitle: e.target.value })} className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="min-h-[44px] rounded-xl bg-[#B8421F] hover:bg-[#963417] px-6 text-sm font-semibold text-white">
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Promotions CRUD */}
      <section className="rounded-2xl border border-[#E2E5EA] bg-white p-5 space-y-4">
        <h2 className="text-base font-bold text-[#171B22]">Kode Promo</h2>
        <form onSubmit={addPromo} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          <input required value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} placeholder="KODE" className="min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs uppercase" />
          <input required value={promoTitle} onChange={(e) => setPromoTitle(e.target.value)} placeholder="Judul promo" className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-300 px-3 text-xs" />
          <div className="flex gap-1.5">
            <select value={promoType} onChange={(e) => setPromoType(e.target.value as any)} className="min-h-[40px] rounded-xl border border-slate-300 px-2 text-xs">
              <option value="percent">%</option>
              <option value="fixed">Rp</option>
            </select>
            <input type="number" min={1} value={promoValue} onChange={(e) => setPromoValue(Number(e.target.value))} className="w-full min-h-[40px] rounded-xl border border-slate-300 px-2 text-xs tabular-nums" />
          </div>
          <button type="submit" className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 text-xs font-semibold text-white">
            <Plus className="w-3.5 h-3.5" /> Tambah
          </button>
        </form>
        <div className="divide-y divide-slate-100">
          {promotions.map((pr) => (
            <div key={pr.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-[#B8421F] mr-2">{pr.code}</span>
                <span className="font-medium text-slate-800">{pr.title}</span>
                <span className="text-slate-500 ml-2">
                  ({pr.discount_type === 'percent' ? `${pr.discount_value}%` : formatRupiah(pr.discount_value)}, min {formatRupiah(pr.min_order_amount)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => togglePromo(pr.id)}
                  className={`rounded-lg px-2.5 py-1 font-semibold ${pr.is_active ? 'bg-emerald-50 text-emerald-800' : 'bg-stone-100 text-stone-600'}`}
                >
                  {pr.is_active ? 'Aktif' : 'Nonaktif'}
                </button>
                <button type="button" onClick={() => deletePromo(pr.id)} className="p-1 text-red-600 hover:bg-red-50 rounded">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
