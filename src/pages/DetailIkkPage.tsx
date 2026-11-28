import { useEffect, useState } from 'react';
import { ArrowLeft, Calculator } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { FREQUENCY_LABELS, MONTHS_ID, type FrequencyType } from '../shared/types';
import type { CapaianRow } from './CapaianPage';

interface DetailIkkResponse {
  item: CapaianRow & {
    ytd: {
      totalTarget: number;
      totalRealisasi: number;
      capaianYtd: number | null;
      hasAnyRealisasi: boolean;
    };
    dualAnnual: {
      metodeRataRataBulanan: number | null;
      metodeKumulatifAtauAkhir: number | null;
      capaianResmi: number | null;
    };
  };
  milestones: Array<{
    id: string;
    quarter_or_stage: string;
    title: string;
    due_date: string;
    submitted_date: string | null;
    status: string;
    evidence_note: string;
  }>;
  followUps: Array<{
    id: string;
    month: number;
    cause_category: string;
    specific_action: string;
    pic_name: string;
    due_date: string;
    status: string;
    before_capaian: number | null;
    after_capaian: number | null;
  }>;
}

export function DetailIkkPage({
  indicatorId,
  onNavigate,
}: {
  indicatorId: string;
  onNavigate: (path: string) => void;
}) {
  const { selectedYear, selectedMonth } = useAuth();
  const [data, setData] = useState<DetailIkkResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<DetailIkkResponse>(
      `/capaian/${encodeURIComponent(indicatorId)}?year=${selectedYear}&month=${selectedMonth}`
    )
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat detail IKK.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [indicatorId, selectedYear, selectedMonth]);

  if (loading) {
    return <div className="p-6 text-sm text-slate-500">Memuat rincian perhitungan IKK...</div>;
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('/capaian')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Capaian Kinerja</span>
        </button>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error || 'Data IKK tidak tersedia.'}
        </div>
      </div>
    );
  }

  const { item, milestones, followUps } = data;

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/capaian')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Daftar Capaian IKK</span>
        </button>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono font-semibold text-slate-500">
              {item.code} · {item.subditName} · {item.sasaranCode}
            </div>
            <h1 className="mt-1 font-display text-xl font-bold text-slate-900">
              {item.name}
            </h1>
          </div>
          <StatusBadge
            status={item.isReportingMonth ? item.statusCapaian : item.milestoneStatus ?? 'BELUM_JATUH_TEMPO'}
          />
        </div>
      </div>

      {/* Formula & Calculation Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Calculator className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>Rincian Rumus dan Metode Perhitungan</span>
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs font-mono text-slate-800">
            {item.formulaDescription}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 text-xs">
            <div>
              <div className="text-slate-500">Frekuensi</div>
              <div className="font-medium text-slate-900">
                {FREQUENCY_LABELS[item.frequencyCode as FrequencyType] ?? item.frequencyCode}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Jenis Hitung</div>
              <div className="font-medium text-slate-900">{item.calculationType}</div>
            </div>
            <div>
              <div className="text-slate-500">Arah Kinerja</div>
              <div className="font-medium text-slate-900">
                {item.direction === 'MAKIN_TINGGI_MAKIN_BAIK'
                  ? 'Makin Tinggi Makin Baik'
                  : 'Makin Rendah Makin Baik'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Target Tahunan</div>
              <div className="font-mono font-bold text-slate-900 tabular-nums">
                {item.annualTarget} {item.unit}
              </div>
            </div>
          </div>
        </div>

        {/* YTD & Dual Annual Summary */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Capaian YTD & Tahunan ({selectedYear})
          </h2>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-600">YTD s.d. {MONTHS_ID[selectedMonth - 1]}</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {item.ytd.totalRealisasi} / {item.ytd.totalTarget} (
                {item.ytd.capaianYtd !== null ? `${item.ytd.capaianYtd}%` : '-'})
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-600">Metode 1 (Rata-rata Bulanan)</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {item.dualAnnual.metodeRataRataBulanan !== null
                  ? `${item.dualAnnual.metodeRataRataBulanan}%`
                  : '-'}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <span className="text-slate-600">Metode 2 (Kumulatif / Nilai Akhir)</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {item.dualAnnual.metodeKumulatifAtauAkhir !== null
                  ? `${item.dualAnnual.metodeKumulatifAtauAkhir}%`
                  : '-'}
              </span>
            </div>
            <div className="flex justify-between pt-1">
              <span className="font-semibold text-slate-800">Metode Resmi Terpilih</span>
              <span className="font-mono font-bold text-blue-700 tabular-nums">
                {item.dualAnnual.capaianResmi !== null ? `${item.dualAnnual.capaianResmi}%` : '-'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 12-Month History Table */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Riwayat Capaian 12 Bulan ({selectedYear})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Bulan</th>
                <th className="px-4 py-2.5 font-semibold text-right">Target</th>
                <th className="px-4 py-2.5 font-semibold text-right">Realisasi</th>
                <th className="px-4 py-2.5 font-semibold text-right">Capaian</th>
                <th className="px-4 py-2.5 font-semibold">Status Capaian</th>
                <th className="px-4 py-2.5 font-semibold">Status Verifikasi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {item.history12.map((h) => (
                <tr key={h.month} className={h.month === selectedMonth ? 'bg-blue-50/40' : ''}>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    {MONTHS_ID[h.month - 1]}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {h.target ?? '-'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {h.realisasi ?? '-'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                    {h.capaian !== null ? `${h.capaian}%` : '-'}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={h.status} />
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={h.workflowStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Milestones if any */}
      {milestones.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Pemantauan Milestone Non-Bulanan
          </h2>
          <div className="mt-3 divide-y divide-slate-200">
            {milestones.map((ms) => (
              <div key={ms.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    {ms.quarter_or_stage} — {ms.title}
                  </div>
                  <div className="text-slate-500">
                    Tenggat: <span className="font-mono">{ms.due_date}</span>
                    {ms.submitted_date ? ` · Disampaikan: ${ms.submitted_date}` : ''}
                  </div>
                </div>
                <StatusBadge status={ms.status} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Follow-ups if any */}
      {followUps.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Riwayat Tindak Lanjut Penyimpangan
          </h2>
          <div className="mt-3 space-y-3">
            {followUps.map((f) => (
              <div key={f.id} className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {MONTHS_ID[f.month - 1]} · {f.cause_category}
                  </span>
                  <StatusBadge status={f.status} />
                </div>
                <p className="mt-1.5 text-slate-700">{f.specific_action}</p>
                <div className="mt-2 text-slate-500">
                  PIC: {f.pic_name} · Tenggat: <span className="font-mono">{f.due_date}</span>
                  {f.before_capaian !== null ? ` · Sebelum: ${f.before_capaian}%` : ''}
                  {f.after_capaian !== null ? ` · Bulan Berikutnya: ${f.after_capaian}%` : ''}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
