import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../contexts/StoreContext';
import { useToast } from '../../contexts/ToastContext';

export function AdminLoginPage() {
  const { login } = useAuth();
  const { settings } = useStore();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password, 'admin');
      showToast(`Login berhasil. Halo, ${user.fullName}.`);
      navigate('/admin');
    } catch (err: any) {
      showToast(err.message || 'Gagal login admin.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F6F8] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#E2E5EA] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col items-center text-center mb-6">
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.storeName} className="h-14 w-14 rounded-2xl object-cover border border-[#E2E5EA] mb-3" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#B8421F] text-white mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
          )}
          <h1 className="text-xl font-bold text-[#171B22]">Admin Panel Operasional</h1>
          <p className="text-xs text-[#5A6472] mt-1">{settings.storeName} · Kelola produk, stok, & pesanan</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email Admin</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@dapurrasa.id"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-xl bg-[#B8421F] hover:bg-[#963417] text-sm font-semibold text-white transition-colors"
          >
            {submitting ? 'Memverifikasi...' : 'Masuk ke Admin Panel'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <Link to="/" className="hover:text-slate-900">← Website Pelanggan</Link>
          <Link to="/owner/login" className="font-semibold text-[#0F766E] hover:underline">Owner Dashboard →</Link>
        </div>
      </div>
    </div>
  );
}
