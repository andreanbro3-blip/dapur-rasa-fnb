import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, Tag } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { useStore } from '../../contexts/StoreContext';
import { useToast } from '../../contexts/ToastContext';
import { apiFetch } from '../../lib/api';
import { formatRupiah } from '../../lib/format';
import { EmptyState } from '../../components/ui';

export function CartPage() {
  const { items, subtotal, updateQty, removeItem } = useCart();
  const { settings } = useStore();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discountAmount: number; title: string } | null>(null);
  const [checkingPromo, setCheckingPromo] = useState(false);

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    setCheckingPromo(true);
    try {
      const res = await apiFetch<{ valid: boolean; code: string; title: string; discountAmount: number }>(
        '/api/public/promotions/validate',
        {
          method: 'POST',
          body: JSON.stringify({ code: promoCode.trim(), subtotal }),
        }
      );
      setAppliedPromo({ code: res.code, title: res.title, discountAmount: res.discountAmount });
      showToast(`Promo ${res.code} berhasil diterapkan!`);
    } catch (err: any) {
      setAppliedPromo(null);
      showToast(err.message || 'Kode promo tidak valid.', 'error');
    } finally {
      setCheckingPromo(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
        <EmptyState
          icon={ShoppingBag}
          title="Keranjang belanja masih kosong"
          description="Pilih makanan atau minuman favorit Anda dari katalog menu kami."
          action={
            <Link
              to="/menu"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B8421F] px-5 text-sm font-semibold text-white hover:bg-[#963417]"
            >
              Jelajahi Menu
            </Link>
          }
        />
      </div>
    );
  }

  const discount = appliedPromo ? Math.min(appliedPromo.discountAmount, subtotal) : 0;
  const net = Math.max(0, subtotal - discount);
  const estimatedDelivery =
    settings.deliveryEnabled && !(settings.freeDeliveryMin > 0 && net >= settings.freeDeliveryMin)
      ? settings.deliveryFee
      : 0;
  const estimatedTotal = net + estimatedDelivery;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1A17] mb-6">
        Keranjang Belanja
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-3">
          {items.map((it) => {
            const addonSum = it.selectedAddons.reduce((a, b) => a + b.price, 0);
            const unitPrice = it.basePrice + it.variantPriceDelta + addonSum;
            return (
              <div
                key={it.key}
                className="flex gap-3 sm:gap-4 rounded-2xl border border-[#E7DFD2] bg-white p-3 sm:p-4"
              >
                <div className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                  {it.imageUrl && (
                    <img src={it.imageUrl} alt={it.name} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-sm sm:text-base font-semibold text-[#1F1A17] truncate">
                        {it.name}
                      </h2>
                      <button
                        type="button"
                        onClick={() => removeItem(it.key)}
                        aria-label={`Hapus ${it.name}`}
                        className="p-1.5 text-stone-400 hover:text-red-600 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {it.variantName && (
                      <p className="text-xs text-[#615750] mt-0.5">{it.variantName}</p>
                    )}
                    {it.selectedAddons.length > 0 && (
                      <p className="text-xs text-[#615750] mt-0.5">
                        + {it.selectedAddons.map((a) => a.name).join(', ')}
                      </p>
                    )}
                    {it.itemNote && (
                      <p className="text-xs italic text-stone-500 mt-0.5">Catatan: {it.itemNote}</p>
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-sm sm:text-base font-bold text-[#1F1A17] tabular-nums">
                      {formatRupiah(unitPrice * it.quantity)}
                    </span>
                    <div className="flex items-center rounded-xl border border-stone-300 bg-white">
                      <button
                        type="button"
                        onClick={() => updateQty(it.key, it.quantity - 1)}
                        aria-label="Kurangi"
                        className="flex h-9 w-9 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-l-xl"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums">
                        {it.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(it.key, it.quantity + 1)}
                        aria-label="Tambah"
                        className="flex h-9 w-9 items-center justify-center text-stone-700 hover:bg-stone-100 rounded-r-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary Column */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E7DFD2] bg-white p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1F1A17]">Ringkasan Pembayaran</h2>

            <form onSubmit={handleApplyPromo} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="Kode promo"
                  className="w-full min-h-[42px] rounded-xl border border-stone-300 pl-9 pr-3 text-sm uppercase focus:border-[#B8421F]"
                />
              </div>
              <button
                type="submit"
                disabled={checkingPromo}
                className="min-h-[42px] rounded-xl border border-[#1F1A17] px-3.5 text-xs font-semibold text-[#1F1A17] hover:bg-[#1F1A17] hover:text-white transition-colors"
              >
                Terapkan
              </button>
            </form>

            {appliedPromo && (
              <div className="flex items-center justify-between rounded-lg bg-[#E8F2EC] px-3 py-2 text-xs text-[#2E6045]">
                <span>
                  Promo <strong>{appliedPromo.code}</strong> aktif
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAppliedPromo(null);
                    setPromoCode('');
                  }}
                  className="font-semibold underline"
                >
                  Hapus
                </button>
              </div>
            )}

            <div className="space-y-2 border-t border-[#E7DFD2] pt-3 text-sm">
              <div className="flex justify-between text-[#615750]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#1F1A17]">{formatRupiah(subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-[#2E6045]">
                  <span>Diskon Promo</span>
                  <span className="tabular-nums font-medium">-{formatRupiah(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#615750]">
                <span>Estimasi Ongkir (Delivery)</span>
                <span className="tabular-nums font-medium text-[#1F1A17]">
                  {estimatedDelivery === 0 ? 'Gratis' : formatRupiah(estimatedDelivery)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E7DFD2] pt-3 text-base font-bold text-[#1F1A17]">
                <span>Estimasi Total</span>
                <span className="tabular-nums">{formatRupiah(estimatedTotal)}</span>
              </div>
              <p className="text-[11px] text-[#615750]">
                * Perhitungan akhir (diskon, ongkir, & pickup) divalidasi otomatis saat checkout.
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                navigate('/checkout', { state: { promoCode: appliedPromo?.code || '' } })
              }
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8421F] hover:bg-[#963417] text-sm font-semibold text-white transition-colors"
            >
              Lanjut ke Checkout
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
