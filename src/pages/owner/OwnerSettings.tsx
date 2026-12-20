import React, { useEffect, useState } from 'react';
import { Shield, Activity, Upload, Trash2 } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { useStore } from '../../contexts/StoreContext';
import { Badge, LoadingSpinner } from '../../components/ui';

export function OwnerSettings() {
  const { showToast } = useToast();
  const { refreshSettings } = useStore();
  const [settings, setSettings] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/owner/settings');
      setSettings(res.settings);
      setLogs(res.logs);
      setStaff(res.staff);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const uploadLogo = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{ url: string }>('/api/owner/upload', { method: 'POST', body: fd });
      setSettings((prev: any) => (prev ? { ...prev, logoUrl: res.url } : prev));
      showToast('Logo berhasil diunggah. Klik Simpan Pengaturan untuk menerapkan.');
    } catch (err: any) {
      showToast(err.message || 'Gagal mengunggah logo.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/owner/settings', {
        method: 'PUT',
        body: JSON.stringify({
          storeName: settings.storeName,
          tagline: settings.tagline,
          logoUrl: settings.logoUrl ?? null,
          phone: settings.phone,
          address: settings.address,
          openHours: settings.openHours,
          monthlyRevenueTarget: Number(settings.monthlyRevenueTarget),
        }),
      });
      await refreshSettings();
      showToast('Pengaturan bisnis & logo berhasil disimpan.');
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) return <LoadingSpinner />;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Pengaturan Owner & Audit Keamanan</h1>
        <p className="text-xs sm:text-sm text-slate-500">Kelola logo bisnis, target omzet bulanan, akun pengelola (1 Owner & 1 Admin), dan log aktivitas.</p>
      </div>

      <form onSubmit={handleSave} className="rounded-2xl border border-[#DFE4EC] bg-white p-5 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900">Logo & Profil Bisnis</h2>

        {/* Logo Upload Preview + Drag & Drop + Paste (Ctrl+V) */}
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
                  uploadLogo(file);
                }
                break;
              }
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file && file.type.startsWith('image/')) uploadLogo(file);
          }}
          className="flex flex-wrap items-center gap-4 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#0F766E] bg-slate-50 p-4 transition-colors outline-none"
        >
          <div className="h-16 w-16 rounded-2xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
            {settings.logoUrl ? (
              <img src={settings.logoUrl} alt="Logo bisnis" className="h-full w-full object-cover" />
            ) : (
              <span className="text-[11px] font-medium text-slate-400 text-center px-1">Belum ada</span>
            )}
          </div>
          <div className="flex-1 min-w-[200px] space-y-1">
            <p className="text-xs font-semibold text-slate-800">Logo Bisnis (Customer, Admin, Owner & Tab Browser)</p>
            <p className="text-[11px] text-slate-500">Klik <strong>Unggah Logo</strong>, seret file gambar ke kotak ini, atau klik kotak ini lalu tekan <strong>Ctrl + V</strong> untuk tempel logo.</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0F766E] hover:bg-[#0B5D57] px-3.5 text-xs font-semibold text-white">
                <Upload className="w-3.5 h-3.5" />
                {settings.logoUrl ? 'Ganti Logo' : 'Unggah Logo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])}
                />
              </label>
              {settings.logoUrl && (
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, logoUrl: null })}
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
            <input value={settings.storeName} onChange={(e) => setSettings({ ...settings, storeName: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Target Omzet Bulanan (IDR)</label>
            <input type="number" min={0} value={settings.monthlyRevenueTarget} onChange={(e) => setSettings({ ...settings, monthlyRevenueTarget: Number(e.target.value) })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon / Kontak</label>
            <input value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Operasional</label>
            <input value={settings.openHours} onChange={(e) => setSettings({ ...settings, openHours: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tagline / Subjudul Beranda</label>
            <input value={settings.tagline || ''} onChange={(e) => setSettings({ ...settings, tagline: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Bisnis</label>
            <input value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm" />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="min-h-[42px] rounded-xl bg-[#0F766E] hover:bg-[#0B5D57] px-5 text-sm font-semibold text-white">
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Staff Accounts (strictly 1 Owner + 1 Admin) */}
      <section className="rounded-2xl border border-[#DFE4EC] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0F766E]" /> Akun Bersandi Aktif
          </h2>
          <span className="text-[11px] font-medium text-slate-500">Hanya 1 Owner & 1 Admin (Customer tanpa sandi)</span>
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          {staff.map((st) => (
            <div key={st.id} className="py-2.5 flex items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-slate-900">{st.full_name}</p>
                <p className="text-xs text-slate-500">{st.email}</p>
              </div>
              <Badge className={st.role === 'owner' ? 'bg-teal-50 text-teal-800 border-teal-200' : 'bg-amber-50 text-amber-800 border-amber-200'}>
                {st.role}
              </Badge>
            </div>
          ))}
        </div>
      </section>

      {/* Activity Logs */}
      <section className="rounded-2xl border border-[#DFE4EC] bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#1D4ED8]" /> Log Aktivitas Sistem
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left min-w-[540px]">
            <thead className="bg-slate-50 text-slate-600 border-b">
              <tr>
                <th className="px-3 py-2">Waktu</th>
                <th className="px-3 py-2">Aktor</th>
                <th className="px-3 py-2">Aksi</th>
                <th className="px-3 py-2">Entitas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 whitespace-nowrap text-slate-500">{formatDateTime(l.created_at)}</td>
                  <td className="px-3 py-2 font-medium">{l.actor_name || 'Sistem'} ({l.actor_role || '-'})</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-700">{l.action}</td>
                  <td className="px-3 py-2 text-slate-600">{l.entity_type} #{l.entity_id || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
