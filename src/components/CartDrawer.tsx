import React, { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { X, Minus, Plus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { formatRupiah } from '../lib/format';

export function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { items, totalQty, subtotal, updateQty, removeItem } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Keranjang Anda"
    >
      <div
        className="fixed inset-0 bg-[#292521]/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      <aside className="relative z-10 flex h-full w-full max-w-sm flex-col bg-white shadow-2xl animate-drawer-in">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE4DA] px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#292521]">Keranjang Anda</h2>
            <p className="text-xs text-[#827A70] tabular-nums">{totalQty} item dipilih</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup keranjang"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#827A70] hover:bg-[#F8F5EF] hover:text-[#292521] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-12">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F8F5EF] text-[#C66A35]">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[#292521]">Keranjang masih kosong</p>
              <p className="mt-1 text-xs text-[#827A70]">
                Pilih kopi, makanan, atau snack favoritmu dari menu kami.
              </p>
              <Link
                to="/menu"
                onClick={onClose}
                className="mt-4 inline-flex min-h-[42px] items-center rounded-full bg-[#C66A35] px-5 text-xs font-semibold text-white hover:bg-[#AD5828]"
              >
                Lihat Menu
              </Link>
            </div>
          ) : (
            items.map((it) => {
              const addonSum = it.selectedAddons.reduce((a, b) => a + b.price, 0);
              const unit = it.basePrice + it.variantPriceDelta + addonSum;
              return (
                <div
                  key={it.key}
                  className="flex gap-3 rounded-2xl border border-[#EAE4DA] bg-[#F8F5EF]/50 p-3 transition-colors"
                >
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#EFEAE0]">
                    {it.imageUrl && (
                      <img src={it.imageUrl} alt={it.name} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#292521] truncate">{it.name}</h3>
                      <button
                        type="button"
                        onClick={() => removeItem(it.key)}
                        aria-label={`Hapus ${it.name}`}
                        className="text-[#827A70] hover:text-red-600 p-0.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {it.variantName && (
                      <p className="text-[11px] text-[#827A70] truncate">{it.variantName}</p>
                    )}
                    {it.selectedAddons.length > 0 && (
                      <p className="text-[11px] text-[#827A70] truncate">
                        + {it.selectedAddons.map((a) => a.name).join(', ')}
                      </p>
                    )}
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#292521] tabular-nums">
                        {formatRupiah(unit * it.quantity)}
                      </span>
                      <div className="flex items-center rounded-full border border-[#EAE4DA] bg-white">
                        <button
                          type="button"
                          onClick={() => updateQty(it.key, it.quantity - 1)}
                          aria-label="Kurangi jumlah"
                          className="flex h-7 w-7 items-center justify-center text-[#292521] hover:bg-[#F8F5EF] rounded-l-full"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-xs font-semibold tabular-nums">
                          {it.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(it.key, it.quantity + 1)}
                          aria-label="Tambah jumlah"
                          className="flex h-7 w-7 items-center justify-center text-[#292521] hover:bg-[#F8F5EF] rounded-r-full"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-[#EAE4DA] bg-white px-5 py-4 space-y-3 pb-safe">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#827A70] font-medium">Total</span>
              <span className="text-lg font-bold text-[#292521] tabular-nums transition-all">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/checkout');
              }}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-full bg-[#C66A35] hover:bg-[#AD5828] text-sm font-semibold text-white transition-all active:scale-[0.98]"
            >
              Checkout
              <ArrowRight className="w-4 h-4" />
            </button>
            <Link
              to="/cart"
              onClick={onClose}
              className="block text-center text-xs font-medium text-[#827A70] hover:text-[#C66A35]"
            >
              Lihat detail keranjang & kode promo
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
