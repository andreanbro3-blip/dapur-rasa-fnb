import ExcelJS from 'exceljs';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatRupiah, EXPENSE_CATEGORY_LABELS } from './format';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const REPORT_TITLES: Record<string, string> = {
  daily: 'Laporan Penjualan Harian',
  weekly: 'Laporan Penjualan Mingguan',
  monthly: 'Laporan Penjualan Bulanan',
  yearly: 'Laporan Penjualan Tahunan',
  stock: 'Laporan Stok Produk',
  products: 'Laporan Performa Produk',
  finance: 'Laporan Keuangan & Laba Rugi',
};

export async function exportReportToExcel(report: any) {
  const wb = new ExcelJS.Workbook();
  wb.creator = report.storeName || 'Dapur Rasa';
  wb.created = new Date();

  const title = REPORT_TITLES[report.type] || 'Laporan Bisnis';
  const period = `${report.dateRange.startDate} s/d ${report.dateRange.endDate}`;
  const ws = wb.addWorksheet(title.slice(0, 30));

  ws.mergeCells('A1:G1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `${report.storeName} — ${title}`;
  titleCell.font = { size: 14, bold: true, color: { argb: 'FF101824' } };

  ws.mergeCells('A2:G2');
  ws.getCell('A2').value = `Periode: ${period} | Diekspor: ${new Date().toLocaleString('id-ID')}`;
  ws.getCell('A2').font = { size: 10, color: { argb: 'FF5A6472' } };

  ws.addRow([]);

  if (report.type === 'stock') {
    const header = ws.addRow(['SKU', 'Nama Produk', 'Kategori', 'Stok', 'Batas Minimum', 'Nilai Modal', 'Status']);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }));

    for (const r of report.rows || []) {
      ws.addRow([r.sku || '-', r.name, r.category_name, r.stock_qty, r.low_stock_threshold, r.stock_value, r.stock_status]);
    }
    ws.getColumn(6).numFmt = '#,##0';
  } else if (report.type === 'products') {
    const header = ws.addRow(['SKU', 'Produk', 'Kategori', 'Qty Terjual', 'Pendapatan', 'HPP', 'Laba Kotor', 'Kontribusi (%)']);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }));

    for (const r of report.rows || []) {
      ws.addRow([r.sku || '-', r.productName, r.categoryName, r.qtySold, r.revenue, r.cogs, r.profit, r.contributionPct]);
    }
    [5, 6, 7].forEach((idx) => (ws.getColumn(idx).numFmt = '#,##0'));
  } else if (report.type === 'finance') {
    const s = report.summary;
    const summaryHeader = ws.addRow(['Komponen Laba Rugi', 'Nominal (IDR)']);
    summaryHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    summaryHeader.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }));

    ws.addRow(['Total Pendapatan (termasuk ongkir)', s.revenue]);
    ws.addRow(['Penjualan Produk Bersih (setelah diskon)', s.netProductSales]);
    ws.addRow(['Harga Pokok Penjualan (HPP)', s.cogs]);
    ws.addRow(['Laba Kotor (Gross Profit)', s.grossProfit]);
    ws.addRow(['Pengeluaran Operasional', s.expenses]);
    ws.addRow(['Laba Bersih (Net Profit)', s.netProfit]);
    ws.addRow([]);

    const expHeader = ws.addRow(['Tanggal', 'Nama Pengeluaran', 'Kategori', 'Nominal (IDR)', 'Keterangan']);
    expHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    expHeader.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF101824' } }));
    for (const e of report.expenses || []) {
      ws.addRow([e.expense_date, e.title, EXPENSE_CATEGORY_LABELS[e.category] || e.category, e.amount, e.description || '-']);
    }
    ws.getColumn(2).numFmt = '#,##0';
    ws.getColumn(4).numFmt = '#,##0';
  } else {
    const header = ws.addRow(['Periode', 'Jumlah Order', 'Omzet (IDR)', 'HPP (IDR)', 'Laba Kotor (IDR)', 'Pengeluaran (IDR)', 'Laba Bersih (IDR)']);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } }));
    for (const r of report.rows || []) {
      ws.addRow([r.bucket, r.orders, r.revenue, r.cogs, r.grossProfit, r.expenses, r.netProfit]);
    }
    [3, 4, 5, 6, 7].forEach((idx) => (ws.getColumn(idx).numFmt = '#,##0'));
  }

  ws.columns.forEach((col) => {
    col.width = 20;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `${report.type}-report-${report.dateRange.startDate}.xlsx`);
}

