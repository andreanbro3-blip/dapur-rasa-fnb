import React, { useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';

export function Badge({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${className}`}
    >
      {children}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`relative w-full ${maxWidth} max-h-[92vh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white shadow-xl border border-stone-200 animate-fade-in`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 px-5 py-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-semibold text-stone-900 leading-tight">{title}</h2>
            {subtitle && <p className="text-xs sm:text-sm text-stone-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 flex-1 pb-safe">{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-white/70 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-stone-100 text-stone-500">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-sm font-semibold text-stone-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-stone-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingSpinner({ label = 'Memuat data...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-14 text-stone-500">
      <Loader2 className="w-6 h-6 animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-3 animate-pulse">
      <div className="aspect-square w-full rounded-xl bg-stone-200/80 mb-3" />
      <div className="h-4 w-3/4 rounded bg-stone-200/80 mb-2" />
      <div className="h-3 w-full rounded bg-stone-200/60 mb-1.5" />
      <div className="h-4 w-1/3 rounded bg-stone-200/80 mt-3" />
    </div>
  );
}

export function DateRangeFilter({
  value,
  from,
  to,
  onChange,
  accent = 'owner',
}: {
  value: string;
  from: string;
  to: string;
  onChange: (next: { range: string; from?: string; to?: string }) => void;
  accent?: 'owner' | 'admin';
}) {
  const presets = [
    { id: 'today', label: 'Hari ini' },
    { id: 'yesterday', label: 'Kemarin' },
    { id: '7d', label: '7 Hari' },
    { id: '30d', label: '30 Hari' },
    { id: 'month', label: 'Bulan ini' },
    { id: 'year', label: 'Tahun ini' },
    { id: 'custom', label: 'Kustom' },
  ];

  const activeCls =
    accent === 'owner'
      ? 'bg-[#0F766E] text-white border-[#0F766E]'
      : 'bg-[#B8421F] text-white border-[#B8421F]';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {presets.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange({ range: p.id, from, to })}
            className={`min-h-[38px] rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              value === p.id
                ? activeCls
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {value === 'custom' && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => onChange({ range: 'custom', from: e.target.value, to })}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800"
          />
          <span className="text-xs text-slate-500">s/d</span>
          <input
            type="date"
            value={to}
            onChange={(e) => onChange({ range: 'custom', from, to: e.target.value })}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800"
          />
        </div>
      )}
    </div>
  );
}
