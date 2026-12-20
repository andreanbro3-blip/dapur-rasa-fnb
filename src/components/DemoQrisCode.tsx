import React from 'react';
import { QrCode, AlertTriangle } from 'lucide-react';
import { formatRupiah } from '../lib/format';

export function QrisDisplayCard({
  merchantName,
  qrisImageUrl,
  amount,
}: {
  merchantName: string;
  qrisImageUrl: string | null;
  amount: number;
}) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4 text-center">
      <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500 mb-2">
        <QrCode className="w-4 h-4 text-[#B8421F]" />
        Pembayaran QRIS
      </div>
      <p className="text-sm font-semibold text-stone-900">{merchantName}</p>
      <p className="text-xl font-bold text-[#B8421F] tabular-nums mt-1">{formatRupiah(amount)}</p>

      <div className="mt-4 flex justify-center">
        {qrisImageUrl ? (
          <img
            src={qrisImageUrl}
            alt="Kode QRIS Toko"
            className="w-56 h-56 rounded-xl border border-stone-200 object-contain bg-white p-2"
          />
        ) : (
          <div className="w-56 h-56 rounded-xl border-2 border-dashed border-stone-300 bg-stone-50 flex flex-col items-center justify-center p-4">
            <QrCode className="w-24 h-24 text-stone-300 mb-2" strokeWidth={1.25} />
            <p className="text-xs font-semibold text-stone-700">Placeholder QRIS Demo</p>
            <p className="text-[11px] text-stone-500 mt-1">
              Unggah gambar QRIS resmi Anda melalui Admin → Pengaturan.
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-left text-xs text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>
          Verifikasi QRIS dilakukan secara manual oleh admin setelah Anda mengunggah bukti transfer. Belum terhubung ke payment gateway otomatis.
        </span>
      </div>
    </div>
  );
}
