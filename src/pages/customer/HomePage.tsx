import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ShoppingCart,
  Search,
  Coffee,
  MapPin,
  Clock,
  Phone,
  Utensils,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { useStore } from '../../contexts/StoreContext';
import { useRealtime } from '../../lib/realtime';
import { ProductCustomizeModal } from '../../components/ProductCustomizeModal';
import { Reveal } from '../../components/Reveal';
import type { Product, Promotion } from '../../types';

const HERO_SLIDES = [
  {
    badgePrefix: 'Selamat Datang di',
    titleLine1: 'Nikmati Setiap',
    titleLine2: 'Sip & Bite',
    subtitle: 'Kopi nikmat, makanan hangat, dan pastry segar untuk menemani hari terbaikmu.',
    mainImg: '/images/kopi-aren.jpg',
    secondaryImg: '/images/croissant.jpg',
    mainAlt: 'Kopi Susu Gula Aren',
    secondaryAlt: 'Butter Croissant hangat',
    ctaLink: '/menu',
  },
  {
    badgePrefix: 'Racikan Segar di',
    titleLine1: 'Hangat dari Dapur,',
    titleLine2: 'Langsung ke Meja',
    subtitle: 'Pesan menu favorit untuk dine-in, ambil di gerai, atau diantar ke alamatmu tanpa antre.',
    mainImg: '/images/hero-table.jpg',
    secondaryImg: '/images/ayam-bakar.jpg',
    mainAlt: 'Hidangan hangat Dapur Rasa',
    secondaryAlt: 'Ayam Bakar Madu',
    ctaLink: '/menu?category=makanan',
  },
  {
    badgePrefix: 'Pilihan Spesial',
    titleLine1: 'Teman Santai',
    titleLine2: 'Sore Terbaik',
    subtitle: 'Padukan Uji Matcha Latte atau kopi gula aren dengan paket bundling hemat setiap hari.',
    mainImg: '/images/matcha-latte.jpg',
    secondaryImg: '/images/es-teh-leci.jpg',
    mainAlt: 'Uji Matcha Latte',
    secondaryAlt: 'Es Teh Leci Mint',
    ctaLink: '/menu?category=paket-hemat',
  },
];

const CATEGORY_PILLS = [
  { key: 'all', label: 'Semua Menu', img: '/images/kopi-aren.jpg' },
  { key: 'makanan', label: 'Makanan', img: '/images/mie-tektek.jpg' },
  { key: 'minuman', label: 'Minuman', img: '/images/matcha-latte.jpg' },
  { key: 'snack', label: 'Snack', img: '/images/croissant.jpg' },
  { key: 'dessert', label: 'Dessert', img: '/images/es-teh-leci.jpg' },
  { key: 'paket-hemat', label: 'Paket Bundling', img: '/images/hero-table.jpg' },
];