export function exportReportToPDF(report: any) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const title = REPORT_TITLES[report.type] || 'Laporan Bisnis';
  const period = `${report.dateRange.startDate} s/d ${report.dateRange.endDate}`;

  doc.setFontSize(16);
  doc.setTextColor(16, 24, 36);
  doc.text(`${report.storeName} — ${title}`, 40, 44);

  doc.setFontSize(10);
  doc.setTextColor(90, 100, 114);
  doc.text(`Periode: ${period}   |   Diekspor: ${new Date().toLocaleString('id-ID')}`, 40, 62);

  if (report.type === 'stock') {
    autoTable(doc, {
      startY: 82,
      head: [['SKU', 'Produk', 'Kategori', 'Stok', 'Min', 'Nilai Modal', 'Status']],
      body: (report.rows || []).map((r: any) => [
        r.sku || '-',
        r.name,
        r.category_name,
        r.stock_qty,
        r.low_stock_threshold,
        formatRupiah(r.stock_value),
        r.stock_status,
      ]),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 9 },
    });
  } else if (report.type === 'products') {
    autoTable(doc, {
      startY: 82,
      head: [['SKU', 'Produk', 'Kategori', 'Qty', 'Pendapatan', 'HPP', 'Laba Kotor', 'Kontribusi']],
      body: (report.rows || []).map((r: any) => [
        r.sku || '-',
        r.productName,
        r.categoryName,
        r.qtySold,
        formatRupiah(r.revenue),
        formatRupiah(r.cogs),
        formatRupiah(r.profit),
        `${r.contributionPct}%`,
      ]),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 9 },
    });
  } else if (report.type === 'finance') {
    const s = report.summary;
    autoTable(doc, {
      startY: 82,
      head: [['Komponen Laba Rugi', 'Nominal']],
      body: [
        ['Total Pendapatan (termasuk ongkir)', formatRupiah(s.revenue)],
        ['Penjualan Produk Bersih (setelah diskon)', formatRupiah(s.netProductSales)],
        ['Harga Pokok Penjualan (HPP)', formatRupiah(s.cogs)],
        ['Laba Kotor (Gross Profit)', formatRupiah(s.grossProfit)],
        ['Pengeluaran Operasional', formatRupiah(s.expenses)],
        ['Laba Bersih (Net Profit)', formatRupiah(s.netProfit)],
      ],
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 10 },
    });

    const nextY = (doc as any).lastAutoTable.finalY + 24;
    doc.setFontSize(12);
    doc.setTextColor(16, 24, 36);
    doc.text('Rincian Pengeluaran Operasional', 40, nextY);
    autoTable(doc, {
      startY: nextY + 10,
      head: [['Tanggal', 'Pengeluaran', 'Kategori', 'Nominal', 'Keterangan']],
      body: (report.expenses || []).map((e: any) => [
        e.expense_date,
        e.title,
        EXPENSE_CATEGORY_LABELS[e.category] || e.category,
        formatRupiah(e.amount),
        e.description || '-',
      ]),
      headStyles: { fillColor: [16, 24, 36] },
      styles: { fontSize: 9 },
    });
  } else {
    autoTable(doc, {
      startY: 82,
      head: [['Periode', 'Order', 'Omzet', 'HPP', 'Laba Kotor', 'Pengeluaran', 'Laba Bersih']],
      body: (report.rows || []).map((r: any) => [
        r.bucket,
        r.orders,
        formatRupiah(r.revenue),
        formatRupiah(r.cogs),
        formatRupiah(r.grossProfit),
        formatRupiah(r.expenses),
        formatRupiah(r.netProfit),
      ]),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 9 },
    });
  }

  doc.save(`${report.type}-report-${report.dateRange.startDate}.pdf`);
}
