import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bike, Store, Banknote, QrCode, ShoppingBag, Tag, ShieldCheck, Clock, MessageCircle } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { useAuth } from '../../contexts/AuthContext';
import { useStore } from '../../contexts/StoreContext';
import { useToast } from '../../contexts/ToastContext';
import { apiFetch } from '../../lib/api';
import { formatRupiah, buildWhatsAppUrl } from '../../lib/format';
import { EmptyState } from '../../components/ui';
import type { Order } from '../../types';

export function CheckoutPage() {
  const { items, subtotal, clearCart } = useCart();
  const { user } = useAuth();
  const { settings } = useStore();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const initialPromo = (location.state as any)?.promoCode || '';

  const [customerName, setCustomerName] = useState(user?.fullName || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>(
    settings.deliveryEnabled ? 'delivery' : 'pickup'
  );
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'qris'>(
    settings.qrisEnabled ? 'qris' : 'cod'
  );
  const [promoCode, setPromoCode] = useState(initialPromo);
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-12">
        <EmptyState
          icon={ShoppingBag}
          title="Belum ada produk untuk di-checkout"
          description="Tambahkan menu ke keranjang terlebih dahulu."
          action={
            <Link
              to="/menu"
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#B8421F] px-5 text-sm font-semibold text-white"
            >
              Pilih Menu
            </Link>
          }
        />
      </div>
    );
  }

  const net = Math.max(0, subtotal - promoDiscount);
  const deliveryFee =
    fulfillmentType === 'delivery'
      ? settings.freeDeliveryMin > 0 && net >= settings.freeDeliveryMin
        ? 0
        : settings.deliveryFee
      : 0;
  const totalAmount = net + deliveryFee;
  const etaText = fulfillmentType === 'delivery' ? '±25–45 menit' : '±15–25 menit';
  const waHelpUrl = buildWhatsAppUrl(
    settings.phone,
    `Halo ${settings.storeName}, saya ingin bertanya mengenai pesanan saya (${items.length} jenis menu, estimasi total ${formatRupiah(totalAmount)}).`
  );

  const verifyPromo = async () => {
    if (!promoCode.trim()) {
      setPromoDiscount(0);
      return;
    }
    try {
      const res = await apiFetch<{ discountAmount: number; code: string }>('/api/public/promotions/validate', {
        method: 'POST',
        body: JSON.stringify({ code: promoCode.trim(), subtotal }),
      });
      setPromoDiscount(res.discountAmount);
      showToast(`Kode ${res.code} aktif! Hemat ${formatRupiah(res.discountAmount)}.`);
    } catch (err: any) {
      setPromoDiscount(0);
      showToast(err.message, 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || customerName.trim().length < 2) {
      showToast('Atas nama pemesan wajib diisi.', 'error');
      return;
    }
    if (fulfillmentType === 'delivery' && deliveryAddress.trim().length < 8) {
      showToast('Alamat pengantaran wajib diisi dengan lengkap.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        fulfillmentType,
        deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress.trim() : '',
        paymentMethod,
        promoCode: promoCode.trim(),
        notes: notes.trim(),
        items: items.map((it) => ({
          productId: it.productId,
          variantId: it.variantId,
          selectedAddons: it.selectedAddons.map((a) => a.name),
          quantity: it.quantity,
          itemNote: it.itemNote,
        })),
      };

      const res = await apiFetch<{ order: Order }>('/api/public/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      // Remember recent orders on this device so customer can monitor status live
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

      clearCart();
      showToast(`Pesanan ${res.order.orderNumber} berhasil dibuat atas nama ${customerName.trim()}!`);
      navigate(`/orders?order=${encodeURIComponent(res.order.orderNumber)}`);
    } catch (err: any) {
      showToast(err.message || 'Gagal membuat pesanan.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1A17] mb-1">
        Checkout Pesanan
      </h1>
      <p className="text-sm text-[#615750] mb-6">
        Isi detail pengantaran dan pilih metode pembayaran.
      </p>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          {/* Contact Details */}
          <section className="rounded-2xl border border-[#E7DFD2] bg-white p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1F1A17]">1. Identitas Pemesan</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="cust-name" className="block text-xs font-semibold text-stone-700 mb-1">
                  Atas Nama *
                </label>
                <input
                  id="cust-name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso / Meja 04"
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 text-sm focus:border-[#B8421F]"
                />
              </div>
              <div>
                <label htmlFor="cust-phone" className="block text-xs font-semibold text-stone-700 mb-1">
                  No. Telepon / Kontak (Opsional)
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  inputMode="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Untuk info pengantaran (opsional)"
                  className="w-full min-h-[46px] rounded-xl border border-stone-300 px-3.5 text-sm focus:border-[#B8421F]"
                />
              </div>
            </div>
          </section>

          {/* Fulfillment */}
          <section className="rounded-2xl border border-[#E7DFD2] bg-white p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1F1A17]">2. Metode Pengambilan</h2>
            <div className="grid grid-cols-2 gap-3">
              {settings.deliveryEnabled && (
                <button
                  type="button"
                  onClick={() => setFulfillmentType('delivery')}
                  className={`flex min-h-[58px] items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    fulfillmentType === 'delivery'
                      ? 'border-[#B8421F] bg-[#FBECE6]/60 text-[#1F1A17]'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  <Bike className="w-5 h-5 text-[#B8421F] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">Antar (Delivery)</p>
                    <p className="text-[11px] text-stone-500">
                      {settings.freeDeliveryMin > 0 ? `Gratis ≥ ${formatRupiah(settings.freeDeliveryMin)}` : formatRupiah(settings.deliveryFee)}
                    </p>
                  </div>
                </button>
              )}
              {settings.pickupEnabled && (
                <button
                  type="button"
                  onClick={() => setFulfillmentType('pickup')}
                  className={`flex min-h-[58px] items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    fulfillmentType === 'pickup'
                      ? 'border-[#B8421F] bg-[#FBECE6]/60 text-[#1F1A17]'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  <Store className="w-5 h-5 text-[#B8421F] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">Ambil di Gerai</p>
                    <p className="text-[11px] text-stone-500">Gratis biaya kirim</p>
                  </div>
                </button>
              )}
            </div>

            {fulfillmentType === 'delivery' ? (
              <div>
                <label htmlFor="cust-address" className="block text-xs font-semibold text-stone-700 mb-1">
                  Alamat Lengkap Pengantaran *
                </label>
                <textarea
                  id="cust-address"
                  rows={3}
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Nama jalan, nomor rumah, RT/RW, patokan lokasi..."
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#B8421F]"
                />
              </div>
            ) : (
              <div className="rounded-xl bg-[#F2ECE2] p-3 text-xs text-[#615750]">
                Ambil di: <strong className="text-[#1F1A17]">{settings.address}</strong> ({settings.openHours})
              </div>
            )}

            <div>
              <label htmlFor="order-notes" className="block text-xs font-semibold text-stone-700 mb-1">
                Catatan Pesanan (Opsional)
              </label>
              <input
                id="order-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: minta sendok, bel di samping pagar..."
                className="w-full min-h-[44px] rounded-xl border border-stone-300 px-3.5 text-sm focus:border-[#B8421F]"
              />
            </div>
          </section>

          {/* Payment */}
          <section className="rounded-2xl border border-[#E7DFD2] bg-white p-4 sm:p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1F1A17]">3. Metode Pembayaran</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {settings.qrisEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('qris')}
                  className={`flex min-h-[60px] items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    paymentMethod === 'qris'
                      ? 'border-[#B8421F] bg-[#FBECE6]/60 text-[#1F1A17]'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  <QrCode className="w-5 h-5 text-[#B8421F] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">QRIS (Upload Bukti)</p>
                    <p className="text-[11px] text-stone-500">Diverifikasi manual oleh admin</p>
                  </div>
                </button>
              )}
              {settings.codEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`flex min-h-[60px] items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    paymentMethod === 'cod'
                      ? 'border-[#B8421F] bg-[#FBECE6]/60 text-[#1F1A17]'
                      : 'border-stone-200 bg-white text-stone-600'
                  }`}
                >
                  <Banknote className="w-5 h-5 text-[#2E6045] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">COD (Bayar Tunai)</p>
                    <p className="text-[11px] text-stone-500">Bayar saat pesanan diterima</p>
                  </div>
                </button>
              )}
            </div>
            {paymentMethod === 'qris' && (
              <p className="text-xs text-[#615750] rounded-xl bg-stone-50 border border-stone-200 p-3">
                Setelah menekan <strong>Konfirmasi Pesanan</strong>, kode QRIS dan tombol unggah bukti pembayaran akan muncul di halaman pelacakan pesanan.
              </p>
            )}
          </section>
        </div>

        {/* Summary */}
        <div>
          <div className="rounded-2xl border border-[#E7DFD2] bg-white p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
            <h2 className="text-base font-semibold text-[#1F1A17]">Ringkasan Pesanan</h2>
            <div className="max-h-56 overflow-y-auto divide-y divide-stone-100 pr-1">
              {items.map((it) => {
                const addonTotal = it.selectedAddons.reduce((a, b) => a + b.price, 0);
                const line = (it.basePrice + it.variantPriceDelta + addonTotal) * it.quantity;
                return (
                  <div key={it.key} className="py-2 flex justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1F1A17] truncate">
                        {it.quantity}× {it.name}
                      </p>
                      {it.variantName && <p className="text-stone-500 truncate">{it.variantName}</p>}
                    </div>
                    <span className="tabular-nums font-medium shrink-0">{formatRupiah(line)}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="Kode promo"
                  className="w-full min-h-[40px] rounded-xl border border-stone-300 pl-8 pr-2 text-xs uppercase"
                />
              </div>
              <button
                type="button"
                onClick={verifyPromo}
                className="min-h-[40px] rounded-xl border border-stone-300 px-3 text-xs font-semibold hover:bg-stone-100"
              >
                Terapkan
              </button>
            </div>

            <div className="space-y-2 border-t border-[#E7DFD2] pt-3 text-sm">
              <div className="flex justify-between text-[#615750]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatRupiah(subtotal)}</span>
              </div>
              {promoDiscount > 0 && (
                <div className="flex justify-between text-[#2E6045]">
                  <span>Diskon ({promoCode})</span>
                  <span className="tabular-nums">-{formatRupiah(promoDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#615750]">
                <span>Ongkir</span>
                <span className="tabular-nums">{deliveryFee === 0 ? 'Gratis' : formatRupiah(deliveryFee)}</span>
              </div>
              <div className="flex justify-between border-t border-[#E7DFD2] pt-3 text-base font-bold">
                <span>Total Bayar</span>
                <span className="tabular-nums text-[#B8421F]">{formatRupiah(totalAmount)}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F8F5EF] border border-[#EAE4DA] px-3 py-2.5 flex items-center gap-2 text-xs text-[#615750]">
              <Clock className="w-4 h-4 text-[#C66A35] shrink-0" />
              <span>
                Estimasi {fulfillmentType === 'delivery' ? 'tiba' : 'siap diambil'}:{' '}
                <strong className="text-[#1F1A17]">{etaText}</strong> setelah dikonfirmasi dapur.
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || !settings.isOpen}
              className="w-full min-h-[48px] rounded-xl bg-[#B8421F] hover:bg-[#963417] disabled:bg-stone-300 text-sm font-semibold text-white transition-colors"
            >
              {submitting ? 'Memproses Pesanan...' : !settings.isOpen ? 'Toko Sedang Tutup' : 'Konfirmasi Pesanan'}
            </button>

            {waHelpUrl && (
              <a
                href={waHelpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#2E6045]/30 bg-[#E8F2EC]/70 hover:bg-[#E8F2EC] text-xs font-semibold text-[#2E6045] transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Tanya Pesanan via WhatsApp (Opsional)
              </a>
            )}

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#615750]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#2E6045]" />
              Harga & stok divalidasi langsung oleh server
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
