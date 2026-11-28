import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ExternalLink, X } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MONTHS_ID } from '../shared/types';
import type { CapaianRow } from './CapaianPage';

interface DashboardData {
  year: number;
  month: number;
  hasDemoData: boolean;
  stats: {
    totalIkk: number;
    diBawah: number;
    onTrack: number;
    melebihi: number;
    kosong: number;
    pctOnTrack: number;
    pctDocComplete: number;
    jumlahBerisiko: number;
  };
  combinedMetrics: Array<{
    groupCode: string;
    name: string;
    wilayah1Real: number | null;
    wilayah1Target: number | null;
    wilayah2Real: number | null;
    wilayah2Target: number | null;
    realisasiGabungan: number | null;
    targetGabungan: number | null;
    capaianGabungan: number | null;
    status: string;
  }>;
  charts: {
    trend: Array<{ month: number; bulan: string; targetBaseline: number; capaian: number | null }>;
    perSubdit: Array<{ subditId: string; subdit: string; capaian: number; jumlahIkk: number }>;
    statusComposition: Array<{ name: string; value: number; color: string }>;
    documentCompliance: Array<{ name: string; value: number; color: string }>;
  };
  riskyRows: Array<{
    indicatorId: string;
    code: string;
    name: string;
    subditName: string;
    target: number | null;
    realisasi: number | null;
    capaian: number | null;
    status: string;
    statusVerifikasi: string;
    statusDataDukung: string;
    penyebab: string;
    tindakLanjut: string;
    penanggungJawab: string;
    tenggat: string;
    followUpStatus: string;
  }>;
}

type StatCardKey =
  | 'TOTAL'
  | 'ON_TRACK'
  | 'DI_BAWAH'
  | 'MELEBIHI'
  | 'KOSONG'
  | 'PCT_ON_TRACK'
  | 'DOC_COMPLETE'
  | 'BERISIKO';

interface DocumentDetailRow {
  id: string;
  document_name: string;
  subdit_short_name: string;
  due_date: string;
  status: string;
  original_filename: string | null;
}

