import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  CheckCircle2,
  Clock,
  Upload,
  XCircle,
  ClipboardList,
  RefreshCw,
  User,
  UtensilsCrossed,
  MessageCircle,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatDateTime, ORDER_STATUS_META, PAYMENT_STATUS_META, buildWhatsAppUrl } from '../../lib/format';
import { useStore } from '../../contexts/StoreContext';
import { useToast } from '../../contexts/ToastContext';
import { useRealtime } from '../../lib/realtime';
import { Badge, EmptyState, LoadingSpinner } from '../../components/ui';
import { QrisDisplayCard } from '../../components/DemoQrisCode';
import type { Order, OrderStatus } from '../../types';

const FLOW_STEPS: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'ready', 'on_delivery', 'completed'];

const STATUS_BANNER: Record<OrderStatus, { title: string; desc: string; cls: string }> = {
  pending: {
    title: 'Menunggu Konfirmasi Dapur',
    desc: 'Pesanan Anda sudah masuk ke sistem admin dan akan segera dikonfirmasi.',
    cls: 'bg-amber-50 border-amber-200 text-amber-900',
  },
  confirmed: {
    title: 'Pesanan Dikonfirmasi',
    desc: 'Pesanan diterima oleh admin dan masuk antrean persiapan dapur.',
    cls: 'bg-sky-50 border-sky-200 text-sky-900',
  },
  preparing: {
    title: 'Sedang Diproses di Dapur',
    desc: 'Tim dapur sedang memasak dan menyiapkan pesanan Anda.',
    cls: 'bg-orange-50 border-orange-200 text-orange-900',
  },
  ready: {
    title: 'Pesanan Siap',
    desc: 'Pesanan sudah selesai disiapkan — siap diambil atau diserahkan ke kurir.',
    cls: 'bg-teal-50 border-teal-200 text-teal-900',
  },
  on_delivery: {
    title: 'Sedang Diantar',
    desc: 'Kurir sedang dalam perjalanan menuju alamat pengantaran Anda.',
    cls: 'bg-blue-50 border-blue-200 text-blue-900',
  },
  completed: {
    title: 'Pesanan Selesai',
    desc: 'Terima kasih telah memesan! Transaksi telah tercatat selesai.',
    cls: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  },
  cancelled: {
    title: 'Pesanan Dibatalkan',
    desc: 'Pesanan ini telah dibatalkan oleh pengelola.',
    cls: 'bg-red-50 border-red-200 text-red-900',
  },
};

