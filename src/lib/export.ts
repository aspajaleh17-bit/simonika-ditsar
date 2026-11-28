import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export interface ExportColumn {
  header: string;
  key: string;
}

export function exportFormalExcel(params: {
  title: string;
  year: number;
  month: number;
  monthLabel: string;
  columns: ExportColumn[];
  rows: Array<Record<string, unknown>>;
  filePrefix: string;
}): void {
  const { title, year, month, monthLabel, columns, rows, filePrefix } = params;
  const headerRows = [
    ['KEMENTERIAN PERHUBUNGAN REPUBLIK INDONESIA'],
    ['DIREKTORAT JENDERAL PERKERETAAPIAN — DIREKTORAT SARANA PERKERETAAPIAN'],
    [title.toUpperCase()],
    [`Periode: ${monthLabel} ${year} | Dicetak: ${new Date().toLocaleString('id-ID')}`],
    [],
    columns.map((c) => c.header),
  ];

  const dataRows = rows.map((row) =>
    columns.map((c) => {
      const v = row[c.key];
      return v === null || v === undefined ? '-' : String(v);
    })
  );

  const worksheet = XLSX.utils.aoa_to_sheet([...headerRows, ...dataRows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Laporan Kinerja');

  const mm = String(month).padStart(2, '0');
  const fileName = `${filePrefix}_${year}_${mm}.xlsx`;
  XLSX.writeFile(workbook, fileName);
}

export function exportFormalPdf(params: {
  title: string;
  subtitle: string;
  year: number;
  month: number;
  monthLabel: string;
  columns: ExportColumn[];
  rows: Array<Record<string, unknown>>;
  filePrefix: string;
}): void {
  const { title, subtitle, year, month, monthLabel, columns, rows, filePrefix } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('KEMENTERIAN PERHUBUNGAN REPUBLIK INDONESIA', 14, 14);
  doc.setFontSize(9);
  doc.text('DIREKTORAT JENDERAL PERKERETAAPIAN', 14, 19);
  doc.text('DIREKTORAT SARANA PERKERETAAPIAN', 14, 24);

  doc.setDrawColor(15, 41, 74);
  doc.setLineWidth(0.6);
  doc.line(14, 27, 283, 27);

  doc.setFontSize(12);
  doc.text(title, 14, 34);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${subtitle} · Periode: ${monthLabel} ${year}`, 14, 40);

  autoTable(doc, {
    startY: 45,
    head: [columns.map((c) => c.header)],
    body: rows.map((row) =>
      columns.map((c) => {
        const v = row[c.key];
        return v === null || v === undefined ? '-' : String(v);
      })
    ),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [11, 31, 58], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
  if (finalY < 175) {
    doc.setFontSize(8);
    doc.text(
      'Catatan: Laporan capaian kinerja final hanya memuat data realisasi berstatus DISETUJUI.',
      14,
      finalY + 8
    );
    doc.text(`Jakarta, ${new Date().toLocaleDateString('id-ID')}`, 225, finalY + 14);
    doc.text('Direktorat Sarana Perkeretaapian', 225, finalY + 30);
  }

  const mm = String(month).padStart(2, '0');
  doc.save(`${filePrefix}_${year}_${mm}.pdf`);
}
