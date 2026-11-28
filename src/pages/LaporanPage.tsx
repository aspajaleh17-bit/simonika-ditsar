import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { exportFormalExcel, exportFormalPdf, type ExportColumn } from '../lib/export';
import { MONTHS_ID } from '../shared/types';
import type { CapaianRow } from './CapaianPage';

const REPORT_TYPES = [
  { code: 'BULANAN', label: '1. Laporan Capaian Kinerja Bulanan' },
  { code: 'TAHUNAN', label: '2. Rekap Capaian Kinerja Tahunan' },
  { code: 'PER_SUBDIT', label: '3. Rekap Capaian per Subdit' },
  { code: 'DATA_DUKUNG', label: '4. Laporan Kelengkapan Data Dukung' },
  { code: 'IKK_BERISIKO', label: '5. Laporan IKK Berisiko' },
  { code: 'TINDAK_LANJUT', label: '6. Laporan Tindak Lanjut' },
  { code: 'KEPATUHAN', label: '7. Laporan Kepatuhan' },
  { code: 'RIWAYAT_VERIFIKASI', label: '8. Riwayat Verifikasi' },
] as const;

export function LaporanPage() {
  const { user, subdits, selectedYear, selectedMonth } = useAuth();
  const [reportType, setReportType] = useState('BULANAN');
  const [subditFilter, setSubditFilter] = useState('ALL');
  const [data, setData] = useState<{
    monthLabel: string;
    approvedRows: CapaianRow[];
    documents: Array<Record<string, unknown>>;
    followUps: Array<Record<string, unknown>>;
    verifications: Array<Record<string, unknown>>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<typeof data>(
      `/reports/data?reportType=${reportType}&year=${selectedYear}&month=${selectedMonth}&subditId=${encodeURIComponent(
        subditFilter
      )}`
    )
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportType, selectedYear, selectedMonth, subditFilter]);

  const currentReportLabel =
    REPORT_TYPES.find((r) => r.code === reportType)?.label ?? 'Laporan Kinerja';

  const getExportSpec = (): { columns: ExportColumn[]; rows: Array<Record<string, unknown>> } => {
    if (!data) return { columns: [], rows: [] };

    if (reportType === 'DATA_DUKUNG' || reportType === 'KEPATUHAN') {
      return {
        columns: [
          { header: 'Nama Dokumen', key: 'document_name' },
          { header: 'Unit Kerja', key: 'subdit_name' },
          { header: 'Tenggat', key: 'due_date' },
          { header: 'Status', key: 'status' },
          { header: 'Versi', key: 'version' },
        ],
        rows: data.documents,
      };
    }

    if (reportType === 'TINDAK_LANJUT') {
      return {
        columns: [
          { header: 'Kode IKK', key: 'indicator_code' },
          { header: 'Unit Kerja', key: 'subdit_name' },
          { header: 'Kategori Penyebab', key: 'cause_category' },
          { header: 'Aksi Spesifik', key: 'specific_action' },
          { header: 'PIC', key: 'pic_name' },
          { header: 'Tenggat', key: 'due_date' },
          { header: 'Status', key: 'status' },
        ],
        rows: data.followUps,
      };
    }

    if (reportType === 'RIWAYAT_VERIFIKASI') {
      return {
        columns: [
          { header: 'Waktu', key: 'created_at' },
          { header: 'Tipe Objek', key: 'entity_type' },
          { header: 'Keputusan', key: 'action' },
          { header: 'Verifikator', key: 'actor_name' },
          { header: 'Catatan', key: 'notes' },
        ],
        rows: data.verifications,
      };
    }

    const sourceRows =
      reportType === 'IKK_BERISIKO'
        ? data.approvedRows.filter(
            (r) => r.statusCapaian === 'DI_BAWAH' || r.statusCapaian === 'MELEBIHI'
          )
        : data.approvedRows;

    return {
      columns: [
        { header: 'Kode IKK', key: 'code' },
        { header: 'Nama IKK', key: 'name' },
        { header: 'Unit Kerja', key: 'subditShortName' },
        { header: 'Satuan', key: 'unit' },
        { header: 'Target Bln', key: 'targetBulanan' },
        { header: 'Realisasi (Disetujui)', key: 'realisasiBulanan' },
        { header: 'Capaian (%)', key: 'persentaseCapaian' },
        { header: 'Status', key: 'statusCapaian' },
      ],
      rows: sourceRows as unknown as Array<Record<string, unknown>>,
    };
  };

  const spec = getExportSpec();

  const handleExportExcel = () => {
    exportFormalExcel({
      title: currentReportLabel,
      year: selectedYear,
      month: selectedMonth,
      monthLabel: MONTHS_ID[selectedMonth - 1],
      columns: spec.columns,
      rows: spec.rows,
      filePrefix: `SIMONIKA_DITSAR_${reportType}`,
    });
  };

  const handleExportPdf = () => {
    exportFormalPdf({
      title: currentReportLabel,
      subtitle: 'Direktorat Sarana Perkeretaapian — Direktorat Jenderal Perkeretaapian',
      year: selectedYear,
      month: selectedMonth,
      monthLabel: MONTHS_ID[selectedMonth - 1],
      columns: spec.columns,
      rows: spec.rows,
      filePrefix: `SIMONIKA_DITSAR_${reportType}`,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Laporan Resmi Capaian Kinerja
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Laporan final hanya memuat data realisasi berstatus <span className="font-semibold text-emerald-700">DISETUJUI</span>. Nama berkas ekspor mencantumkan tahun dan bulan.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || spec.rows.length === 0}
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-700 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            disabled={loading || spec.rows.length === 0}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            <span>Ekspor PDF Resmi</span>
          </button>
        </div>
      </div>

      {/* Selectors */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-slate-500" />
          <label htmlFor="report-type-select" className="text-xs font-medium text-slate-700">
            Jenis Laporan:
          </label>
          <select
            id="report-type-select"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {user?.role !== 'PIC_SUBDIT' && (
          <select
            value={subditFilter}
            onChange={(e) => setSubditFilter(e.target.value)}
            aria-label="Filter subdit laporan"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="ALL">Seluruh Direktorat (6 Unit)</option>
            {subdits.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortName}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Formal Preview Sheet */}
      <section className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="border-b-2 border-[#0B1F3A] pb-3">
          <div className="text-[11px] font-bold tracking-wide text-slate-700">
            KEMENTERIAN PERHUBUNGAN REPUBLIK INDONESIA
          </div>
          <div className="text-xs font-bold text-[#0B1F3A]">
            DIREKTORAT JENDERAL PERKERETAAPIAN — DIREKTORAT SARANA PERKERETAAPIAN
          </div>
          <div className="mt-2 font-display text-base font-bold text-slate-900">
            {currentReportLabel}
          </div>
          <div className="text-xs text-slate-600">
            Periode Pelaporan: {MONTHS_ID[selectedMonth - 1]} {selectedYear}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                {spec.columns.map((c) => (
                  <th key={c.key} className="px-3 py-2.5 font-semibold">
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={spec.columns.length || 5} className="px-4 py-8 text-center text-slate-500">
                    Menyusun pratinjau laporan...
                  </td>
                </tr>
              ) : spec.rows.length === 0 ? (
                <tr>
                  <td colSpan={spec.columns.length || 5} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada data yang memenuhi kriteria laporan pada periode ini.
                  </td>
                </tr>
              ) : (
                spec.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {spec.columns.map((c) => {
                      const val = row[c.key];
                      if (c.key === 'statusCapaian' || c.key === 'status') {
                        return (
                          <td key={c.key} className="px-3 py-2.5">
                            <StatusBadge status={String(val ?? 'KOSONG')} />
                          </td>
                        );
                      }
                      return (
                        <td key={c.key} className="px-3 py-2.5 text-slate-800">
                          {val === null || val === undefined ? '-' : String(val)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
