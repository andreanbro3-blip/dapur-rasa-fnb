import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  UtensilsCrossed,
  Home,
  BookOpen,
  ShoppingBag,
  ShoppingCart,
  ClipboardList,
  Search,
  X,
  Clock,
  MapPin,
  Phone,
} from 'lucide-react';
import { useStore } from '../../contexts/StoreContext';
import { useCart } from '../../contexts/CartContext';
import { CartDrawer } from '../CartDrawer';

export function CustomerLayout() {
  const { settings } = useStore();
  const { totalQty } = useCart();
  const navigate = useNavigate();

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cartBump, setCartBump] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const prevQtyRef = useRef(totalQty);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (totalQty > prevQtyRef.current) {
      setCartBump(true);
      const t = window.setTimeout(() => setCartBump(false), 420);
      prevQtyRef.current = totalQty;
      return () => window.clearTimeout(t);
    }
    prevQtyRef.current = totalQty;
  }, [totalQty]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setMobileSearchOpen(false);
    navigate(q ? `/menu?search=${encodeURIComponent(q)}` : '/menu');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5EF] text-[#292521]">
      {/* Reference-matched Warm Minimalist Cafe Navbar */}
      <header
        className={`sticky top-0 z-30 border-b transition-all duration-300 ${
          scrolled
            ? 'border-[#EAE4DA] bg-[#F8F5EF]/98 shadow-[0_8px_24px_-18px_rgba(41,37,33,0.22)] backdrop-blur-sm'
            : 'border-[#EAE4DA]/70 bg-[#F8F5EF]/90 backdrop-blur-xs'
        }`}
      >
        <div className="mx-auto flex h-[76px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Logo + Brand Name */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.storeName}
                className="h-10 w-10 rounded-full object-cover border border-[#EAE4DA]"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#292521] text-[#F8F5EF] transition-transform duration-200 group-hover:scale-105">
                <UtensilsCrossed className="w-[18px] h-[18px]" strokeWidth={1.9} />
              </div>
            )}
            <div className="leading-tight">
              <span className="font-display text-xl font-bold tracking-tight text-[#292521] block">
                {settings.storeName}
              </span>
              <span className="hidden sm:block text-[11px] text-[#827A70] max-w-[160px] truncate">
                {settings.openHours ? 'Good Food, Good Mood' : ''}
              </span>
            </div>
          </Link>

          {/* Desktop Center Nav with Terracotta Underline */}
          <nav className="hidden md:flex items-center gap-8 h-full" aria-label="Navigasi utama">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `relative h-full inline-flex items-center text-sm font-medium transition-colors ${
                  isActive ? 'text-[#C66A35] font-semibold' : 'text-[#292521]/80 hover:text-[#C66A35]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span>Beranda</span>
                  {isActive && (
                    <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[#C66A35]" />
                  )}
                </>
              )}
            </NavLink>
            <NavLink
              to="/menu"
              className={({ isActive }) =>
                `relative h-full inline-flex items-center text-sm font-medium transition-colors ${
                  isActive ? 'text-[#C66A35] font-semibold' : 'text-[#292521]/80 hover:text-[#C66A35]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span>Menu</span>
                  {isActive && (
                    <span className="absolute bottom-0 inset-x-0 h-[2.5px] rounded-full bg-[#C66A35]" />
                  )}
                </>
              )}
            </NavLink>
            <a
              href="/#tentang-kami"
              className="h-full inline-flex items-center text-sm font-medium text-[#292521]/80 hover:text-[#C66A35] transition-colors"
            >
              Tentang Kami
            </a>
          </nav>

          {/* Right: Inline Pill Search Bar (Desktop) + Cart Icon w/ Orange Badge */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <form
              onSubmit={handleSearchSubmit}
              className="hidden lg:flex items-center rounded-full border border-[#EAE4DA] bg-white px-4 h-10 w-60 shadow-[0_2px_10px_-6px_rgba(41,37,33,0.12)] focus-within:border-[#C66A35] transition-colors"
            >
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu favoritmu..."
                className="flex-1 bg-transparent text-xs text-[#292521] placeholder:text-[#827A70] focus:outline-none min-w-0"
              />
              <button type="submit" aria-label="Cari menu" className="text-[#292521] hover:text-[#C66A35] ml-1.5">
                <Search className="w-4 h-4" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="Cari menu"
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-full border border-[#EAE4DA] bg-white text-[#292521] hover:border-[#C66A35] transition-colors"
            >
              {mobileSearchOpen ? <X className="w-[18px] h-[18px]" /> : <Search className="w-[18px] h-[18px]" />}
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Keranjang belanja, ${totalQty} item`}
              className={`relative flex h-10 w-10 items-center justify-center rounded-full border border-[#EAE4DA] bg-white text-[#292521] hover:border-[#C66A35] hover:text-[#C66A35] transition-all ${
                cartBump ? 'animate-cart-pop border-[#C66A35]' : ''
              }`}
            >
              <ShoppingCart className="w-[18px] h-[18px]" strokeWidth={1.9} />
              {totalQty > 0 && (
                <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#C66A35] px-1 text-[10px] font-bold text-white tabular-nums shadow-xs">
                  {totalQty}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile/Tablet slide-down search */}
        {mobileSearchOpen && (
          <div className="lg:hidden border-t border-[#EAE4DA] bg-white animate-fade-in">
            <form
              onSubmit={handleSearchSubmit}
              className="mx-auto max-w-6xl px-4 py-3 flex items-center gap-2"
            >
              <Search className="w-4 h-4 text-[#827A70] shrink-0" />
              <input
                autoFocus
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu favoritmu..."
                className="flex-1 bg-transparent text-sm text-[#292521] placeholder:text-[#827A70] focus:outline-none py-1"
              />
              <button
                type="submit"
                className="rounded-full bg-[#C66A35] px-4 py-2 text-xs font-semibold text-white"
              >
                Cari
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Clean Footer (No admin/owner links, no extra loyalty promo footer) */}
      <footer className="border-t border-[#EAE4DA] bg-white mt-14 pb-20 md:pb-0">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-11 grid grid-cols-1 md:grid-cols-3 gap-8 text-sm">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.storeName}
                  className="h-9 w-9 rounded-full object-cover border border-[#EAE4DA]"
                />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#292521] text-white">
                  <UtensilsCrossed className="w-4 h-4" />
                </div>
              )}
              <span className="font-display text-lg font-bold text-[#292521]">
                {settings.storeName}
              </span>
            </div>
            <p className="text-[#827A70] leading-relaxed max-w-xs">{settings.tagline}</p>
          </div>

          <div className="space-y-2.5 text-[#827A70]">
            <h3 className="font-semibold text-[#292521]">Lokasi & Jam Buka</h3>
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 mt-0.5 text-[#C66A35] shrink-0" />
              <span>{settings.address}</span>
            </p>
            <p className="flex items-start gap-2">
              <Clock className="w-4 h-4 mt-0.5 text-[#C66A35] shrink-0" />
              <span>{settings.openHours}</span>
            </p>
            <p className="flex items-start gap-2">
              <Phone className="w-4 h-4 mt-0.5 text-[#C66A35] shrink-0" />
              <span>{settings.phone}</span>
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-[#292521] mb-2.5">Navigasi</h3>
            <div className="grid grid-cols-2 gap-2 text-[#827A70]">
              <Link to="/" className="hover:text-[#C66A35]">Beranda</Link>
              <Link to="/menu" className="hover:text-[#C66A35]">Semua Menu</Link>
              <Link to="/menu?filter=best_seller" className="hover:text-[#C66A35]">Best Seller</Link>
              <Link to="/menu?category=paket-hemat" className="hover:text-[#C66A35]">Paket Bundling</Link>
              <Link to="/cart" className="hover:text-[#C66A35]">Keranjang</Link>
              <Link to="/orders" className="hover:text-[#C66A35]">Status Pesanan</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-[#EAE4DA] py-4 px-4 sm:px-6 text-center text-xs text-[#827A70]">
          <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span>© {new Date().getFullYear()} {settings.storeName}</span>
            <span aria-hidden="true" className="text-[#827A70]/40">·</span>
            <Link to="/admin/login" className="text-[#827A70]/65 hover:text-[#C66A35] transition-colors">
              Admin
            </Link>
            <span aria-hidden="true" className="text-[#827A70]/40">·</span>
            <Link to="/owner/login" className="text-[#827A70]/65 hover:text-[#C66A35] transition-colors">
              Owner
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Navigasi bawah"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#EAE4DA] bg-white pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {[
            { to: '/', label: 'Beranda', icon: Home, end: true },
            { to: '/menu', label: 'Menu', icon: BookOpen },
            { to: '/cart', label: 'Keranjang', icon: ShoppingBag, badge: totalQty },
            { to: '/orders', label: 'Pesanan', icon: ClipboardList },
          ].map((item) => (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-[#C66A35]' : 'text-[#827A70]'
                }`
              }
            >
              <div className="relative">
                <item.icon className="w-5 h-5" strokeWidth={1.8} />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C66A35] px-1 text-[10px] font-bold text-white tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </div>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>

      <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
}