export function OrdersPage() {
  const { settings } = useStore();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [queryInput, setQueryInput] = useState(searchParams.get('order') || searchParams.get('q') || '');
  const [trackedOrder, setTrackedOrder] = useState<Order | null>(null);
  const [ordersList, setOrdersList] = useState<Order[]>([]);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);

  const trackOrder = useCallback(async (ordNum: string) => {
    if (!ordNum.trim()) return;
    setLoadingTrack(true);
    try {
      const res = await apiFetch<{ order: Order }>(
        `/api/public/orders/track/${encodeURIComponent(ordNum.trim().toUpperCase())}`
      );
      setTrackedOrder(res.order);
    } catch (err: any) {
      showToast(err.message || 'Pesanan tidak ditemukan.', 'error');
      setTrackedOrder(null);
    } finally {
      setLoadingTrack(false);
    }
  }, [showToast]);

  const searchOrders = useCallback(async (q: string) => {
    const clean = q.trim();
    if (clean.length < 2) {
      showToast('Masukkan minimal 2 karakter atas nama atau nomor pesanan.', 'error');
      return;
    }
    setLoadingList(true);
    try {
      const res = await apiFetch<{ orders: Order[] }>(
        `/api/public/orders/history?q=${encodeURIComponent(clean)}`
      );
      setOrdersList(res.orders);
      if (res.orders.length > 0) {
        setTrackedOrder(res.orders[0]);
      } else {
        setTrackedOrder(null);
        showToast(`Tidak ditemukan pesanan dengan pencarian "${clean}".`, 'info');
      }
    } catch (err: any) {
      showToast(err.message || 'Gagal mencari pesanan.', 'error');
    } finally {
      setLoadingList(false);
    }
  }, [showToast]);

  const loadRecentDeviceOrders = useCallback(async () => {
    try {
      const raw = localStorage.getItem('dr_recent_orders');
      const saved: { orderNumber: string }[] = raw ? JSON.parse(raw) : [];
      if (!saved.length) return;
      setLoadingList(true);
      const results = await Promise.allSettled(
        saved.slice(0, 6).map((s) =>
          apiFetch<{ order: Order }>(`/api/public/orders/track/${encodeURIComponent(s.orderNumber)}`)
        )
      );
      const found = results
        .filter((r): r is PromiseFulfilledResult<{ order: Order }> => r.status === 'fulfilled')
        .map((r) => r.value.order);
      setOrdersList(found);
      if (found.length > 0 && !searchParams.get('order')) {
        setTrackedOrder(found[0]);
      }
    } catch {
      // ignore
    } finally {
      setLoadingList(false);
    }
  }, [searchParams]);

  useEffect(() => {
    const qOrder = searchParams.get('order');
    const qName = searchParams.get('q');
    if (qOrder) {
      setQueryInput(qOrder);
      trackOrder(qOrder);
      loadRecentDeviceOrders();
    } else if (qName) {
      setQueryInput(qName);
      searchOrders(qName);
    } else {
      loadRecentDeviceOrders();
    }
  }, [searchParams, trackOrder, searchOrders, loadRecentDeviceOrders]);

  // Live update straight from Admin Panel (Diproses / Siap / Diantar / Selesai)
  useRealtime(
    ['order:updated', 'payment:updated'],
    (_type, evt) => {
      const ordNum = evt?.payload?.orderNumber;
      if (trackedOrder && (!ordNum || ordNum === trackedOrder.orderNumber)) {
        trackOrder(trackedOrder.orderNumber);
        showToast('Status pesanan diperbarui oleh dapur!', 'info');
      }
      if (queryInput.trim().length >= 2 && !queryInput.toUpperCase().startsWith('DR-')) {
        searchOrders(queryInput);
      } else {
        loadRecentDeviceOrders();
      }
    },
    { orderNumber: trackedOrder?.orderNumber }
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = queryInput.trim();
    if (!val) return;
    if (val.toUpperCase().startsWith('DR-')) {
      setSearchParams({ order: val.toUpperCase() });
    } else {
      setSearchParams({ q: val });
    }
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !trackedOrder) return;
    setUploadingProof(true);
    try {
      const form = new FormData();
      form.append('proof', file);
      const res = await apiFetch<{ order: Order }>(
        `/api/public/orders/${encodeURIComponent(trackedOrder.orderNumber)}/payment-proof`,
        { method: 'POST', body: form }
      );
      setTrackedOrder(res.order);
      showToast('Bukti pembayaran berhasil diunggah. Menunggu verifikasi admin.');
    } catch (err: any) {
      showToast(err.message || 'Gagal mengunggah bukti.', 'error');
    } finally {
      setUploadingProof(false);
    }
  };

  const banner = trackedOrder ? STATUS_BANNER[trackedOrder.status] : null;
  const waConfirmUrl = trackedOrder
    ? buildWhatsAppUrl(
        settings.phone,
        `Halo ${settings.storeName}, saya ingin konfirmasi/tanya status pesanan ${trackedOrder.orderNumber} atas nama ${trackedOrder.customerName} (${formatRupiah(trackedOrder.totalAmount)}).`
      )
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1A17]">
            Status & Riwayat Pesanan
          </h1>
          <p className="text-sm text-[#615750] mt-1">
            Cari pesanan berdasarkan <strong>atas nama</strong> atau <strong>nomor pesanan</strong>. Status diperbarui langsung oleh tim dapur.
          </p>
        </div>
        <Link
          to="/menu"
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#E7DFD2] bg-white px-4 text-xs font-semibold text-[#1F1A17] hover:border-[#B8421F] shrink-0"
        >
          <UtensilsCrossed className="w-3.5 h-3.5 text-[#B8421F]" />
          Pesan Lagi
        </Link>
      </div>

      {/* Professional Single Search Bar (Atas Nama or Nomor Pesanan) */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-[#E7DFD2] bg-white p-3.5 sm:p-4 flex flex-col sm:flex-row gap-2.5 shadow-2xs"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Cari atas nama (mis. Budi) atau nomor pesanan (DR-...)"
            className="w-full min-h-[46px] rounded-xl border border-stone-300 pl-10 pr-4 text-sm focus:border-[#B8421F]"
          />
        </div>
        <button
          type="submit"
          className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#B8421F] hover:bg-[#963417] px-6 text-sm font-semibold text-white transition-colors shrink-0"
        >
          Cari Pesanan
        </button>
      </form>

      {/* Active Tracked Order Card */}
      {loadingTrack ? (
        <LoadingSpinner label="Memuat status pesanan..." />
      ) : trackedOrder ? (
        <div className="rounded-2xl border border-[#E7DFD2] bg-white p-4 sm:p-6 space-y-6 shadow-2xs">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7DFD2] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-medium text-[#615750]">
                <User className="w-3.5 h-3.5 text-[#B8421F]" />
                <span>Atas Nama</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#1F1A17] leading-tight">
                {trackedOrder.customerName}
              </h2>
              <p className="text-xs text-[#615750] tabular-nums">
                No. Pesanan: <strong className="text-[#1F1A17]">{trackedOrder.orderNumber}</strong> · {formatDateTime(trackedOrder.createdAt)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={ORDER_STATUS_META[trackedOrder.status].className}>
                {ORDER_STATUS_META[trackedOrder.status].label}
              </Badge>
              {trackedOrder.payment && (
                <Badge className={PAYMENT_STATUS_META[trackedOrder.payment.status].className}>
                  {trackedOrder.payment.method.toUpperCase()} · {PAYMENT_STATUS_META[trackedOrder.payment.status].label}
                </Badge>
              )}
              <button
                type="button"
                onClick={() => trackOrder(trackedOrder.orderNumber)}
                aria-label="Muat ulang status"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 hover:bg-stone-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Live Status Banner */}
          {banner && (
            <div className={`rounded-xl border px-4 py-3 text-sm ${banner.cls}`}>
              <p className="font-semibold">{banner.title}</p>
              <p className="text-xs mt-0.5 opacity-90">
                {trackedOrder.status === 'cancelled' && trackedOrder.cancellationReason
                  ? `Alasan: ${trackedOrder.cancellationReason}`
                  : banner.desc}
              </p>
            </div>
          )}

          {/* Progress Stepper */}
          {trackedOrder.status !== 'cancelled' && (
            <div className="overflow-x-auto no-scrollbar pb-1">
              <div className="flex items-center justify-between min-w-[520px] gap-2">
                {FLOW_STEPS.map((st, idx) => {
                  const currentStep = ORDER_STATUS_META[trackedOrder.status].step;
                  const done = idx <= currentStep;
                  return (
                    <div key={st} className="flex-1 flex flex-col items-center text-center relative">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-bold z-10 transition-colors ${
                          done
                            ? 'bg-[#2E6045] border-[#2E6045] text-white'
                            : 'bg-white border-stone-300 text-stone-400'
                        }`}
                      >
                        {done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                      </div>
                      <span className={`mt-1.5 text-[11px] font-medium ${done ? 'text-[#1F1A17]' : 'text-stone-400'}`}>
                        {ORDER_STATUS_META[st].label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* QRIS Upload Section */}
          {trackedOrder.payment?.method === 'qris' && trackedOrder.status !== 'cancelled' && trackedOrder.payment.status !== 'paid' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start pt-2">
              <QrisDisplayCard
                merchantName={settings.qrisMerchantName}
                qrisImageUrl={settings.qrisImageUrl}
                amount={trackedOrder.totalAmount}
              />
              <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-[#1F1A17]">Bukti Pembayaran QRIS</h3>
                {trackedOrder.payment.proofUrl ? (
                  <div className="space-y-2">
                    <img
                      src={trackedOrder.payment.proofUrl}
                      alt="Bukti pembayaran QRIS"
                      className="w-full max-h-56 object-contain rounded-xl border border-stone-200 bg-white"
                    />
                    <p className="text-xs text-[#615750]">
                      Status: <strong>{PAYMENT_STATUS_META[trackedOrder.payment.status].label}</strong>
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#615750]">
                    Setelah transfer sesuai nominal, unggah bukti pembayaran agar admin segera memproses pesanan Anda.
                  </p>
                )}

                <label className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1F1A17] hover:bg-[#332B26] px-4 text-sm font-semibold text-white transition-colors">
                  <Upload className="w-4 h-4" />
                  {uploadingProof
                    ? 'Mengunggah...'
                    : trackedOrder.payment.proofUrl
                    ? 'Ganti Bukti Pembayaran'
                    : 'Unggah Bukti Pembayaran'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleProofUpload}
                    disabled={uploadingProof}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Items & Total */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-[#E7DFD2] pt-4 text-sm">
            <div className="space-y-1.5 text-[#615750]">
              <h3 className="font-semibold text-[#1F1A17] mb-2">Ringkasan Pesanan</h3>
              <p>Atas Nama: <strong className="text-[#1F1A17]">{trackedOrder.customerName}</strong></p>
              {trackedOrder.customerPhone && <p>Kontak: {trackedOrder.customerPhone}</p>}
              <p>Pengambilan: <span className="capitalize font-medium text-[#1F1A17]">{trackedOrder.fulfillmentType}</span></p>
              {trackedOrder.deliveryAddress && <p>Alamat: {trackedOrder.deliveryAddress}</p>}
              {trackedOrder.notes && <p>Catatan: {trackedOrder.notes}</p>}
              {trackedOrder.status !== 'completed' && trackedOrder.status !== 'cancelled' && (
                <p className="flex items-center gap-1.5 pt-1 text-xs text-[#615750]">
                  <Clock className="w-3.5 h-3.5 text-[#C66A35] shrink-0" />
                  <span>
                    Estimasi {trackedOrder.fulfillmentType === 'delivery' ? 'antar' : 'siap diambil'}:{' '}
                    <strong className="text-[#1F1A17]">
                      {trackedOrder.fulfillmentType === 'delivery' ? '±25–45 menit' : '±15–25 menit'}
                    </strong>
                  </span>
                </p>
              )}
              {waConfirmUrl && (
                <div className="pt-2">
                  <a
                    href={waConfirmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#2E6045]/30 bg-[#E8F2EC]/70 hover:bg-[#E8F2EC] px-4 text-xs font-semibold text-[#2E6045] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Konfirmasi / Tanya via WhatsApp
                  </a>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-[#1F1A17]">Rincian Menu</h3>
              <div className="divide-y divide-stone-100">
                {trackedOrder.items.map((it) => (
                  <div key={it.id} className="py-1.5 flex justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-[#1F1A17]">{it.quantity}× {it.productName}</span>
                      {it.variantName && <span className="block text-stone-500">{it.variantName}</span>}
                      {it.addons.length > 0 && (
                        <span className="block text-stone-500">+ {it.addons.map((a) => a.name).join(', ')}</span>
                      )}
                    </div>
                    <span className="tabular-nums font-medium">{formatRupiah(it.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-stone-200 pt-2 space-y-1 text-xs">
                <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatRupiah(trackedOrder.subtotalAmount)}</span></div>
                {trackedOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-[#2E6045]"><span>Diskon</span><span className="tabular-nums">-{formatRupiah(trackedOrder.discountAmount)}</span></div>
                )}
                <div className="flex justify-between"><span>Ongkir</span><span className="tabular-nums">{formatRupiah(trackedOrder.deliveryFee)}</span></div>
                <div className="flex justify-between text-sm font-bold text-[#1F1A17] pt-1">
                  <span>Total</span>
                  <span className="tabular-nums text-[#B8421F]">{formatRupiah(trackedOrder.totalAmount)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Recent / Matching Orders List */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold text-[#1F1A17]">Daftar Pesanan</h2>
        {loadingList ? (
          <LoadingSpinner />
        ) : ordersList.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="Belum ada pesanan ditampilkan"
            description="Pesanan yang Anda buat di perangkat ini akan muncul otomatis di sini, atau cari berdasarkan atas nama di kolom atas."
            action={
              <Link
                to="/menu"
                className="inline-flex min-h-[42px] items-center rounded-xl bg-[#B8421F] px-5 text-sm font-semibold text-white"
              >
                Lihat Menu
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ordersList.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => {
                  setTrackedOrder(ord);
                  setSearchParams({ order: ord.orderNumber });
                }}
                className={`flex flex-col rounded-2xl border bg-white p-4 text-left transition-colors ${
                  trackedOrder?.orderNumber === ord.orderNumber
                    ? 'border-[#B8421F] ring-1 ring-[#B8421F]/25'
                    : 'border-[#E7DFD2] hover:border-[#B8421F]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[#1F1A17] truncate">{ord.customerName}</p>
                    <p className="text-[11px] text-[#615750] tabular-nums">{ord.orderNumber}</p>
                  </div>
                  <Badge className={ORDER_STATUS_META[ord.status].className}>
                    {ORDER_STATUS_META[ord.status].label}
                  </Badge>
                </div>
                <p className="text-xs text-[#615750] mt-2 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {formatDateTime(ord.createdAt)}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs pt-2 border-t border-stone-100">
                  <span className="text-stone-600">{ord.items.length} jenis menu</span>
                  <span className="font-bold text-[#1F1A17] tabular-nums">{formatRupiah(ord.totalAmount)}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