function BestSellerCard({ product, onSelect }: { product: Product; onSelect: (p: Product) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group flex flex-col rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden text-left shadow-[0_8px_24px_-18px_rgba(41,37,33,0.28)] hover:shadow-[0_14px_30px_-14px_rgba(41,37,33,0.22)] hover:-translate-y-0.5 transition-all duration-300"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-[#EFEAE0]">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-[#827A70]">
            <Utensils className="w-7 h-7 opacity-40" />
          </div>
        )}
        {product.isBestSeller && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-white/95 border border-[#EAE4DA] px-2 py-0.5 text-[10px] font-semibold text-[#C66A35]">
            Favorit
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
        <h3 className="text-xs sm:text-[13.5px] font-semibold leading-snug text-[#292521] line-clamp-2 group-hover:text-[#C66A35] transition-colors">
          {product.name}
        </h3>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm font-bold text-[#292521] tabular-nums">
            {formatRupiah(product.price)}
          </span>
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C66A35] text-white transition-all duration-200 group-hover:bg-[#AD5828] group-active:scale-95"
          >
            <ShoppingCart className="w-3.5 h-3.5" strokeWidth={2.2} />
          </span>
        </div>
      </div>
    </button>
  );
}

function CatalogCard({ product, onSelect }: { product: Product; onSelect: (p: Product) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group flex flex-col rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden text-left shadow-[0_8px_24px_-18px_rgba(41,37,33,0.22)] hover:shadow-[0_14px_30px_-14px_rgba(41,37,33,0.2)] hover:-translate-y-0.5 transition-all duration-300"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFEAE0]">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-[#827A70]">
            <Utensils className="w-7 h-7 opacity-40" />
          </div>
        )}
        {product.isBestSeller && (
          <span className="absolute top-3 left-3 rounded-full bg-white/95 border border-[#EAE4DA] px-2.5 py-0.5 text-[11px] font-semibold text-[#C66A35]">
            Best Seller
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <p className="text-[11px] text-[#827A70]">{product.categoryName}</p>
        <h3 className="mt-0.5 text-sm sm:text-[15px] font-semibold leading-snug text-[#292521] line-clamp-2 group-hover:text-[#C66A35] transition-colors">
          {product.name}
        </h3>
        <p className="mt-1 text-xs text-[#827A70] line-clamp-2 flex-1 leading-relaxed">
          {product.description}
        </p>
        <div className="mt-3 pt-2.5 border-t border-[#F1ECE3] flex items-center justify-between gap-2">
          <span className="text-sm sm:text-base font-bold text-[#292521] tabular-nums">
            {formatRupiah(product.price)}
          </span>
          <span className="inline-flex h-8 w-8 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-lg bg-[#C66A35] text-xs font-semibold text-white group-hover:bg-[#AD5828] transition-colors">
            <ShoppingCart className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tambah</span>
          </span>
        </div>
      </div>
    </button>
  );
}

export function HomePage() {
  const { settings } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [slideIdx, setSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [scrollY, setScrollY] = useState(0);

  // Subtle GPU-accelerated scroll parallax (disabled under prefers-reduced-motion)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setScrollY(Math.min(window.scrollY || 0, 700));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  const [activeCat, setActiveCat] = useState('all');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'price_asc' | 'price_desc'>('popular');

  const loadData = async () => {
    try {
      const [pRes, prRes] = await Promise.all([
        apiFetch<{ products: Product[] }>('/api/public/products'),
        apiFetch<{ promotions: Promotion[] }>('/api/public/promotions'),
      ]);
      setProducts(pRes.products || []);
      setPromotions(prRes.promotions || []);
    } catch {
      // keep calm UI
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useRealtime(['catalog:updated', 'stock:updated'], () => loadData());

  // Subtle hero carousel auto-rotation
  useEffect(() => {
    if (heroPaused) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setInterval(() => {
      setSlideIdx((i) => (i + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(t);
  }, [heroPaused]);

  const bestSellers = useMemo(() => {
    const flagged = products.filter((p) => p.isBestSeller);
    return (flagged.length >= 4 ? flagged : products).slice(0, 4);
  }, [products]);

  const filteredCatalog = useMemo(() => {
    let list = products.slice();
    if (activeCat !== 'all') {
      if (activeCat === 'dessert') {
        list = list.filter(
          (p) =>
            p.categorySlug === 'dessert' ||
            p.name.toLowerCase().includes('croissant') ||
            p.name.toLowerCase().includes('cake') ||
            p.name.toLowerCase().includes('brownie')
        );
      } else {
        list = list.filter((p) => p.categorySlug === activeCat);
      }
    }
    if (catalogSearch.trim()) {
      const q = catalogSearch.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price_desc') list.sort((a, b) => b.price - a.price);
    return list;
  }, [products, activeCat, catalogSearch, sortBy]);

  const activeSlide = HERO_SLIDES[slideIdx];
  const leadPromo = promotions[0];
  const promoHeadline = leadPromo
    ? leadPromo.discountType === 'percent'
      ? `Diskon ${leadPromo.discountValue}%`
      : `Hemat ${formatRupiah(leadPromo.discountValue)}`
    : settings.promoBannerTitle || 'Penawaran Spesial';

  const promoSub = leadPromo
    ? `${leadPromo.title} · Kode: ${leadPromo.code}`
    : settings.promoBannerSubtitle;

  return (
    <div className="bg-[#F8F5EF] text-[#292521]">
      {/* 1. REFERENCE-MATCHED WARM EDITORIAL HERO CAROUSEL */}
      <section
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        className="relative overflow-hidden bg-gradient-to-br from-[#F8F5EF] via-[#F4EBDE] to-[#E9D7C3] border-b border-[#EAE4DA]"
      >
        {/* Minimalist organic caramel decorative arc + slow floating coffee bean accents */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 600"
          style={{ transform: `translate3d(0, ${scrollY * -0.06}px, 0)` }}
          className="pointer-events-none hidden lg:block absolute right-[16%] -bottom-24 w-[460px] h-[460px] text-[#E9A23B]/45 will-change-transform"
        >
          <path
            d="M120 480 C 120 260, 290 120, 490 140 C 370 190, 260 310, 240 500 Z"
            fill="currentColor"
          />
        </svg>
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute right-[44%] top-12 w-5 h-3.5 rounded-full bg-[#4A2C1D]/80 rotate-[-28deg] animate-float-slow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute right-[6%] top-20 w-4 h-3 rounded-full bg-[#6B3E26]/70 rotate-[24deg] animate-float-slower"
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-8 pb-12 sm:pt-10 sm:pb-14 lg:pt-12 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
            {/* Left Copy with staggered fade-up reveal */}
            <div key={slideIdx} className="lg:col-span-6 space-y-5">
              <div className="animate-hero-1 inline-flex items-center gap-2 rounded-full border border-[#EAE4DA] bg-white/90 px-3.5 py-1.5 text-xs font-medium text-[#292521] shadow-2xs">
                <Coffee className="w-3.5 h-3.5 text-[#C66A35]" />
                <span>
                  {activeSlide.badgePrefix}{' '}
                  <strong className="text-[#C66A35]">{settings.storeName}</strong>
                </span>
              </div>

              <h1 className="animate-hero-2 font-display text-4xl sm:text-5xl lg:text-[56px] font-bold tracking-tight leading-[1.06] text-[#292521]">
                <span className="block">{activeSlide.titleLine1}</span>
                <span className="relative inline-block">
                  {activeSlide.titleLine2}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 220 18"
                    className="absolute -bottom-2 left-0 w-full h-3.5 text-[#C66A35]"
                  >
                    <path
                      d="M4 13 Q 110 2, 216 11"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="animate-hero-3 pt-1 text-sm sm:text-base text-[#5E564E] leading-relaxed max-w-md">
                {activeSlide.subtitle}
              </p>

              <div className="animate-hero-4 flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to={activeSlide.ctaLink}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#C66A35] hover:bg-[#AD5828] px-7 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(198,106,53,0.7)] transition-all active:scale-[0.98]"
                >
                  Lihat Menu
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#katalog-menu"
                  className="inline-flex min-h-[48px] items-center justify-center rounded-full border border-[#292521]/30 bg-white/60 hover:bg-white hover:border-[#292521] px-7 text-sm font-semibold text-[#292521] transition-colors"
                >
                  Pesan Sekarang
                </a>
              </div>
            </div>

            {/* Right Layered Photography with scale-in + subtle parallax */}
            <div className="lg:col-span-6 relative flex items-center justify-center min-h-[280px] sm:min-h-[360px] lg:min-h-[390px]">
              <div
                key={`img-${slideIdx}`}
                className="relative w-full max-w-[460px] aspect-[5/4] animate-hero-photo"
              >
                {/* Primary photo */}
                <div
                  style={{ transform: `translate3d(0, ${scrollY * -0.05}px, 0)` }}
                  className="absolute right-0 top-0 w-[78%] h-[88%] overflow-hidden rounded-[28px] border-4 border-white/80 bg-[#EFEAE0] shadow-[0_24px_60px_-24px_rgba(41,37,33,0.35)] will-change-transform"
                >
                  <img
                    src={activeSlide.mainImg}
                    alt={activeSlide.mainAlt}
                    fetchPriority="high"
                    className="h-full w-full object-cover"
                  />
                </div>
                {/* Secondary overlapping ceramic food photo */}
                <div
                  style={{ transform: `translate3d(0, ${scrollY * 0.04}px, 0)` }}
                  className="absolute left-0 bottom-0 w-[52%] aspect-square overflow-hidden rounded-[24px] border-4 border-[#F8F5EF] bg-white shadow-[0_20px_48px_-20px_rgba(41,37,33,0.38)] will-change-transform"
                >
                  <img
                    src={activeSlide.secondaryImg}
                    alt={activeSlide.secondaryAlt}
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Carousel Indicator Dots */}
          <div className="mt-8 flex items-center justify-center gap-2" role="tablist" aria-label="Slide banner">
            {HERO_SLIDES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={idx === slideIdx}
                aria-label={`Banner ${idx + 1}`}
                onClick={() => setSlideIdx(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === slideIdx ? 'w-7 bg-[#C66A35]' : 'w-2 bg-[#292521]/25 hover:bg-[#292521]/45'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-12 sm:space-y-16 py-8 sm:py-10">
        {/* 2. REFERENCE-MATCHED HORIZONTAL CATEGORY PILL CARDS WITH PHOTOS */}
        <Reveal>
          <section aria-label="Kategori menu">
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              {CATEGORY_PILLS.map((cat) => {
                const active = activeCat === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      setActiveCat(cat.key);
                      document.getElementById('katalog-menu')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className={`flex min-h-[60px] shrink-0 items-center gap-3 rounded-2xl border pl-2 pr-5 py-1.5 text-sm font-semibold transition-all duration-200 whitespace-nowrap active:scale-[0.97] ${
                      active
                        ? 'bg-gradient-to-r from-[#E09132] to-[#C66A35] border-[#C66A35] text-white shadow-[0_10px_22px_-12px_rgba(198,106,53,0.75)]'
                        : 'bg-[#F3ECE2] border-[#EAE4DA] text-[#292521] hover:bg-white hover:border-[#D6C9B8]'
                    }`}
                  >
                    <img
                      src={cat.img}
                      alt={cat.label}
                      className="h-11 w-11 rounded-full object-cover border-2 border-white/80 shrink-0"
                    />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </Reveal>

        {/* 3. EXACT REFERENCE SHOWCASE ROW: Best Seller (4 cards) + Special Promo Card */}
        <Reveal delay={60}>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Best Seller 4-card grid */}
            <div className="lg:col-span-8 flex flex-col">
              <div className="flex items-end justify-between gap-2 mb-4">
                <h2 className="font-display text-2xl sm:text-[28px] font-bold text-[#292521]">
                  Best Seller
                </h2>
                <Link
                  to="/menu?filter=best_seller"
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#C66A35] hover:underline"
                >
                  Lihat Semua Menu <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {loading ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden">
                      <div className="aspect-square shimmer-warm" />
                      <div className="p-3 space-y-2">
                        <div className="h-3.5 w-3/4 rounded shimmer-warm" />
                        <div className="h-4 w-1/2 rounded shimmer-warm" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 flex-1">
                  {bestSellers.map((p, idx) => (
                    <Reveal key={p.id} delay={idx * 60} className="h-full flex flex-col">
                      <BestSellerCard product={p} onSelect={setSelectedProduct} />
                    </Reveal>
                  ))}
                </div>
              )}
            </div>

            {/* Right: Rich Caramel Coffee Promo Banner Card (real promo data from DB!) */}
            {settings.promoBannerActive && (
              <div className="group lg:col-span-4 relative overflow-hidden rounded-2xl min-h-[260px] flex flex-col justify-between p-6 text-white shadow-[0_18px_40px_-20px_rgba(41,37,33,0.45)]">
                <img
                  src="/images/promo-coffee.jpg"
                  alt="Promo kopi spesial"
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover object-right transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#2D1A0E]/92 via-[#3F2413]/72 to-[#3F2413]/20" />

                <div className="relative space-y-3 my-auto max-w-[230px]">
                  <span className="inline-flex items-center rounded-full bg-[#E9A23B]/90 px-3 py-1 text-[11px] font-bold text-[#292521]">
                    Special Promo
                  </span>
                  <h3 className="font-display text-3xl font-bold leading-tight text-white">
                    {promoHeadline}
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-100/95 leading-relaxed">
                    {promoSub}
                  </p>
                  <div className="pt-2">
                    <Link
                      to="/menu?category=paket-hemat"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#C66A35] hover:bg-[#AD5828] px-5 text-xs font-semibold text-white transition-all active:scale-95"
                    >
                      Lihat Promo
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </section>
        </Reveal>

        {/* 4. FULL INTERACTIVE PRODUCT CATALOG (Search + Filter + Price Sort, NO rating/stock) */}
        <section id="katalog-menu" className="scroll-mt-24 space-y-6 pt-2">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-[28px] font-bold text-[#292521]">
                {activeCat === 'all'
                  ? 'Semua Menu'
                  : CATEGORY_PILLS.find((c) => c.key === activeCat)?.label || 'Menu Pilihan'}
              </h2>
              <p className="text-xs sm:text-sm text-[#827A70] mt-0.5">
                Pilih menu, atur varian atau topping, lalu tambah ke keranjang atau pesan langsung.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 text-[#827A70] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Cari menu favoritmu..."
                  className="w-full min-h-[42px] rounded-full border border-[#EAE4DA] bg-white pl-10 pr-4 text-sm text-[#292521] placeholder:text-[#827A70] focus:border-[#C66A35]"
                />
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                aria-label="Urutkan harga"
                className="min-h-[42px] rounded-full border border-[#EAE4DA] bg-white px-4 text-sm text-[#292521] focus:border-[#C66A35]"
              >
                <option value="popular">Urutkan: Terpopuler</option>
                <option value="price_asc">Harga: Termurah</option>
                <option value="price_desc">Harga: Termahal</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden">
                  <div className="aspect-[4/3] shimmer-warm" />
                  <div className="p-4 space-y-2">
                    <div className="h-4 w-3/4 rounded shimmer-warm" />
                    <div className="h-3 w-full rounded shimmer-warm" />
                    <div className="h-5 w-1/3 rounded shimmer-warm mt-3" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredCatalog.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CFC2] bg-white py-14 px-6 text-center space-y-3">
              <p className="text-sm font-semibold text-[#292521]">Menu yang dicari belum tersedia</p>
              <button
                type="button"
                onClick={() => {
                  setActiveCat('all');
                  setCatalogSearch('');
                }}
                className="inline-flex min-h-[40px] items-center rounded-full bg-[#C66A35] px-5 text-xs font-semibold text-white"
              >
                Tampilkan Semua Menu
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {filteredCatalog.map((p, idx) => (
                <Reveal key={p.id} delay={Math.min(idx * 45, 270)} className="h-full flex flex-col">
                  <CatalogCard product={p} onSelect={setSelectedProduct} />
                </Reveal>
              ))}
            </div>
          )}
        </section>

        {/* 5. Quiet Tentang Kami Section */}
        <section
          id="tentang-kami"
          className="scroll-mt-24 border-t border-[#EAE4DA] pt-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-start"
        >
          <div className="md:col-span-4">
            <p className="text-xs font-semibold text-[#C66A35] mb-1">Tentang Kami</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#292521]">
              {settings.storeName}
            </h2>
          </div>
          <div className="md:col-span-8 space-y-5 text-sm text-[#827A70] leading-relaxed">
            <p>
              {settings.tagline} Setiap menu makanan, minuman, dan camilan kami siapkan segar saat pesanan masuk.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
              <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4">
                <p className="font-semibold text-[#292521] flex items-center gap-1.5 mb-1">
                  <Clock className="w-4 h-4 text-[#C66A35]" /> Jam Buka
                </p>
                <p>{settings.openHours}</p>
              </div>
              <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4">
                <p className="font-semibold text-[#292521] flex items-center gap-1.5 mb-1">
                  <MapPin className="w-4 h-4 text-[#C66A35]" /> Lokasi
                </p>
                <p>{settings.address}</p>
              </div>
              <div className="rounded-2xl border border-[#EAE4DA] bg-white p-4">
                <p className="font-semibold text-[#292521] flex items-center gap-1.5 mb-1">
                  <Phone className="w-4 h-4 text-[#C66A35]" /> Kontak
                </p>
                <p>{settings.phone}</p>
              </div>
            </div>
          </div>
        </section>
      </div>

      <ProductCustomizeModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
