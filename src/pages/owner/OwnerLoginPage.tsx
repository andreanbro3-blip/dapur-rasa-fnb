import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { BarChart3, Lock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../contexts/StoreContext';
import { useToast } from '../../contexts/ToastContext';

export function OwnerLoginPage() {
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
      const user = await login(email, password, 'owner');
      showToast(`Selamat datang, ${user.fullName}.`);
      navigate('/owner/dashboard');
    } catch (err: any) {
      showToast(err.message || 'Akses ditolak. Khusus akun Owner.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#101824] p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#253246] bg-[#162030] p-6 sm:p-8 text-slate-100 shadow-2xl">
        <div className="flex flex-col items-center text-center mb-6">
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.storeName} className="h-14 w-14 rounded-2xl object-cover border border-[#253246] mb-3" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F766E] text-white mb-3">
              <BarChart3 className="w-6 h-6" />
            </div>
          )}
          <h1 className="text-xl font-bold text-white">Dashboard Pemilik</h1>
          <p className="text-xs text-slate-400 mt-1">{settings.storeName} · Laporan, keuangan, dan analitik usaha</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Email Owner</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@dapurrasa.id"
              className="w-full min-h-[44px] rounded-xl border border-[#2F3F57] bg-[#101824] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#0F766E]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[44px] rounded-xl border border-[#2F3F57] bg-[#101824] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#0F766E]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] hover:bg-[#0B5D57] text-sm font-semibold text-white transition-colors"
          >
            <Lock className="w-4 h-4" />
            {submitting ? 'Memverifikasi...' : 'Masuk ke Owner Dashboard'}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-[#253246] flex items-center justify-between text-xs text-slate-400">
          <Link to="/" className="hover:text-white">← Website Customer</Link>
          <Link to="/admin/login" className="hover:text-white">Admin Panel →</Link>
        </div>
      </div>
    </div>
  );
}