export function DashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, subdits, selectedYear, selectedMonth } = useAuth();
  const [subditFilter, setSubditFilter] = useState('ALL');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedCard, setSelectedCard] = useState<StatCardKey | null>(null);
  const [detailRows, setDetailRows] = useState<CapaianRow[]>([]);
  const [detailDocs, setDetailDocs] = useState<DocumentDetailRow[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<DashboardData>(
      `/dashboard?year=${selectedYear}&month=${selectedMonth}&subditId=${encodeURIComponent(subditFilter)}`
    )
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMonth, subditFilter]);

  useEffect(() => {
    if (!selectedCard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedCard(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCard]);

  useEffect(() => {
    if (!selectedCard) return;
    let active = true;
    setDetailLoading(true);
    setDetailError('');

    if (selectedCard === 'DOC_COMPLETE') {
      apiRequest<{ documents: DocumentDetailRow[] }>(
        `/documents?year=${selectedYear}&month=${selectedMonth}&subditId=${encodeURIComponent(subditFilter)}`
      )
        .then((res) => {
          if (active) setDetailDocs(res.documents);
        })
        .catch((err) => {
          if (active) setDetailError(err instanceof Error ? err.message : 'Gagal memuat rincian dokumen.');
        })
        .finally(() => {
          if (active) setDetailLoading(false);
        });
    } else if (selectedCard === 'BERISIKO') {
      setDetailLoading(false);
    } else {
      apiRequest<{ rows: CapaianRow[] }>(
        `/capaian?year=${selectedYear}&month=${selectedMonth}&subditId=${encodeURIComponent(subditFilter)}`
      )
        .then((res) => {
          if (active) setDetailRows(res.rows);
        })
        .catch((err) => {
          if (active) setDetailError(err instanceof Error ? err.message : 'Gagal memuat rincian indikator.');
        })
        .finally(() => {
          if (active) setDetailLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [selectedCard, selectedYear, selectedMonth, subditFilter]);

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg border border-slate-200 bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const statCards: Array<{
    key: StatCardKey;
    label: string;
    value: string | number;
    tone: string;
    sub: string;
  }> = [
    { key: 'TOTAL', label: 'Total IKK', value: data.stats.totalIkk, tone: 'text-slate-900', sub: 'Baris pelaporan aktif' },
    { key: 'ON_TRACK', label: 'IKK On Track', value: data.stats.onTrack, tone: 'text-emerald-700', sub: 'Rentang 90% – 110%' },
    { key: 'DI_BAWAH', label: 'IKK Di Bawah', value: data.stats.diBawah, tone: 'text-red-700', sub: 'Capaian < 90%' },
    { key: 'MELEBIHI', label: 'IKK Melebihi', value: data.stats.melebihi, tone: 'text-amber-700', sub: 'Capaian > 110%' },
    { key: 'KOSONG', label: 'IKK Kosong', value: data.stats.kosong, tone: 'text-slate-600', sub: 'Belum input / non-periode' },
    { key: 'PCT_ON_TRACK', label: 'Persentase On Track', value: `${data.stats.pctOnTrack}%`, tone: 'text-blue-700', sub: 'Dari IKK jatuh tempo' },
    { key: 'DOC_COMPLETE', label: 'Kelengkapan Data Dukung', value: `${data.stats.pctDocComplete}%`, tone: 'text-emerald-700', sub: 'Dokumen berstatus Sesuai' },
    { key: 'BERISIKO', label: 'IKK Berisiko', value: data.stats.jumlahBerisiko, tone: 'text-red-700', sub: 'Perlu tindak lanjut' },
  ];

  const activeCardMeta = statCards.find((c) => c.key === selectedCard) ?? null;

  const getFilteredDetailRows = (): CapaianRow[] => {
    if (!selectedCard) return [];
    if (selectedCard === 'TOTAL') return detailRows;
    if (selectedCard === 'ON_TRACK') {
      return detailRows.filter((r) => r.isReportingMonth && r.statusCapaian === 'ON_TRACK');
    }
    if (selectedCard === 'DI_BAWAH') {
      return detailRows.filter((r) => r.isReportingMonth && r.statusCapaian === 'DI_BAWAH');
    }
    if (selectedCard === 'MELEBIHI') {
      return detailRows.filter((r) => r.isReportingMonth && r.statusCapaian === 'MELEBIHI');
    }
    if (selectedCard === 'KOSONG') {
      return detailRows.filter((r) => !r.isReportingMonth || r.statusCapaian === 'KOSONG');
    }
    if (selectedCard === 'PCT_ON_TRACK') {
      return detailRows.filter((r) => r.isReportingMonth);
    }
    return [];
  };

  const filteredDetailRows = getFilteredDetailRows();

  return (
    <div className="space-y-6">
      {/* Header & Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Dashboard Monitoring Kinerja Direktorat
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Ringkasan capaian IKK, kelengkapan data dukung, dan deteksi dini risiko periode{' '}
            <span className="font-medium text-slate-800">
              {MONTHS_ID[selectedMonth - 1]} {selectedYear}
            </span>
            .
          </p>
        </div>

        {user?.role !== 'PIC_SUBDIT' && (
          <div className="flex items-center gap-2">
            <label htmlFor="dash-subdit-filter" className="text-xs font-medium text-slate-600">
              Unit Kerja:
            </label>
            <select
              id="dash-subdit-filter"
              value={subditFilter}
              onChange={(e) => setSubditFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="ALL">Seluruh Direktorat (6 Unit)</option>
              {subdits.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortName}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 8 Stat Cards */}
      <section aria-label="Statistik Utama Kinerja" className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const isActive = selectedCard === card.key;
          return (
            <div
              key={card.label}
              role="button"
              tabIndex={0}
              aria-pressed={isActive}
              onClick={() => setSelectedCard(card.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedCard(card.key);
                }
              }}
              className={`group cursor-pointer rounded-lg border bg-white p-4 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                isActive
                  ? 'border-blue-600 ring-1 ring-blue-600'
                  : 'border-slate-200 hover:border-blue-400 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <span className="text-[11px] font-medium text-blue-700 opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100">
                  Detail
                </span>
              </div>
              <div className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${card.tone}`}>
                {card.value}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">{card.sub}</div>
            </div>
          );
        })}
      </section>

      {/* Gabungan Wilayah I & II (Direktorat Level) */}
      {data.combinedMetrics.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Akumulasi IKK Gabungan Lintas Wilayah (Wilayah I + Wilayah II)
              </h2>
              <p className="text-xs text-slate-500">
                Dihitung dari penjumlahan realisasi dibagi penjumlahan target kedua wilayah, bukan rata-rata persentase.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.combinedMetrics.map((m) => (
              <div key={m.groupCode} className="rounded-md border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-800">{m.name}</div>
                  <StatusBadge status={m.status} />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">Wilayah I</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {m.wilayah1Real ?? '-'} / {m.wilayah1Target ?? '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Wilayah II</div>
                    <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {m.wilayah2Real ?? '-'} / {m.wilayah2Target ?? '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Gabungan Direktorat</div>
                    <div className="mt-0.5 font-mono font-bold text-blue-700 tabular-nums">
                      {m.realisasiGabungan ?? '-'} / {m.targetGabungan ?? '-'} (
                      {m.capaianGabungan !== null ? `${m.capaianGabungan}%` : '-'})
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Grafik 1: Tren Capaian */}
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Tren Capaian Kinerja Bulanan ({selectedYear})
          </h2>
          <p className="text-xs text-slate-500">
            Perbandingan rata-rata capaian realisasi terhadap garis acuan target 100% (Jan–Des).
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.charts.trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 130]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="targetBaseline"
                  name="Target Acuan (100%)"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="capaian"
                  name="Rata-Rata Capaian (%)"
                  stroke="#1D4ED8"
                  strokeWidth={2.5}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Grafik 2: Capaian per Subdit */}
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Capaian Rata-Rata per Unit Pelapor
          </h2>
          <p className="text-xs text-slate-500">
            Perbandingan persentase capaian antar unit kerja pada {MONTHS_ID[selectedMonth - 1]} {selectedYear}.
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.perSubdit} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" domain={[0, 130]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
                <YAxis type="category" dataKey="subdit" width={150} tick={{ fontSize: 11, fill: '#1E293B' }} />
                <Tooltip />
                <Bar dataKey="capaian" name="Capaian (%)" fill="#1D4ED8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Grafik 3: Komposisi Status IKK */}
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Komposisi Status Capaian IKK
          </h2>
          <p className="text-xs text-slate-500">
            Distribusi IKK berdasarkan rentang kendali 90–110%.
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.statusComposition}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {data.charts.statusComposition.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Grafik 4: Kelengkapan Dokumen */}
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Status Kelengkapan Data Dukung
          </h2>
          <p className="text-xs text-slate-500">
            Kepatuhan pengumpulan dokumen wajib periode {MONTHS_ID[selectedMonth - 1]} {selectedYear}.
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.documentCompliance}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="value" name="Jumlah Dokumen" radius={[4, 4, 0, 0]}>
                  {data.charts.documentCompliance.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* IKK Berisiko Table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Daftar IKK Berisiko dan Penyimpangan Kinerja
            </h2>
            <p className="text-xs text-slate-500">
              Diurutkan berdasarkan tingkat risiko, penyimpangan 90–110%, dan status verifikasi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/berisiko')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <span>Lihat Semua Monitoring Risiko</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {data.riskyRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada IKK berisiko terdeteksi pada periode ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">IKK</th>
                  <th className="px-4 py-3 font-semibold">Unit Kerja</th>
                  <th className="px-4 py-3 font-semibold text-right">Target</th>
                  <th className="px-4 py-3 font-semibold text-right">Realisasi</th>
                  <th className="px-4 py-3 font-semibold text-right">Capaian</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Penyebab</th>
                  <th className="px-4 py-3 font-semibold">Tindak Lanjut</th>
                  <th className="px-4 py-3 font-semibold">PIC & Tenggat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.riskyRows.map((row) => (
                  <tr key={row.indicatorId} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/capaian/${row.indicatorId}`)}
                        className="text-left font-medium text-blue-700 hover:underline"
                      >
                        <span className="font-mono text-[11px] text-slate-500 block">{row.code}</span>
                        {row.name}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{row.subditName}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.target ?? '-'}</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">{row.realisasi ?? '-'}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {row.capaian !== null ? `${row.capaian}%` : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-[160px]">{row.penyebab}</td>
                    <td className="px-4 py-3 text-slate-700 max-w-[220px]">{row.tindakLanjut}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      <div>{row.penanggungJawab}</div>
                      <div className="font-mono text-[11px] text-slate-500">{row.tenggat}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {/* Detail Modal for Clicked Stat Card */}
      {selectedCard && activeCardMeta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setSelectedCard(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="stat-detail-title"
            className="flex max-h-[85vh] w-full max-w-4xl flex-col rounded-lg border border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="stat-detail-title" className="font-display text-base font-bold text-slate-900">
                    Detail {activeCardMeta.label}
                  </h2>
                  <span className={`font-mono text-base font-bold tabular-nums ${activeCardMeta.tone}`}>
                    {activeCardMeta.value}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  Periode {MONTHS_ID[selectedMonth - 1]} {selectedYear} · {activeCardMeta.sub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCard(null)}
                aria-label="Tutup detail data"
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedCard === 'PCT_ON_TRACK' && (
              <div className="border-b border-slate-200 bg-blue-50/60 px-5 py-2.5 text-xs text-slate-700">
                Rumus: <span className="font-mono font-semibold text-slate-900">{data.stats.onTrack} IKK On Track</span> ÷{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {filteredDetailRows.length} IKK jatuh tempo
                </span>{' '}
                × 100% = <span className="font-mono font-bold text-blue-700">{data.stats.pctOnTrack}%</span>
              </div>
            )}

            {selectedCard === 'DOC_COMPLETE' && (
              <div className="flex flex-wrap gap-3 border-b border-slate-200 bg-slate-50 px-5 py-2.5 text-xs">
                {data.charts.documentCompliance.map((item) => (
                  <div key={item.name} className="flex items-center gap-1.5 text-slate-700">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                    <span>{item.name}:</span>
                    <span className="font-mono font-semibold text-slate-900">{item.value}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-auto p-5">
              {detailLoading ? (
                <div className="py-10 text-center text-sm text-slate-500">Memuat rincian data...</div>
              ) : detailError ? (
                <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {detailError}
                </div>
              ) : selectedCard === 'DOC_COMPLETE' ? (
                detailDocs.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    Tidak ada dokumen wajib pada periode ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">Dokumen Wajib</th>
                          <th className="px-3 py-2.5 font-semibold">Unit Kerja</th>
                          <th className="px-3 py-2.5 font-semibold">Tenggat</th>
                          <th className="px-3 py-2.5 font-semibold">Berkas Terunggah</th>
                          <th className="px-3 py-2.5 font-semibold">Status</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {detailDocs.map((doc) => (
                          <tr key={doc.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-medium text-slate-900">{doc.document_name}</td>
                            <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                              {doc.subdit_short_name}
                            </td>
                            <td className="px-3 py-2.5 font-mono text-slate-600 whitespace-nowrap">
                              {doc.due_date}
                            </td>
                            <td className="px-3 py-2.5 text-slate-600 max-w-[180px] truncate">
                              {doc.original_filename ?? 'Belum ada berkas'}
                            </td>
                            <td className="px-3 py-2.5">
                              <StatusBadge status={doc.status} />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCard(null);
                                  onNavigate(`/data-dukung/${doc.id}`);
                                }}
                                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
                              >
                                <span>Buka</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : selectedCard === 'BERISIKO' ? (
                data.riskyRows.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    Tidak ada IKK berisiko pada periode ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2.5 font-semibold">IKK</th>
                          <th className="px-3 py-2.5 font-semibold">Unit Kerja</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Target</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Realisasi</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Capaian</th>
                          <th className="px-3 py-2.5 font-semibold">Status</th>
                          <th className="px-3 py-2.5 font-semibold">Penyebab</th>
                          <th className="px-3 py-2.5 font-semibold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {data.riskyRows.map((row) => (
                          <tr key={row.indicatorId} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5">
                              <div className="font-mono text-[11px] text-slate-500">{row.code}</div>
                              <div className="font-medium text-slate-900">{row.name}</div>
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{row.subditName}</td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">{row.target ?? '-'}</td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {row.realisasi ?? '-'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                              {row.capaian !== null ? `${row.capaian}%` : '-'}
                            </td>
                            <td className="px-3 py-2.5">
                              <StatusBadge status={row.status} />
                            </td>
                            <td className="px-3 py-2.5 text-slate-700 max-w-[180px]">{row.penyebab}</td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedCard(null);
                                  onNavigate(`/capaian/${row.indicatorId}`);
                                }}
                                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
                              >
                                <span>Detail IKK</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : filteredDetailRows.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Tidak ada indikator IKK pada kategori ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 font-semibold">Kode</th>
                        <th className="px-3 py-2.5 font-semibold">Nama IKK</th>
                        <th className="px-3 py-2.5 font-semibold">Unit Kerja</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Target</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Realisasi</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Capaian</th>
                        <th className="px-3 py-2.5 font-semibold">Status</th>
                        <th className="px-3 py-2.5 font-semibold">Verifikasi</th>
                        <th className="px-3 py-2.5 font-semibold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredDetailRows.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {row.code}
                          </td>
                          <td className="px-3 py-2.5 font-medium text-slate-900">
                            <div>{row.name}</div>
                            {!row.isReportingMonth && (
                              <div className="text-[11px] text-slate-500">
                                Non-bulanan ({row.frequencyCode.replaceAll('_', ' ')})
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                            {row.subditShortName}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {row.isReportingMonth ? (row.targetBulanan ?? '-') : row.annualTarget}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                            {row.isReportingMonth ? (row.realisasiBulanan ?? '-') : '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                            {row.isReportingMonth && row.persentaseCapaian !== null
                              ? `${row.persentaseCapaian}%`
                              : '-'}
                          </td>
                          <td className="px-3 py-2.5">
                            {row.isReportingMonth ? (
                              <StatusBadge status={row.statusCapaian} />
                            ) : (
                              <StatusBadge status={row.milestoneStatus ?? 'BELUM_JATUH_TEMPO'} />
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <StatusBadge status={row.statusVerifikasi} />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCard(null);
                                onNavigate(`/capaian/${row.id}`);
                              }}
                              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
                            >
                              <span>Detail</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
              <span className="text-xs text-slate-500">
                Menampilkan{' '}
                {selectedCard === 'DOC_COMPLETE'
                  ? `${detailDocs.length} dokumen`
                  : selectedCard === 'BERISIKO'
                    ? `${data.riskyRows.length} IKK berisiko`
                    : `${filteredDetailRows.length} indikator IKK`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetRoute =
                      selectedCard === 'DOC_COMPLETE'
                        ? '/data-dukung'
                        : selectedCard === 'BERISIKO'
                          ? '/berisiko'
                          : '/capaian';
                    setSelectedCard(null);
                    onNavigate(targetRoute);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <span>
                    {selectedCard === 'DOC_COMPLETE'
                      ? 'Buka Halaman Data Dukung'
                      : selectedCard === 'BERISIKO'
                        ? 'Buka Monitoring Risiko'
                        : 'Buka Tabel Capaian Lengkap'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCard(null)}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
