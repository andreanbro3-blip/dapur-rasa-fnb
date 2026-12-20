import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Plus, Utensils, Coffee, Cookie, CakeSlice, Package, LayoutGrid } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { useRealtime } from '../../lib/realtime';
import { ProductCustomizeModal } from '../../components/ProductCustomizeModal';
import { EmptyState } from '../../components/ui';
import type { Category, Product } from '../../types';

const ICON_BY_SLUG: Record<string, React.ComponentType<{ className?: string }>> = {
  makanan: Utensils,
  minuman: Coffee,
  snack: Cookie,
  dessert: CakeSlice,
  'paket-hemat': Package,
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

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-12 space-y-7 bg-[#F8F5EF]">
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-[#C66A35]">Katalog</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#292521]">
          Daftar Menu
        </h1>
        <p className="text-sm text-[#827A70]">
          Pilih hidangan favorit, sesuaikan varian & topping sesuai selera Anda.
        </p>
      </div>

      {/* Search & Price Sort */}
      <div className="flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearchSubmit} className="relative flex-1">
          <Search className="w-4 h-4 text-[#827A70] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (e.target.value === '') updateParam('search', '');
            }}
            placeholder="Cari menu kopi, makanan, atau snack..."
            className="w-full min-h-[46px] rounded-full border border-[#EAE4DA] bg-white pl-11 pr-4 text-sm text-[#292521] placeholder:text-[#827A70] focus:border-[#C66A35]"
          />
        </form>
        <select
          value={activeSort}
          onChange={(e) => updateParam('sort', e.target.value)}
          aria-label="Urutkan produk"
          className="min-h-[46px] rounded-full border border-[#EAE4DA] bg-white px-5 text-sm text-[#292521] focus:border-[#C66A35]"
        >
          <option value="popular">Urutkan: Terpopuler</option>
          <option value="newest">Terbaru</option>
          <option value="price_asc">Harga: Terendah</option>
          <option value="price_desc">Harga: Tertinggi</option>
          <option value="name">Nama: A – Z</option>
        </select>
      </div>

      {/* Horizontal Scrollable Category Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => {
            const next = new URLSearchParams(searchParams);
            next.delete('category');
            next.delete('filter');
            setSearchParams(next);
          }}
          className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
            activeCategory === 'all' && !activeFilter
              ? 'bg-[#C66A35] border-[#C66A35] text-white'
              : 'bg-white border-[#EAE4DA] text-[#292521] hover:border-[#C66A35]'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          Semua Menu
        </button>

        <button
          type="button"
          onClick={() => {
            const next = new URLSearchParams(searchParams);
            next.delete('category');
            next.set('filter', 'best_seller');
            setSearchParams(next);
          }}
          className={`inline-flex min-h-[42px] shrink-0 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
            activeFilter === 'best_seller'
              ? 'bg-[#292521] border-[#292521] text-white'
              : 'bg-white border-[#EAE4DA] text-[#292521] hover:border-[#292521]'
          }`}
        >
          Best Seller
        </button>

        {categories.map((cat) => {
          const Icon = ICON_BY_SLUG[cat.slug] || Utensils;
          const label = cat.slug === 'paket-hemat' ? 'Paket Bundling' : cat.name;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete('filter');
                next.set('category', cat.slug);
                setSearchParams(next);
              }}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${
                activeCategory === cat.slug
                  ? 'bg-[#C66A35] border-[#C66A35] text-white'
                  : 'bg-white border-[#EAE4DA] text-[#292521] hover:border-[#C66A35]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Product Grid (NO ratings, NO stock counts) */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden animate-pulse">
              <div className="aspect-[4/3] w-full bg-[#EFEAE0]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-1/4 rounded bg-[#EFEAE0]" />
                <div className="h-4 w-3/4 rounded bg-[#EAE4DA]" />
                <div className="h-3 w-full rounded bg-[#EFEAE0]" />
                <div className="h-5 w-1/3 rounded bg-[#EAE4DA] mt-3" />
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
              className="min-h-[42px] rounded-full bg-[#C66A35] px-5 text-sm font-semibold text-white"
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
              onClick={() => {
                setSearchInput('');
                setSearchParams({});
              }}
              className="min-h-[42px] rounded-full bg-[#C66A35] px-5 text-sm font-semibold text-white"
            >
              Tampilkan Semua Menu
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {products.map((product) => (
            <button
              key={product.id}
              type="button"
              onClick={() => setSelectedProduct(product)}
              className="group flex flex-col rounded-2xl border border-[#EAE4DA] bg-white overflow-hidden text-left hover:shadow-[0_14px_34px_-16px_rgba(41,37,33,0.18)] hover:border-[#D9CFC0] transition-all duration-300"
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
                  <div className="h-full w-full flex flex-col items-center justify-center text-[#827A70] gap-1.5">
                    <Utensils className="w-7 h-7 opacity-40" />
                    <span className="text-xs">Foto menu segera hadir</span>
                  </div>
                )}
                {product.isBestSeller && (
                  <span className="absolute top-3 left-3 rounded-full bg-white/95 border border-[#EAE4DA] px-2.5 py-1 text-[11px] font-semibold text-[#C66A35]">
                    Best Seller
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col p-4 sm:p-5">
                <span className="text-[11px] font-medium text-[#827A70]">{product.categoryName}</span>
                <h2 className="mt-1 text-[15px] sm:text-base font-semibold text-[#292521] line-clamp-1 group-hover:text-[#C66A35] transition-colors">
                  {product.name}
                </h2>
                <p className="mt-1.5 text-xs sm:text-[13px] text-[#827A70] leading-relaxed line-clamp-2 flex-1">
                  {product.description}
                </p>
                <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-[#F1ECE3]">
                  <span className="text-base sm:text-[17px] font-bold text-[#292521] tabular-nums">
                    {formatRupiah(product.price)}
                  </span>
                  <span className="inline-flex h-9 items-center gap-1 rounded-full bg-[#C66A35] px-3.5 text-xs font-semibold text-white transition-all group-hover:bg-[#AD5828] group-active:scale-95">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <ProductCustomizeModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
    </div>
  );
}
