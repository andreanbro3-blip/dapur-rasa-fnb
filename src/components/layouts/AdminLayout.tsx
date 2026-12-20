import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  Boxes,
  Receipt,
  Settings,
  Menu,
  X,
  LogOut,
  ExternalLink,
  UtensilsCrossed,
  BarChart3,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../contexts/StoreContext';

const NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'Pesanan', icon: ClipboardList },
  { to: '/admin/products', label: 'Produk', icon: Package },
  { to: '/admin/inventory', label: 'Stok & Gudang', icon: Boxes },
  { to: '/admin/transactions', label: 'Transaksi', icon: Receipt },
  { to: '/admin/settings', label: 'Pengaturan', icon: Settings },
];

export function AdminLayout() {
  const { user, logout } = useAuth();
  const { settings } = useStore();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  return (
    <div className="min-h-screen flex bg-[#F5F6F8] text-[#171B22]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E2E5EA] bg-white z-30">
        <div className="flex h-16 items-center gap-2.5 px-5 border-b border-[#E2E5EA]">
          {settings.logoUrl ? (
            <img src={settings.logoUrl} alt={settings.storeName} className="h-9 w-9 rounded-xl object-cover shrink-0 border border-[#E2E5EA]" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#B8421F] text-white shrink-0">
              <UtensilsCrossed className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0 leading-tight">
            <p className="font-semibold text-sm text-[#171B22] truncate">{settings.storeName}</p>
            <p className="text-[11px] font-medium text-[#5A6472]">Admin Operasional</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {[
            { label: 'Operasional', items: NAV_ITEMS.slice(0, 2) },
            { label: 'Katalog & Stok', items: NAV_ITEMS.slice(2, 4) },
            { label: 'Catatan & Sistem', items: NAV_ITEMS.slice(4) },
          ].map((group) => (
            <div key={group.label} className="space-y-1">
              <p className="px-3 text-[11px] font-medium text-slate-400">{group.label}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex min-h-[42px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#FBECE6] text-[#B8421F] font-semibold'
                        : 'text-[#5A6472] hover:bg-slate-100 hover:text-[#171B22]'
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

        <div className="border-t border-[#E2E5EA] p-3 space-y-1.5">
          <Link
            to="/"
            className="flex min-h-[38px] items-center justify-between rounded-lg px-3 text-xs font-medium text-[#5A6472] hover:bg-slate-100 hover:text-[#171B22]"
          >
            <span>Website Pelanggan</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          {user?.role === 'owner' && (
            <Link
              to="/owner/dashboard"
              className="flex min-h-[38px] items-center justify-between rounded-lg bg-[#101824] px-3 text-xs font-medium text-white hover:bg-[#1C2738]"
            >
              <span>Buka Owner Dashboard</span>
              <BarChart3 className="w-3.5 h-3.5" />
            </Link>
          )}
          <div className="flex items-center justify-between gap-2 px-3 pt-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#171B22] truncate">{user?.fullName}</p>
              <p className="text-[11px] text-[#5A6472] capitalize">{user?.role}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar dari Admin"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#5A6472] hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-white flex flex-col h-full shadow-xl">
            <div className="flex h-16 items-center justify-between px-4 border-b border-[#E2E5EA]">
              <span className="font-semibold text-sm">{settings.storeName} · Admin</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu"
                className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-medium ${
                      isActive ? 'bg-[#FBECE6] text-[#B8421F]' : 'text-[#5A6472] hover:bg-slate-100'
                    }`
                  }
                >
                  <item.icon className="w-4 h-4" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="border-t border-[#E2E5EA] p-3 space-y-2 pb-safe">
              <Link to="/" onClick={() => setDrawerOpen(false)} className="flex min-h-[40px] items-center gap-2 px-3 text-sm text-[#5A6472]">
                <ExternalLink className="w-4 h-4" /> Website Pelanggan
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full min-h-[42px] items-center gap-2 rounded-xl px-3 text-sm font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" /> Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="lg:hidden sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#E2E5EA] bg-white px-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Buka menu navigasi"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#171B22] hover:bg-slate-100"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-semibold text-sm truncate">Admin · {settings.storeName}</span>
          <Link
            to="/"
            aria-label="Lihat website pelanggan"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#5A6472] hover:bg-slate-100"
          >
            <ExternalLink className="w-4 h-4" />
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto mb-safe-nav lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Android Mobile Bottom Nav */}
      <nav
        aria-label="Navigasi bawah admin"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#E2E5EA] bg-white pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.slice(0, 5).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  isActive ? 'text-[#B8421F]' : 'text-[#5A6472]'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
