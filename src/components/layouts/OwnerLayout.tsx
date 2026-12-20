import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  TrendingUp,
  PackageSearch,
  Receipt,
  Wallet,
  FileSpreadsheet,
  Settings,
  Menu,
  X,
  LogOut,
  ExternalLink,
  ShieldCheck,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../contexts/StoreContext';

const OWNER_NAV = [
  { to: '/owner/dashboard', label: 'Ringkasan', icon: LayoutDashboard },
  { to: '/owner/analytics', label: 'Analitik', icon: TrendingUp },
  { to: '/owner/products', label: 'Produk', icon: PackageSearch },
  { to: '/owner/transactions', label: 'Transaksi', icon: Receipt },
  { to: '/owner/finance', label: 'Keuangan', icon: Wallet },
  { to: '/owner/reports', label: 'Laporan', icon: FileSpreadsheet },
  { to: '/owner/settings', label: 'Pengaturan', icon: Settings },
];

export function OwnerLayout() {
  const { user, logout } = useAuth();
  const { settings } = useStore();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/owner/login');
  };

  return (
    <div className="owner-scope min-h-screen flex bg-[#F3F5F8] text-slate-900">
      {/* Executive Dark Sidebar (Desktop) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#101824] text-slate-100 z-30">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-[#253246]">
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.storeName} className="h-9 w-9 rounded-xl object-cover shrink-0 border border-[#253246]" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0 leading-tight">
            <p className="font-semibold text-sm text-white truncate">{settings.storeName}</p>
            <p className="text-[11px] font-medium text-teal-300">Panel Pemilik</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {[
            { label: 'Ringkasan', items: OWNER_NAV.slice(0, 2) },
            { label: 'Penjualan', items: OWNER_NAV.slice(2, 4) },
            { label: 'Keuangan & Laporan', items: OWNER_NAV.slice(4) },
          ].map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 text-[11px] font-medium text-slate-400">{group.label}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex min-h-[42px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#0F766E] text-white font-semibold'
                        : 'text-slate-300 hover:bg-[#1C2738] hover:text-white'
                    }`
                  }
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-[#253246] p-3 space-y-1.5">
          <Link
            to="/admin"
            className="flex min-h-[38px] items-center justify-between rounded-lg px-3 text-xs font-medium text-slate-300 hover:bg-[#1C2738] hover:text-white"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5" /> Admin Panel
            </span>
            <ExternalLink className="w-3 h-3" />
          </Link>
          <Link
            to="/"
            className="flex min-h-[38px] items-center justify-between rounded-lg px-3 text-xs font-medium text-slate-300 hover:bg-[#1C2738] hover:text-white"
          >
            <span>Website Customer</span>
            <ExternalLink className="w-3 h-3" />
          </Link>

          <div className="flex items-center justify-between gap-2 px-3 pt-2 border-t border-[#253246] mt-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user?.fullName}</p>
              <p className="text-[11px] text-slate-400 truncate">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar dari Owner Dashboard"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-300"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-[#101824] text-slate-100 flex flex-col h-full shadow-2xl">
            <div className="flex h-16 items-center justify-between px-4 border-b border-[#253246]">
              <span className="font-semibold text-sm text-white">Owner · {settings.storeName}</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[#1C2738]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {OWNER_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium ${
                      isActive ? 'bg-[#0F766E] text-white' : 'text-slate-300 hover:bg-[#1C2738]'
                    }`
                  }
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="border-t border-[#253246] p-3 space-y-2 pb-safe">
              <Link to="/admin" onClick={() => setDrawerOpen(false)} className="flex min-h-[40px] items-center gap-2 px-3 text-sm text-slate-300">
                <ShieldCheck className="w-4 h-4" /> Admin Panel
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full min-h-[42px] items-center gap-2 rounded-xl px-3 text-sm font-medium text-red-300 hover:bg-red-500/15"
              >
                <LogOut className="w-4 h-4" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Content Area */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="lg:hidden sticky top-0 z-20 flex h-14 items-center justify-between bg-[#101824] text-white px-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Buka menu owner"
            className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-[#1C2738]"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-semibold text-sm truncate">Owner · {settings.storeName}</span>
          <div className="w-10" />
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto mb-safe-nav lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Navigasi bawah owner"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#DFE4EC] bg-white pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {[OWNER_NAV[0], OWNER_NAV[1], OWNER_NAV[2], OWNER_NAV[4], OWNER_NAV[5]].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  isActive ? 'text-[#0F766E]' : 'text-slate-500'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
