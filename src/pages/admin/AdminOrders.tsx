import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Search, Eye, CheckCircle2, ClipboardList, Flame, PackageCheck, Bell, BellOff } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { formatRupiah, formatDateTime, ORDER_STATUS_META, PAYMENT_STATUS_META } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { useRealtime } from '../../lib/realtime';
import { Badge, EmptyState, LoadingSpinner, Modal } from '../../components/ui';
import type { Order, OrderStatus, PaymentStatus } from '../../types';

const STATUS_OPTIONS: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
  'on_delivery',
  'completed',
  'cancelled',
];

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const tones = [
      { freq: 880, start: 0, dur: 0.14 },
      { freq: 1174.66, start: 0.14, dur: 0.24 },
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, now + t.start);
      gain.gain.setValueAtTime(0.001, now + t.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + t.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
    }
  } catch {
    // Browser may block autoplay before first click
  }
}

export function AdminOrders() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [refCode, setRefCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('dr_order_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const seenIdsRef = useRef<Set<number> | null>(null);
  const inFlightRef = useRef(false);
  const soundOnRef = useRef(soundOn);
  soundOnRef.current = soundOn;

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    try {
      localStorage.setItem('dr_order_sound', next ? 'on' : 'off');
    } catch {
      // ignore
    }
    if (next) {
      playOrderChime();
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  };

  const load = useCallback(async (silent = false) => {
    if (silent && inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '50' });
      if (statusFilter !== 'all') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiFetch<{ orders: Order[] }>(`/api/admin/orders?${qs.toString()}`);

      if (seenIdsRef.current !== null && statusFilter === 'all' && !search.trim()) {
        const incoming = res.orders.filter((o) => !seenIdsRef.current!.has(o.id) && o.status === 'pending');
        if (incoming.length > 0) {
          if (soundOnRef.current) playOrderChime();
          const latest = incoming[0];
          const msg =
            incoming.length === 1
              ? `${latest.orderNumber} — ${latest.customerName} (${formatRupiah(latest.totalAmount)})`
              : `${incoming.length} pesanan baru menunggu diproses.`;
          showToast(incoming.length === 1 ? `Pesanan baru masuk! ${msg}` : `${incoming.length} pesanan baru masuk!`);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('Pesanan Baru Masuk!', {
                body: msg,
                tag: `order-${latest.id}`,
              });
            } catch {
              // ignore browser notification restriction
            }
          }
        }
      }
      if (statusFilter === 'all' && !search.trim()) {
        seenIdsRef.current = new Set(res.orders.map((o) => o.id));
      }

      setOrders(res.orders);
      setSelected((prev) => {
        if (!prev) return null;
        return res.orders.find((o) => o.id === prev.id) || prev;
      });
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, [statusFilter, search, showToast]);

  useEffect(() => {
    load(false);
  }, [load]);

  useRealtime(['order:created', 'order:updated', 'payment:updated'], () => {
    load(true);
  });

  const changeStatus = async (orderId: number, status: OrderStatus) => {
    if (status === 'cancelled' && cancelReason.trim().length < 3) {
      showToast('Masukkan alasan pembatalan minimal 3 karakter.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ order: Order }>(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, cancellationReason: cancelReason }),
      });
      if (selected?.id === orderId) setSelected(res.order);
      setCancelReason('');
      if (status === 'completed') {
        showToast(`Pesanan selesai! ${formatRupiah(res.order.totalAmount)} otomatis masuk sebagai pemasukan.`);
      } else {
        showToast(`Status pesanan diubah ke ${ORDER_STATUS_META[status].label}.`);
      }
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const changePayment = async (orderId: number, status: PaymentStatus) => {
    setBusy(true);
    try {
      const res = await apiFetch<{ order: Order }>(`/api/admin/orders/${orderId}/payment`, {
        method: 'PATCH',
        body: JSON.stringify({ status, referenceCode: refCode }),
      });
      setSelected(res.order);
      setRefCode('');
      showToast(`Pembayaran diperbarui: ${PAYMENT_STATUS_META[status].label}.`);
      load();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  // Clear one-click quick action button per order stage
  const renderQuickAction = (o: Order) => {
    if (o.status === 'pending' || o.status === 'confirmed') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            changeStatus(o.id, 'preparing');
          }}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-orange-600 hover:bg-orange-700 px-3 text-xs font-semibold text-white"
        >
          <Flame className="w-3.5 h-3.5" /> Proses
        </button>
      );
    }
    if (o.status === 'preparing') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            changeStatus(o.id, 'ready');
          }}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-teal-700 hover:bg-teal-800 px-3 text-xs font-semibold text-white"
        >
          <PackageCheck className="w-3.5 h-3.5" /> Siap
        </button>
      );
    }
    if (o.status === 'ready' || o.status === 'on_delivery') {
      return (
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            changeStatus(o.id, 'completed');
          }}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 text-xs font-semibold text-white"
        >
          <CheckCircle2 className="w-3.5 h-3.5" /> Selesai
        </button>
      );
    }
    return null;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#171B22]">Manajemen Pesanan</h1>
          <p className="text-xs sm:text-sm text-[#5A6472]">
            Klik <strong>Proses</strong>, <strong>Siap</strong>, atau <strong>Selesai</strong>. Pesanan baru dicek otomatis setiap <strong>5 detik</strong> tanpa perlu refresh.
          </p>
        </div>
        <button
          type="button"
          onClick={toggleSound}
          className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
            soundOn
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
        >
          {soundOn ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
          {soundOn ? 'Bel Pesanan: Aktif' : 'Bel Pesanan: Senyap'}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari atas nama pemesan atau nomor pesanan..."
            className="w-full min-h-[44px] rounded-xl border border-[#E2E5EA] bg-white pl-10 pr-4 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-[44px] rounded-xl border border-[#E2E5EA] bg-white px-3.5 text-sm"
        >
          <option value="all">Semua Status</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_META[s].label}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Tidak ada pesanan"
          description="Pesanan pelanggan akan muncul secara real-time di sini."
        />
      ) : (
        <>
          {/* Mobile cards with direct Proses / Siap / Selesai buttons */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {orders.map((o) => (
              <div
                key={o.id}
                onClick={() => setSelected(o)}
                className="rounded-2xl border border-[#E2E5EA] bg-white p-4 space-y-3 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#171B22] truncate">{o.customerName}</p>
                    <p className="text-[11px] text-[#5A6472] tabular-nums">{o.orderNumber} · {formatDateTime(o.createdAt)}</p>
                  </div>
                  <Badge className={ORDER_STATUS_META[o.status].className}>
                    {ORDER_STATUS_META[o.status].label}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-1.5">
                    {o.payment && (
                      <Badge className={PAYMENT_STATUS_META[o.payment.status].className}>
                        {o.payment.method.toUpperCase()} · {PAYMENT_STATUS_META[o.payment.status].label}
                      </Badge>
                    )}
                  </div>
                  <span className="font-bold text-sm tabular-nums">{formatRupiah(o.totalAmount)}</span>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  {renderQuickAction(o)}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(o);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold hover:bg-slate-50"
                  >
                    <Eye className="w-3.5 h-3.5" /> Detail
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table with direct Proses / Siap / Selesai buttons */}
          <div className="hidden md:block rounded-2xl border border-[#E2E5EA] bg-white overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs font-semibold text-[#5A6472] border-b border-[#E2E5EA]">
                <tr>
                  <th className="px-4 py-3">Atas Nama</th>
                  <th className="px-4 py-3">Pesanan</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Pembayaran</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Aksi Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#171B22]">{o.customerName}</p>
                      {o.customerPhone && <p className="text-[11px] text-[#5A6472]">{o.customerPhone}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium tabular-nums text-xs">{o.orderNumber}</p>
                      <p className="text-[11px] text-[#5A6472]">{formatDateTime(o.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600 text-xs">{o.fulfillmentType}</td>
                    <td className="px-4 py-3">
                      {o.payment && (
                        <Badge className={PAYMENT_STATUS_META[o.payment.status].className}>
                          {o.payment.method.toUpperCase()} · {PAYMENT_STATUS_META[o.payment.status].label}
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={ORDER_STATUS_META[o.status].className}>
                        {ORDER_STATUS_META[o.status].label}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">{formatRupiah(o.totalAmount)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {renderQuickAction(o)}
                        <button
                          type="button"
                          onClick={() => setSelected(o)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold hover:bg-slate-100"
                        >
                          <Eye className="w-3.5 h-3.5" /> Detail
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Order Detail & Operations Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Atas Nama: ${selected.customerName}` : ''}
        subtitle={selected ? `${selected.orderNumber}${selected.customerPhone ? ` · ${selected.customerPhone}` : ''}` : ''}
        maxWidth="max-w-2xl"
      >
        {selected && (
          <div className="space-y-5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
              <p><strong>Tipe Pesanan:</strong> <span className="capitalize">{selected.fulfillmentType}</span></p>
              {selected.deliveryAddress && <p><strong>Alamat:</strong> {selected.deliveryAddress}</p>}
              {selected.notes && <p><strong>Catatan:</strong> {selected.notes}</p>}
              <p><strong>Waktu:</strong> {formatDateTime(selected.createdAt)}</p>
            </div>

            {/* Order Items */}
            <div className="divide-y divide-slate-100 border rounded-xl border-slate-200 px-3.5">
              {selected.items.map((it) => (
                <div key={it.id} className="py-2.5 flex justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{it.quantity}× {it.productName}</p>
                    {it.variantName && <p className="text-slate-500">{it.variantName}</p>}
                    {it.addons.length > 0 && <p className="text-slate-500">+ {it.addons.map((a) => a.name).join(', ')}</p>}
                    {it.itemNote && <p className="italic text-slate-500">Catatan: {it.itemNote}</p>}
                  </div>
                  <span className="tabular-nums font-semibold">{formatRupiah(it.lineTotal)}</span>
                </div>
              ))}
              <div className="py-2.5 flex justify-between text-sm font-bold">
                <span>Total Bayar</span>
                <span className="tabular-nums text-[#B8421F]">{formatRupiah(selected.totalAmount)}</span>
              </div>
            </div>

            {/* Payment Verification */}
            {selected.payment && (
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-slate-700">
                    Pembayaran {selected.payment.method.toUpperCase()}
                  </span>
                  <Badge className={PAYMENT_STATUS_META[selected.payment.status].className}>
                    {PAYMENT_STATUS_META[selected.payment.status].label}
                  </Badge>
                </div>
                {selected.payment.proofUrl && (
                  <a href={selected.payment.proofUrl} target="_blank" rel="noreferrer" className="block">
                    <img
                      src={selected.payment.proofUrl}
                      alt="Bukti QRIS"
                      className="max-h-48 w-full object-contain rounded-lg border bg-white"
                    />
                  </a>
                )}
                <div className="flex flex-wrap gap-2">
                  <input
                    value={refCode}
                    onChange={(e) => setRefCode(e.target.value)}
                    placeholder="Kode referensi (opsional)"
                    className="flex-1 min-w-[160px] min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy || selected.payment.status === 'paid'}
                    onClick={() => changePayment(selected.id, 'paid')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 px-3.5 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Tandai Lunas
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => changePayment(selected.id, 'rejected')}
                    className="min-h-[38px] rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Tolak
                  </button>
                </div>
              </div>
            )}

            {/* Status Transitions */}
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <h3 className="text-xs font-bold uppercase text-slate-700">Ubah Status Pesanan</h3>
              <p className="text-[11px] text-slate-500">
                Memilih <strong>Selesai</strong> akan otomatis menandai pembayaran <strong>Lunas</strong> dan memasukkannya ke <strong>Pemasukan</strong>.
              </p>
              <div className="flex flex-wrap gap-2">
                {(['pending', 'confirmed', 'preparing', 'ready', 'on_delivery', 'completed'] as OrderStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busy || selected.status === 'cancelled' || selected.status === st}
                    onClick={() => changeStatus(selected.id, st)}
                    className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      selected.status === st
                        ? 'bg-[#B8421F] border-[#B8421F] text-white'
                        : st === 'completed'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40'
                    }`}
                  >
                    {ORDER_STATUS_META[st].label}
                  </button>
                ))}
              </div>

              {selected.status !== 'cancelled' && (
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Alasan pembatalan (stok akan dikembalikan otomatis)..."
                    className="flex-1 min-h-[40px] rounded-lg border border-red-200 px-3 text-xs"
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => changeStatus(selected.id, 'cancelled')}
                    className="min-h-[40px] rounded-lg bg-red-700 hover:bg-red-800 px-4 text-xs font-semibold text-white shrink-0"
                  >
                    Batalkan Pesanan
                  </button>
                </div>
              )}
              {selected.status === 'cancelled' && (
                <p className="text-xs text-red-700">Alasan batal: {selected.cancellationReason}</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
