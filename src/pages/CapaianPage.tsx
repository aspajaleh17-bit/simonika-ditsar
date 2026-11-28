import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, Search } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MONTHS_ID } from '../shared/types';

export interface CapaianRow {
  no: number;
  id: string;
  code: string;
  name: string;
  sasaranCode: string;
  sasaranName: string;
  subditId: string;
  subditName: string;
  subditShortName: string;
  unit: string;
  calculationType: string;
  direction: string;
  formulaDescription: string;
  annualMethod: string;
  frequencyCode: string;
  combinedGroupCode: string | null;
  annualTarget: number;
  targetBulanan: number | null;
  targetStatus: string;
  realisasiBulanan: number | null;
  persentaseCapaian: number | null;
  statusCapaian: string;
  isReportingMonth: boolean;
  milestoneStatus: string | null;
  milestoneTitle: string | null;
  statusDataDukung: string;
  isDocLate: boolean;
  statusVerifikasi: string;
  realizationId: string | null;
  history12: Array<{
    month: number;
    target: number | null;
    realisasi: number | null;
    capaian: number | null;
    status: string;
    workflowStatus: string;
  }>;
}

export function CapaianPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, subdits, selectedYear, selectedMonth } = useAuth();
  const [subditFilter, setSubditFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [rows, setRows] = useState<CapaianRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ rows: CapaianRow[] }>(
      `/capaian?year=${selectedYear}&month=${selectedMonth}&subditId=${encodeURIComponent(
        subditFilter
      )}&status=${encodeURIComponent(statusFilter)}&q=${encodeURIComponent(search)}`
    )
      .then((res) => {
        if (active) {
          setRows(res.rows);
          setPage(1);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMonth, subditFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const pagedRows = rows.slice((page - 1) * pageSize, page * pageSize);

  const getStripColor = (status: string) => {
    if (status === 'ON_TRACK') return 'bg-emerald-500';
    if (status === 'DI_BAWAH') return 'bg-red-500';
    if (status === 'MELEBIHI') return 'bg-amber-500';
    return 'bg-slate-200';
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Capaian Kinerja Indikator Kinerja Kegiatan (IKK)
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Tabel pemantauan target, realisasi, status rentang 90–110%, dan strip historis 12 bulan untuk periode{' '}
          <span className="font-medium text-slate-800">
            {MONTHS_ID[selectedMonth - 1]} {selectedYear}
          </span>
          .
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode atau nama IKK..."
            aria-label="Cari kode atau nama IKK"
            className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        {user?.role !== 'PIC_SUBDIT' && (
          <select
            value={subditFilter}
            onChange={(e) => setSubditFilter(e.target.value)}
            aria-label="Filter subdit"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            <option value="ALL">Semua Unit Kerja</option>
            {subdits.map((s) => (
              <option key={s.id} value={s.id}>
                {s.shortName}
              </option>
            ))}
          </select>
        )}

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter status capaian"
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
        >
          <option value="ALL">Semua Status</option>
          <option value="ON_TRACK">On Track (90–110%)</option>
          <option value="DI_BAWAH">Di Bawah (&lt;90%)</option>
          <option value="MELEBIHI">Melebihi (&gt;110%)</option>
          <option value="KOSONG">Kosong / Non-Periode</option>
        </select>
      </div>

      {/* Data Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-1 py-2.5 font-semibold">No.</th>
                <th className="px-1 py-2.5 font-semibold">Unit / Sasaran</th>
                <th className="px-1 py-2.5 font-semibold">Kode</th>
                <th className="px-1 py-2.5 font-semibold min-w-[130px]">Nama IKK</th>
                <th className="px-1 py-2.5 font-semibold">Sat.</th>
                <th className="px-1 py-2.5 font-semibold text-right whitespace-nowrap">Tgt Thn</th>
                <th className="px-1 py-2.5 font-semibold text-right whitespace-nowrap">Tgt Bln</th>
                <th className="px-1 py-2.5 font-semibold text-right">Real.</th>
                <th className="px-1 py-2.5 font-semibold text-right">Capaian</th>
                <th className="px-1 py-2.5 font-semibold">Status</th>
                <th className="px-1 py-2.5 font-semibold whitespace-nowrap">Data Dukung</th>
                <th className="px-1 py-2.5 font-semibold">Verifikasi</th>
                <th className="px-1 py-2.5 font-semibold whitespace-nowrap">12 Bln</th>
                <th className="px-1 py-2.5 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={14} className="px-4 py-8 text-center text-slate-500">
                    Memuat data capaian kinerja...
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada indikator yang cocok dengan kriteria pencarian.
                  </td>
                </tr>
              ) : (
                pagedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-1 py-2.5 font-mono tabular-nums text-slate-500">{row.no}</td>
                    <td className="px-1 py-2.5 max-w-[92px]">
                      <div className="font-medium text-slate-800 truncate">{row.subditShortName}</div>
                      <div className="text-[10px] text-slate-500">{row.sasaranCode}</div>
                    </td>
                    <td className="px-1 py-2.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {row.code}
                    </td>
                    <td className="px-1 py-2.5 min-w-[130px] max-w-[170px]">
                      <div className="font-medium text-slate-900 leading-snug line-clamp-2">{row.name}</div>
                      {!row.isReportingMonth && (
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          Non-bulanan ({row.frequencyCode.replaceAll('_', ' ')})
                        </div>
                      )}
                    </td>
                    <td className="px-1 py-2.5 max-w-[48px] truncate text-slate-700" title={row.unit}>
                      {row.unit}
                    </td>
                    <td className="px-1 py-2.5 text-right font-mono tabular-nums">
                      {row.annualTarget}
                    </td>
                    <td className="px-1 py-2.5 text-right font-mono tabular-nums">
                      {row.isReportingMonth ? (row.targetBulanan ?? '-') : '-'}
                    </td>
                    <td className="px-1 py-2.5 text-right font-mono tabular-nums">
                      {row.isReportingMonth ? (row.realisasiBulanan ?? '-') : '-'}
                    </td>
                    <td className="px-1 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {row.isReportingMonth && row.persentaseCapaian !== null
                        ? `${row.persentaseCapaian}%`
                        : '-'}
                    </td>
                    <td className="px-1 py-2.5">
                      {row.isReportingMonth ? (
                        <StatusBadge status={row.statusCapaian} />
                      ) : (
                        <StatusBadge status={row.milestoneStatus ?? 'BELUM_JATUH_TEMPO'} />
                      )}
                    </td>
                    <td className="px-1 py-2.5">
                      <StatusBadge status={row.statusDataDukung} />
                    </td>
                    <td className="px-1 py-2.5">
                      <StatusBadge status={row.statusVerifikasi} />
                    </td>
                    <td className="px-1 py-2.5">
                      <div
                        className="flex items-center gap-[1.5px]"
                        title="Riwayat status Januari–Desember"
                      >
                        {row.history12.map((h) => (
                          <span
                            key={h.month}
                            title={`${MONTHS_ID[h.month - 1]}: ${
                              h.capaian !== null ? `${h.capaian}%` : 'Kosong'
                            }`}
                            className={`h-3 w-1 rounded-[1px] ${getStripColor(h.status)}`}
                          />
                        ))}
                      </div>
                    </td>
                    <td className="px-1 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/capaian/${row.id}`)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>Detail</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <div>
            Menampilkan {pagedRows.length} dari {rows.length} baris pelaporan IKK
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Sebelumnya</span>
            </button>
            <span className="font-mono tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
