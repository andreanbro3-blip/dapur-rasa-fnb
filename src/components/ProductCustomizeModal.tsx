import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Minus, Plus, ShoppingBag, ArrowLeft, Utensils } from 'lucide-react';
import { Modal } from './ui';
import { apiFetch } from '../lib/api';
import { formatRupiah } from '../lib/format';
import { useCart } from '../contexts/CartContext';
import { useStore } from '../contexts/StoreContext';
import { useToast } from '../contexts/ToastContext';
import type { Order, Product } from '../types';

export function ProductCustomizeModal({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const { addItem } = useCart();
  const { settings } = useStore();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [variantId, setVariantId] = useState<number | null>(null);
  const [selectedAddonNames, setSelectedAddonNames] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  // Optional direct order mode (straight to Admin Dashboard without waiting in cart)
  const [directMode, setDirectMode] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [fulfillmentType, setFulfillmentType] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'qris'>('cod');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!product) return;
    const def = product.variants.find((v) => v.isDefault) || product.variants[0];
    setVariantId(def?.id ?? null);
    setSelectedAddonNames([]);
    setQty(1);
    setNote('');
    setDirectMode(false);
    setFulfillmentType(settings.pickupEnabled ? 'pickup' : 'delivery');
    setPaymentMethod(settings.codEnabled ? 'cod' : 'qris');
    try {
      const last = localStorage.getItem('dr_last_order');
      if (last) {
        const parsed = JSON.parse(last);
        if (parsed?.customerName) setCustomerName(parsed.customerName);
      }
    } catch {
      // ignore
    }
  }, [product, settings.pickupEnabled, settings.codEnabled]);

  if (!product) return null;

  const chosenVariant = product.variants.find((v) => v.id === variantId) || null;
  const chosenAddons = product.addons.filter((a) => selectedAddonNames.includes(a.name));
  const unitPrice =
    product.price +
    (chosenVariant?.priceDelta || 0) +
    chosenAddons.reduce((sum, a) => sum + a.price, 0);
  const subtotal = unitPrice * qty;
  const deliveryFee =
    fulfillmentType === 'delivery' && !(settings.freeDeliveryMin > 0 && subtotal >= settings.freeDeliveryMin)
      ? settings.deliveryFee
      : 0;
  const directTotal = subtotal + deliveryFee;

  const toggleAddon = (name: string) => {
    setSelectedAddonNames((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    );
  };

  const handleAddToCart = () => {
    addItem({
      productId: product.id,
      name: product.name,
      imageUrl: product.imageUrl,
      basePrice: product.price,
      variantId: chosenVariant?.id ?? null,
      variantName: chosenVariant?.name ?? null,
      variantPriceDelta: chosenVariant?.priceDelta || 0,
      selectedAddons: chosenAddons.map((a) => ({ name: a.name, price: a.price })),
      quantity: qty,
      maxStock: product.stockQty > 0 ? product.stockQty : 99,
      itemNote: note.trim(),
    });
    showToast(`${product.name} ditambahkan ke keranjang.`);
    onClose();
  };

  const handleDirectOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || customerName.trim().length < 2) {
      showToast('Mohon isi atas nama pemesan.', 'error');
      return;
    }
    if (fulfillmentType === 'delivery' && deliveryAddress.trim().length < 8) {
      showToast('Alamat pengantaran wajib diisi minimal 8 karakter.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ order: Order }>('/api/public/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: '',
          fulfillmentType,
          deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress.trim() : '',
          paymentMethod,
          notes: '',
          items: [
            {
              productId: product.id,
              variantId: chosenVariant?.id ?? null,
              selectedAddons: chosenAddons.map((a) => a.name),
              quantity: qty,
              itemNote: note.trim(),
            },
          ],
        }),
      });
      try {
        const entry = { orderNumber: res.order.orderNumber, customerName: customerName.trim() };
        localStorage.setItem('dr_last_order', JSON.stringify(entry));
        const prevRaw = localStorage.getItem('dr_recent_orders');
        const prev = prevRaw ? JSON.parse(prevRaw) : [];
        const next = [entry, ...prev.filter((x: any) => x.orderNumber !== entry.orderNumber)].slice(0, 10);
        localStorage.setItem('dr_recent_orders', JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(`Pesanan ${res.order.orderNumber} berhasil dikirim ke dapur.`);
      onClose();
      navigate(`/orders?order=${encodeURIComponent(res.order.orderNumber)}`);
    } catch (err: any) {
      showToast(err.message || 'Gagal mengirim pesanan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={Boolean(product)}
      onClose={onClose}
      title={directMode ? 'Pesan Langsung' : product.name}
      subtitle={directMode ? product.name : product.categoryName}
      maxWidth={directMode ? 'max-w-lg' : 'max-w-3xl'}
    >
      {directMode ? (
        <form onSubmit={handleDirectOrder} className="space-y-4 animate-fade-in">
          <button
            type="button"
            onClick={() => setDirectMode(false)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827A70] hover:text-[#292521]"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke detail menu
          </button>

          <div className="rounded-2xl bg-[#F8F5EF] border border-[#EAE4DA] p-3.5 flex justify-between items-center text-sm">
            <div className="min-w-0">
              <p className="font-semibold text-[#292521] truncate">
                {qty}× {product.name}
              </p>
              {chosenVariant && <p className="text-xs text-[#827A70]">{chosenVariant.name}</p>}
              {chosenAddons.length > 0 && (
                <p className="text-xs text-[#827A70]">+ {chosenAddons.map((a) => a.name).join(', ')}</p>
              )}
            </div>
            <span className="font-bold tabular-nums text-[#292521] shrink-0">{formatRupiah(subtotal)}</span>
          </div>

          <div>
            <label htmlFor="quick-name" className="block text-xs font-semibold text-[#292521] mb-1.5">
              Atas Nama / No. Meja *
            </label>
            <input
              id="quick-name"
              required
              autoFocus
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Contoh: Nadia / Meja 04"
              className="w-full min-h-[46px] rounded-xl border border-[#EAE4DA] bg-white px-3.5 text-sm text-[#292521] focus:border-[#C66A35]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {settings.pickupEnabled && (
              <button
                type="button"
                onClick={() => setFulfillmentType('pickup')}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  fulfillmentType === 'pickup'
                    ? 'border-[#C66A35] bg-[#F6ECE3] text-[#C66A35]'
                    : 'border-[#EAE4DA] bg-white text-[#827A70]'
                }`}
              >
                Ambil / Dine-in
              </button>
            )}
            {settings.deliveryEnabled && (
              <button
                type="button"
                onClick={() => setFulfillmentType('delivery')}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  fulfillmentType === 'delivery'
                    ? 'border-[#C66A35] bg-[#F6ECE3] text-[#C66A35]'
                    : 'border-[#EAE4DA] bg-white text-[#827A70]'
                }`}
              >
                Antar (+{formatRupiah(settings.deliveryFee)})
              </button>
            )}
          </div>

          {fulfillmentType === 'delivery' && (
            <div>
              <label className="block text-xs font-semibold text-[#292521] mb-1.5">Alamat Pengantaran *</label>
              <textarea
                rows={2}
                required
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Nama jalan, nomor rumah, patokan..."
                className="w-full rounded-xl border border-[#EAE4DA] bg-white px-3.5 py-2 text-sm text-[#292521] focus:border-[#C66A35]"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {settings.codEnabled && (
              <button
                type="button"
                onClick={() => setPaymentMethod('cod')}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  paymentMethod === 'cod'
                    ? 'border-[#2E6045] bg-[#E8F2EC] text-[#2E6045]'
                    : 'border-[#EAE4DA] bg-white text-[#827A70]'
                }`}
              >
                Tunai / COD
              </button>
            )}
            {settings.qrisEnabled && (
              <button
                type="button"
                onClick={() => setPaymentMethod('qris')}
                className={`min-h-[44px] rounded-xl border text-xs font-semibold transition-colors ${
                  paymentMethod === 'qris'
                    ? 'border-[#2E6045] bg-[#E8F2EC] text-[#2E6045]'
                    : 'border-[#EAE4DA] bg-white text-[#827A70]'
                }`}
              >
                QRIS
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !settings.isOpen}
            className="w-full min-h-[48px] rounded-full bg-[#C66A35] hover:bg-[#AD5828] disabled:bg-stone-300 text-sm font-semibold text-white transition-all active:scale-[0.98]"
          >
            {submitting ? 'Mengirim pesanan...' : `Kirim Pesanan · ${formatRupiah(directTotal)}`}
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-6 animate-modal-rise">
          {/* Left: Large editorial food photo */}
          <div className="md:col-span-5">
            <div className="overflow-hidden rounded-2xl bg-[#EFEAE0] aspect-[4/3] md:aspect-[4/5] sticky top-0">
              {product.imageUrl ? (
                <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center text-[#827A70] gap-1.5">
                  <Utensils className="w-8 h-8 opacity-40" />
                  <span className="text-xs">Foto menu segera hadir</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Options & Actions */}
          <div className="md:col-span-7 space-y-4">
            <div className="space-y-1">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[#292521]">{product.name}</h3>
              </div>
              <p className="text-sm text-[#827A70] leading-relaxed">{product.description}</p>
              <p className="pt-1 text-xl font-bold text-[#C66A35] tabular-nums">
                {formatRupiah(product.price)}
              </p>
            </div>

            {product.variants.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-[#827A70] mb-2">Pilihan Varian</h4>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => {
                    const selected = v.id === variantId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setVariantId(v.id ?? null)}
                        className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-medium transition-all duration-200 ${
                          selected
                            ? 'border-[#C66A35] bg-[#C66A35] text-white shadow-xs'
                            : 'border-[#EAE4DA] bg-white text-[#292521] hover:border-[#C66A35]'
                        }`}
                      >
                        <span>{v.name}</span>
                        {v.priceDelta !== 0 && (
                          <span className={`tabular-nums text-[11px] ${selected ? 'text-white/90' : 'text-[#827A70]'}`}>
                            {v.priceDelta > 0 ? `+${formatRupiah(v.priceDelta)}` : formatRupiah(v.priceDelta)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {product.addons.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wide text-[#827A70] mb-2">Topping / Add-on (Opsional)</h4>
                <div className="grid grid-cols-1 gap-1.5">
                  {product.addons.map((a) => {
                    const checked = selectedAddonNames.includes(a.name);
                    return (
                      <label
                        key={a.name}
                        className={`flex min-h-[42px] cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2 text-xs sm:text-sm transition-colors ${
                          checked
                            ? 'border-[#C66A35] bg-[#F6ECE3] text-[#292521] font-medium'
                            : 'border-[#EAE4DA] bg-white text-[#292521] hover:border-[#D8CFC2]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAddon(a.name)}
                            className="h-4 w-4 accent-[#C66A35]"
                          />
                          {a.name}
                        </span>
                        <span className="tabular-nums text-xs text-[#827A70]">+{formatRupiah(a.price)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="item-note" className="block text-xs font-bold uppercase tracking-wide text-[#827A70] mb-1.5">
                Catatan Khusus (Opsional)
              </label>
              <input
                id="item-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: tanpa gula, less ice..."
                className="w-full min-h-[42px] rounded-xl border border-[#EAE4DA] bg-white px-3.5 text-sm text-[#292521] placeholder:text-[#827A70] focus:border-[#C66A35]"
              />
            </div>

            <div className="space-y-2.5 pt-3 border-t border-[#EAE4DA]">
              <div className="flex items-center gap-3">
                <div className="flex items-center rounded-full border border-[#EAE4DA] bg-[#F8F5EF]">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    aria-label="Kurangi jumlah"
                    className="flex h-11 w-10 items-center justify-center text-[#292521] hover:bg-[#EFEAE0] rounded-l-full"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span key={qty} className="w-7 text-center text-sm font-semibold tabular-nums animate-cart-pop">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(product.stockQty > 0 ? product.stockQty : 99, q + 1))}
                    aria-label="Tambah jumlah"
                    className="flex h-11 w-10 items-center justify-center text-[#292521] hover:bg-[#EFEAE0] rounded-r-full"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="flex flex-1 min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#C66A35] hover:bg-[#AD5828] px-4 text-sm font-semibold text-white transition-all active:scale-[0.98]"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span className="tabular-nums">Tambah ke Keranjang · {formatRupiah(subtotal)}</span>
                </button>
              </div>

              {settings.isOpen && (
                <button
                  type="button"
                  onClick={() => setDirectMode(true)}
                  className="w-full min-h-[36px] text-center text-xs font-semibold text-[#C66A35] hover:underline"
                >
                  Atau pesan langsung tanpa menunggu keranjang →
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
