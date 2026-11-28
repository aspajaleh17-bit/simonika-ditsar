import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MONTHS_ID } from '../shared/types';
import type { CapaianRow } from './CapaianPage';

export function IkkBerisikoPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, subdits, selectedYear, selectedMonth, thresholds } = useAuth();
  const [subditFilter, setSubditFilter] = useState('ALL');
  const [riskType, setRiskType] = useState('ALL');
  const [rows, setRows] = useState<Array<CapaianRow & { ytd: { totalTarget: number; totalRealisasi: number; capaianYtd: number | null } }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ rows: typeof rows }>(
      `/capaian?year=${selectedYear}&month=${selectedMonth}&subditId=${encodeURIComponent(subditFilter)}`
    )
      .then((res) => {
        if (active) setRows(res.rows);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedYear, selectedMonth, subditFilter]);

  const risky = rows.filter((r) => {
    if (!r.isReportingMonth) return false;
    const isUnder = r.statusCapaian === 'DI_BAWAH';
    const isOver = r.statusCapaian === 'MELEBIHI';
    const isReturned = r.statusVerifikasi === 'DIKEMBALIKAN';
    const isDocIssue =
      r.statusDataDukung === 'BELUM_ADA' ||
      r.statusDataDukung === 'KURANG_DITOLAK' ||
      r.statusDataDukung === 'TERLAMBAT';

    if (riskType === 'DI_BAWAH') return isUnder;
    if (riskType === 'MELEBIHI') return isOver;
    if (riskType === 'DOKUMEN') return isDocIssue;
    if (riskType === 'DIKEMBALIKAN') return isReturned;
    return isUnder || isOver || isReturned || isDocIssue;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Monitoring On Track & Deteksi IKK Berisiko
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Ambang aktif: On Track{' '}
            <span className="font-mono font-semibold text-slate-800">
              {thresholds.minOnTrack}% – {thresholds.maxOnTrack}%
            </span>
            . Capaian YTD dihitung terhadap target kumulatif berjalan s.d.{' '}
            {MONTHS_ID[selectedMonth - 1]} {selectedYear} (bukan target tahunan penuh).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user?.role !== 'PIC_SUBDIT' && (
            <select
              value={subditFilter}
              onChange={(e) => setSubditFilter(e.target.value)}
              aria-label="Filter subdit"
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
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
            value={riskType}
            onChange={(e) => setRiskType(e.target.value)}
            aria-label="Filter kategori risiko"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="ALL">Semua Risiko</option>
            <option value="DI_BAWAH">Di Bawah (&lt;{thresholds.minOnTrack}%)</option>
            <option value="MELEBIHI">Melebihi (&gt;{thresholds.maxOnTrack}%)</option>
            <option value="DOKUMEN">Data Dukung Belum Lengkap / Ditolak</option>
            <option value="DIKEMBALIKAN">Realisasi Dikembalikan</option>
          </select>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-3 font-semibold">IKK</th>
                <th className="px-4 py-3 font-semibold">Unit Kerja</th>
                <th className="px-4 py-3 font-semibold text-right">Capaian Bulan</th>
                <th className="px-4 py-3 font-semibold text-right">Capaian YTD Berjalan</th>
                <th className="px-4 py-3 font-semibold">Status Kinerja</th>
                <th className="px-4 py-3 font-semibold">Data Dukung</th>
                <th className="px-4 py-3 font-semibold">Verifikasi</th>
                <th className="px-4 py-3 font-semibold text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Memuat pemantauan risiko...
                  </td>
                </tr>
              ) : risky.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Tidak ada IKK berisiko pada kriteria filter saat ini.
                  </td>
                </tr>
              ) : (
                risky.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 max-w-[260px]">
                      <div className="font-mono text-[11px] text-slate-500">{r.code}</div>
                      <div className="font-medium text-slate-900">{r.name}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{r.subditShortName}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                      {r.persentaseCapaian !== null ? `${r.persentaseCapaian}%` : '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums">
                      {r.ytd.capaianYtd !== null
                        ? `${r.ytd.capaianYtd}% (${r.ytd.totalRealisasi}/${r.ytd.totalTarget})`
                        : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.statusCapaian} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.statusDataDukung} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.statusVerifikasi} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate('/tindak-lanjut')}
                        className="inline-flex items-center gap-1 rounded border border-blue-600 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                      >
                        <span>Tindak Lanjut</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
