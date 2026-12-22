import type { OrderStatus, PaymentStatus } from '../types';

export function formatRupiah(value: number | null | undefined): string {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatCompactRupiah(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}M`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}jt`;
  if (abs >= 1_000) return `${Math.round(value / 1_000)}rb`;
  return String(value);
}

export function formatDateTime(ts: string | null | undefined): string {
  if (!ts) return '-';
  const normalized = ts.includes('T') ? ts : `${ts.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return ts;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const d = new Date(`${dateStr}T00:00:00`);
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(d);
  }
  return dateStr;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; className: string; step: number }
> = {
  pending: { label: 'Menunggu', className: 'bg-amber-50 text-amber-800 border-amber-200', step: 0 },
  confirmed: { label: 'Dikonfirmasi', className: 'bg-sky-50 text-sky-800 border-sky-200', step: 1 },
  preparing: { label: 'Diproses', className: 'bg-orange-50 text-orange-800 border-orange-200', step: 2 },
  ready: { label: 'Siap', className: 'bg-teal-50 text-teal-800 border-teal-200', step: 3 },
  on_delivery: { label: 'Diantar', className: 'bg-blue-50 text-blue-800 border-blue-200', step: 4 },
  completed: { label: 'Selesai', className: 'bg-emerald-50 text-emerald-800 border-emerald-200', step: 5 },
  cancelled: { label: 'Dibatalkan', className: 'bg-red-50 text-red-800 border-red-200', step: -1 },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; className: string }
> = {
  unpaid: { label: 'Belum Dibayar', className: 'bg-stone-100 text-stone-700 border-stone-200' },
  awaiting_verification: { label: 'Verifikasi QRIS', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  paid: { label: 'Lunas', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Ditolak', className: 'bg-red-50 text-red-800 border-red-200' },
  refunded: { label: 'Refund', className: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  ingredients: 'Bahan Baku',
  utilities: 'Listrik, Air & Gas',
  salary: 'Gaji & Upah',
  rent: 'Sewa Tempat',
  packaging: 'Kemasan',
  marketing: 'Pemasaran',
  maintenance: 'Perawatan Alat',
  other: 'Lainnya',
};

export const MOVEMENT_TYPE_LABELS: Record<string, { label: string; className: string }> = {
  stock_in: { label: 'Stok Masuk', className: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  stock_out: { label: 'Stok Keluar', className: 'bg-red-50 text-red-800 border-red-200' },
  adjustment: { label: 'Penyesuaian', className: 'bg-blue-50 text-blue-800 border-blue-200' },
  sale: { label: 'Penjualan', className: 'bg-amber-50 text-amber-800 border-amber-200' },
  cancellation_restock: { label: 'Batal (Restok)', className: 'bg-teal-50 text-teal-800 border-teal-200' },
};

export function buildWhatsAppUrl(phone: string | null | undefined, message: string): string | null {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  const normalized = digits.startsWith('0')
    ? `62${digits.slice(1)}`
    : digits.startsWith('62')
    ? digits
    : `62${digits}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
