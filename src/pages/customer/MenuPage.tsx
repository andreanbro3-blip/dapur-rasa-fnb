import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, ShoppingCart, Utensils, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { useRealtime } from '../../lib/realtime';
import { ProductCustomizeModal } from '../../components/ProductCustomizeModal';
import { Reveal } from '../../components/Reveal';
import { EmptyState } from '../../components/ui';
import type { Category, Product } from '../../types';

const CATEGORY_IMG_BY_SLUG: Record<string, string> = {
  all: '/images/kopi-aren.jpg',
  makanan: '/images/mie-tektek.jpg',
  minuman: '/images/matcha-latte.jpg',
  snack: '/images/croissant.jpg',
  dessert: '/images/es-teh-leci.jpg',
  'paket-hemat': '/images/hero-table.jpg',
};

export function MenuPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const activeCategory = searchParams.get('category') || 'all';
  const activeFilter = searchParams.get('filter') || '';
  const activeSort = searchParams.get('sort') || 'popular';
  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const appliedSearch = searchParams.get('search') || '';

  useEffect(() => {
    setSearchInput(appliedSearch);
  }, [appliedSearch]);

  const loadProducts = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (activeCategory !== 'all') params.set('category', activeCategory);
      if (appliedSearch) params.set('search', appliedSearch);
      if (activeFilter) params.set('filter', activeFilter);
      params.set('sort', activeSort);

      const [cRes, pRes] = await Promise.all([
        apiFetch<{ categories: Category[] }>('/api/public/categories'),
        apiFetch<{ products: Product[] }>(`/api/public/products?${params.toString()}`),
      ]);
      setCategories(cRes.categories || []);
      setProducts(pRes.products || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat daftar menu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, [activeCategory, activeFilter, activeSort, appliedSearch]);

  useRealtime(['catalog:updated', 'stock:updated'], () => {
    loadProducts();
  });

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (!val || val === 'all') next.delete(key);
    else next.set(key, val);
    setSearchParams(next);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParam('search', searchInput.trim());
  };

  const hasActiveFilter =
    activeCategory !== 'all' || Boolean(activeFilter) || Boolean(appliedSearch) || activeSort !== 'popular';

  const resetAllFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const categoryPills = [
    { key: 'all', label: 'Semua Menu', img: CATEGORY_IMG_BY_SLUG.all, isFilter: false },
    { key: 'best_seller', label: 'Best Seller', img: '/images/nasi-goreng.jpg', isFilter: true },
    ...categories.map((cat) => ({
      key: cat.slug,
      label: cat.slug === 'paket-hemat' ? 'Paket Bundling' : cat.name,
      img: CATEGORY_IMG_BY_SLUG[cat.slug] || '/images/hero-table.jpg',
      isFilter: false,
    })),
  ];

  return (
    <div className="mx-auto max-w-6xl px-3.5 sm:px-6 py-7 sm:py-12 space-y-6 sm:space-y-7 bg-[#F8F5EF] overflow-x-clip">
      <Reveal className="space-y-1.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#C66A35]">Katalog</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#292521] tracking-tight">
          Daftar Menu
        </h1>
        <p className="text-sm text-[#827A70]">
          Pilih hidangan favorit, sesuaikan varian & topping sesuai selera Anda.
        </p>
      </Reveal>

      {/* Search & Price Sort (Reference sleek pill bar) */}
      <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 rounded-2xl border border-[#EAE4DA] bg-white p-2.5 sm:p-3 shadow-[0_8px_24px_-18px_rgba(41,37,33,0.2)]">
        <form onSubmit={handleSearchSubmit} className="relative flex-1 group">
          <Search className="w-4 h-4 text-[#827A70] group-focus-within:text-[#C66A35] transition-colors absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            inputMode="search"
            value={searchInput}
            onChange={(e) => {
              const v = e.target.value;
              setSearchInput(v);
              if (v === '') updateParam('search', '');
            }}
            placeholder="Cari menu favoritmu..."
            aria-label="Cari menu"
            className="w-full min-h-[44px] rounded-full border border-[#EAE4DA] bg-[#F8F5EF] pl-11 pr-9 text-sm text-[#292521] placeholder:text-[#827A70] focus:border-[#C66A35] focus:bg-white transition-all duration-200"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                updateParam('search', '');
              }}
              aria-label="Hapus pencarian"
              className="absolute right-3 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full text-[#827A70] hover:bg-[#EAE4DA] hover:text-[#292521] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
        <div className="flex items-center gap-2">
          <select
            value={activeSort}
            onChange={(e) => updateParam('sort', e.target.value)}
            aria-label="Urutkan produk"
            className="flex-1 sm:flex-initial min-h-[44px] rounded-full border border-[#EAE4DA] bg-[#F8F5EF] px-4 text-sm font-medium text-[#292521] focus:border-[#C66A35] focus:bg-white transition-all cursor-pointer"
          >
            <option value="popular">Urutkan: Terpopuler</option>
            <option value="newest">Terbaru</option>
            <option value="price_asc">Harga: Terendah</option>
            <option value="price_desc">Harga: Tertinggi</option>
            <option value="name">Nama: A – Z</option>
          </select>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[44px] shrink-0 rounded-full border border-[#EAE4DA] bg-white px-3.5 text-xs font-semibold text-[#C66A35] hover:bg-[#F6ECE3] hover:border-[#C66A35] transition-colors"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Scrollable Category Pills with Food Photos */}
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 snap-x">
        {categoryPills.map((pill) => {
          const isActive = pill.isFilter
            ? activeFilter === pill.key
            : pill.key === 'all'
              ? activeCategory === 'all' && !activeFilter
              : activeCategory === pill.key && !activeFilter;

          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (pill.isFilter) {
                  next.delete('category');
                  next.set('filter', pill.key);
                } else if (pill.key === 'all') {
                  next.delete('category');
                  next.delete('filter');
                } else {
                  next.delete('filter');
                  next.set('category', pill.key);
                }
                setSearchParams(next);
              }}
              className={`snap-start inline-flex min-h-[48px] shrink-0 items-center gap-2.5 rounded-full border pl-1.5 pr-4 py-1 text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-300 active:scale-95 ${
                isActive
                  ? 'bg-[#C66A35] border-[#C66A35] text-white shadow-[0_10px_22px_-12px_rgba(198,106,53,0.75)]'
                  : 'bg-white border-[#EAE4DA] text-[#292521] hover:border-[#C66A35]'
              }`}
            >
              <span className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-[#EFEAE0] ring-2 ring-white/80">
                <img
                  src={pill.img}
                  alt={pill.label}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
              </span>
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Product count */}
      {!loading && !errorMsg && (
        <div className="flex items-center justify-between text-xs text-[#827A70] px-0.5">
          <span>
            Menampilkan <strong className="text-[#292521] tabular-nums">{products.length}</strong> menu
            {appliedSearch ? ` untuk "${appliedSearch}"` : ''}
          </span>
        </div>
      )}

      {/* Product Grid — 2 columns on mobile (320px+), 4 on desktop. NO ratings, NO stock counts */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden">
              <div className="aspect-square sm:aspect-[4/3] w-full shimmer-warm" />
              <div className="p-3 sm:p-4 space-y-2.5">
                <div className="h-2.5 w-1/3 rounded-full shimmer-warm" />
                <div className="h-4 w-4/5 rounded-full shimmer-warm" />
                <div className="h-3 w-full rounded-full shimmer-warm hidden sm:block" />
                <div className="flex items-center justify-between pt-2">
                  <div className="h-4 w-20 rounded-full shimmer-warm" />
                  <div className="h-8 w-8 rounded-lg shimmer-warm" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <EmptyState
          icon={Utensils}
          title="Gagal memuat menu"
          description={errorMsg}
          action={
            <button
              type="button"
              onClick={loadProducts}
              className="min-h-[42px] rounded-full bg-[#C66A35] px-5 text-sm font-semibold text-white hover:bg-[#AD5828] transition-colors"
            >
              Muat Ulang
            </button>
          }
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={Utensils}
          title="Menu tidak ditemukan"
          description="Coba kata kunci lain atau tampilkan semua kategori menu."
          action={
            <button
              type="button"
              onClick={resetAllFilters}
              className="min-h-[42px] rounded-full bg-[#C66A35] px-5 text-sm font-semibold text-white hover:bg-[#AD5828] transition-colors"
            >
              Tampilkan Semua Menu
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          {products.map((product, idx) => (
            <Reveal key={product.id} delay={Math.min(idx * 45, 280)}>
              <button
                type="button"
                onClick={() => setSelectedProduct(product)}
                className="group flex h-full w-full flex-col rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden text-left shadow-[0_8px_24px_-18px_rgba(41,37,33,0.24)] hover:shadow-[0_16px_34px_-14px_rgba(41,37,33,0.22)] hover:-translate-y-0.5 hover:border-[#D9CFC0] transition-all duration-300"
              >
                <div className="relative aspect-square sm:aspect-[4/3] w-full overflow-hidden bg-[#EFEAE0]">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center text-[#827A70] gap-1.5">
                      <Utensils className="w-6 h-6 opacity-40" />
                      <span className="text-[11px]">Segera hadir</span>
                    </div>
                  )}
                  {product.isBestSeller && (
                    <span className="absolute top-2.5 left-2.5 rounded-full bg-white/95 border border-[#EAE4DA] px-2 py-0.5 text-[10px] font-semibold text-[#C66A35]">
                      Best Seller
                    </span>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-3 sm:p-4">
                  <span className="text-[10px] sm:text-[11px] font-medium text-[#827A70] truncate">
                    {product.categoryName}
                  </span>
                  <h2 className="mt-0.5 text-[13px] sm:text-[15px] font-semibold leading-snug text-[#292521] line-clamp-2 group-hover:text-[#C66A35] transition-colors">
                    {product.name}
                  </h2>
                  <p className="mt-1 hidden sm:block text-xs text-[#827A70] leading-relaxed line-clamp-2 flex-1">
                    {product.description}
                  </p>
                  <div className="mt-2.5 sm:mt-3.5 flex items-center justify-between gap-2 pt-2 sm:pt-3 border-t border-[#F1ECE3]">
                    <span className="text-[13px] sm:text-[15px] font-bold text-[#292521] tabular-nums">
                      {formatRupiah(product.price)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg bg-[#C66A35] text-white transition-all duration-200 group-hover:bg-[#AD5828] group-active:scale-95"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2.2} />
                    </span>
                  </div>
                </div>
              </button>
            </Reveal>
          ))}
        </div>
      )}

      <ProductCustomizeModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
