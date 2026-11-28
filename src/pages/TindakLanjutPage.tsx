import React, { useEffect, useState } from 'react';
import { CheckSquare, Plus } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MONTHS_ID, type CauseCategory } from '../shared/types';
import type { CapaianRow } from './CapaianPage';

interface FollowUpItem {
  id: string;
  indicator_id: string;
  indicator_code: string;
  indicator_name: string;
  subdit_name: string;
  year: number;
  month: number;
  cause_category: string;
  cause_description: string;
  specific_action: string;
  pic_name: string;
  due_date: string;
  expected_impact: string;
  excess_explanation: string;
  status: string;
  before_capaian: number | null;
  after_capaian: number | null;
  reviews: Array<{
    id: string;
    reviewer_name: string;
    is_effective: number;
    review_notes: string;
    created_at: string;
  }>;
}

const CAUSE_CATEGORIES: CauseCategory[] = [
  'Keterlambatan proses',
  'Kendala administrasi',
  'Kendala teknis',
  'Keterbatasan sumber daya',
  'Faktor eksternal',
  'Kesalahan input',
  'Target tidak realistis',
  'Lainnya',
];

export function TindakLanjutPage() {
  const { user, selectedYear, selectedMonth } = useAuth();
  const [items, setItems] = useState<FollowUpItem[]>([]);
  const [indicators, setIndicators] = useState<CapaianRow[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Form states
  const [indicatorId, setIndicatorId] = useState('');
  const [causeCategory, setCauseCategory] = useState<CauseCategory>('Kendala teknis');
  const [causeDescription, setCauseDescription] = useState('');
  const [specificAction, setSpecificAction] = useState('');
  const [picName, setPicName] = useState(user?.name ?? '');
  const [dueDate, setDueDate] = useState('');
  const [expectedImpact, setExpectedImpact] = useState('');
  const [excessExplanation, setExcessExplanation] = useState('');

  // Verifier review modal state
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [reviewEffective, setReviewEffective] = useState(true);
  const [reviewNotes, setReviewNotes] = useState('');

  const loadData = async () => {
    const [fuRes, capRes] = await Promise.all([
      apiRequest<{ items: FollowUpItem[] }>(`/follow-ups?year=${selectedYear}`),
      apiRequest<{ rows: CapaianRow[] }>(`/capaian?year=${selectedYear}&month=${selectedMonth}`),
    ]);
    setItems(fuRes.items);
    setIndicators(capRes.rows);
    if (!indicatorId && capRes.rows.length > 0) {
      setIndicatorId(capRes.rows[0].id);
    }
  };

  useEffect(() => {
    void loadData();
  }, [selectedYear, selectedMonth]);

  const selectedInd = indicators.find((i) => i.id === indicatorId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/follow-ups', {
        method: 'POST',
        body: JSON.stringify({
          indicatorId,
          year: selectedYear,
          month: selectedMonth,
          causeCategory,
          causeDescription,
          specificAction,
          picName,
          dueDate,
          expectedImpact,
          excessExplanation,
        }),
      });
      setFeedback({ type: 'ok', text: 'Rencana tindak lanjut terstruktur berhasil disimpan.' });
      setShowForm(false);
      setCauseDescription('');
      setSpecificAction('');
      setExpectedImpact('');
      setExcessExplanation('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan tindak lanjut.' });
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    setFeedback(null);
    try {
      await apiRequest(`/follow-ups/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memperbarui status.' });
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewId) return;
    setFeedback(null);
    try {
      await apiRequest(`/follow-ups/${reviewId}/review`, {
        method: 'POST',
        body: JSON.stringify({ isEffective: reviewEffective, reviewNotes }),
      });
      setFeedback({ type: 'ok', text: 'Penilaian efektivitas tindak lanjut tersimpan.' });
      setReviewId(null);
      setReviewNotes('');
      await loadData();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan penilaian.' });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Rencana Tindak Lanjut Penyimpangan Kinerja ({selectedYear})
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Setiap IKK di luar rentang 90–110% wajib memiliki rencana aksi spesifik dan terukur (kalimat normatif umum ditolak sistem).
          </p>
        </div>

        {user?.role !== 'PIMPINAN' && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-4 w-4" />
            <span>{showForm ? 'Tutup Formulir' : 'Tambah Tindak Lanjut'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-md border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Formulir Tindak Lanjut Baru ({MONTHS_ID[selectedMonth - 1]} {selectedYear})
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="fu-indicator" className="block text-xs font-medium text-slate-700">
                Indikator IKK
              </label>
              <select
                id="fu-indicator"
                value={indicatorId}
                onChange={(e) => setIndicatorId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {indicators.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.code} — {ind.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fu-category" className="block text-xs font-medium text-slate-700">
                Kategori Penyebab Penyimpangan
              </label>
              <select
                id="fu-category"
                value={causeCategory}
                onChange={(e) => setCauseCategory(e.target.value as CauseCategory)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {CAUSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="fu-cause-desc" className="block text-xs font-medium text-slate-700">
              Uraian Penyebab <span className="text-red-600">*</span>
            </label>
            <textarea
              id="fu-cause-desc"
              rows={2}
              required
              value={causeDescription}
              onChange={(e) => setCauseDescription(e.target.value)}
              placeholder="Jelaskan akar masalah secara faktual..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="fu-action" className="block text-xs font-medium text-slate-700">
              Aksi Spesifik yang Dilakukan <span className="text-red-600">*</span>
            </label>
            <textarea
              id="fu-action"
              rows={2}
              required
              value={specificAction}
              onChange={(e) => setSpecificAction(e.target.value)}
              placeholder="Contoh: Menugaskan 2 tim pengawas ke Balai Yasa Lahat untuk verifikasi 18 temuan perawatan..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {selectedInd?.statusCapaian === 'MELEBIHI' && (
            <div>
              <label htmlFor="fu-excess" className="block text-xs font-medium text-amber-900">
                Penjelasan Capaian &gt; 110% (Wajib) <span className="text-red-600">*</span>
              </label>
              <input
                id="fu-excess"
                type="text"
                required
                value={excessExplanation}
                onChange={(e) => setExcessExplanation(e.target.value)}
                placeholder="Apakah disebabkan target terlalu rendah, percepatan kegiatan, atau kesalahan input?"
                className="mt-1 w-full rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="fu-pic" className="block text-xs font-medium text-slate-700">
                Penanggung Jawab <span className="text-red-600">*</span>
              </label>
              <input
                id="fu-pic"
                type="text"
                required
                value={picName}
                onChange={(e) => setPicName(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="fu-due" className="block text-xs font-medium text-slate-700">
                Tenggat Waktu <span className="text-red-600">*</span>
              </label>
              <input
                id="fu-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="fu-impact" className="block text-xs font-medium text-slate-700">
                Target Dampak Diharapkan <span className="text-red-600">*</span>
              </label>
              <input
                id="fu-impact"
                type="text"
                required
                value={expectedImpact}
                onChange={(e) => setExpectedImpact(e.target.value)}
                placeholder="Contoh: Capaian kembali ≥ 92% bulan depan"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Simpan Tindak Lanjut
            </button>
          </div>
        </form>
      )}

      {/* List of Follow-ups */}
      <div className="space-y-4">
        {items.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada rencana tindak lanjut tercatat pada tahun kinerja ini.
          </div>
        ) : (
          items.map((f) => (
            <article key={f.id} className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {f.indicator_code} · {f.subdit_name} · {MONTHS_ID[f.month - 1]} {f.year}
                  </div>
                  <h3 className="mt-0.5 font-display text-sm font-bold text-slate-900">
                    {f.indicator_name}
                  </h3>
                </div>
                <StatusBadge status={f.status} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
                <div>
                  <div className="text-slate-500">Penyebab ({f.cause_category})</div>
                  <div className="mt-0.5 text-slate-800">{f.cause_description}</div>
                </div>
                <div>
                  <div className="text-slate-500">Aksi Spesifik & Dampak</div>
                  <div className="mt-0.5 font-medium text-slate-900">{f.specific_action}</div>
                  <div className="mt-1 text-slate-600">Target dampak: {f.expected_impact}</div>
                </div>
                <div>
                  <div className="text-slate-500">Perbandingan Capaian</div>
                  <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                    Sebelum: {f.before_capaian !== null ? `${f.before_capaian}%` : '-'} → Bulan Berikutnya:{' '}
                    {f.after_capaian !== null ? `${f.after_capaian}%` : 'Belum tersedia'}
                  </div>
                  <div className="mt-1 text-slate-600">
                    PIC: {f.pic_name} · Tenggat: <span className="font-mono">{f.due_date}</span>
                  </div>
                </div>
              </div>

              {f.excess_explanation && (
                <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded px-3 py-2">
                  <span className="font-semibold">Penjelasan Capaian &gt;110%: </span>
                  {f.excess_explanation}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {user?.role !== 'PIMPINAN' && (
                    <>
                      <span className="text-xs text-slate-500">Ubah Status:</span>
                      {(['BELUM_DIMULAI', 'BERJALAN', 'SELESAI', 'GAGAL'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => void handleStatusChange(f.id, st)}
                          className={`rounded border px-2.5 py-1 text-[11px] font-medium ${
                            f.status === st
                              ? 'border-blue-600 bg-blue-50 text-blue-800'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {st.replaceAll('_', ' ')}
                        </button>
                      ))}
                    </>
                  )}
                </div>

                {user?.role === 'VERIFIKATOR' && (
                  <button
                    type="button"
                    onClick={() => setReviewId(f.id)}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    <span>Nilai Efektivitas Tindakan</span>
                  </button>
                )}
              </div>

              {f.reviews.length > 0 && (
                <div className="border-t border-slate-200 pt-2.5 space-y-1.5">
                  {f.reviews.map((rev) => (
                    <div key={rev.id} className="text-xs text-slate-700">
                      <span className="font-semibold">
                        Evaluasi Verifikator ({rev.reviewer_name}):{' '}
                      </span>
                      <span className={rev.is_effective ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                        {rev.is_effective ? 'Tindakan Berhasil/Efektif' : 'Belum Efektif'}
                      </span>{' '}
                      — {rev.review_notes}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>

      {/* Verifier Review Modal */}
      {reviewId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReviewSubmit}
            className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-slate-900">
              Evaluasi Efektivitas Tindak Lanjut
            </h2>
            <div className="flex gap-3 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={reviewEffective}
                  onChange={() => setReviewEffective(true)}
                />
                <span>Tindakan Berhasil / Efektif</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  checked={!reviewEffective}
                  onChange={() => setReviewEffective(false)}
                />
                <span>Belum Efektif</span>
              </label>
            </div>
            <div>
              <label htmlFor="rev-notes" className="block text-xs font-medium text-slate-700">
                Catatan Penilaian <span className="text-red-600">*</span>
              </label>
              <textarea
                id="rev-notes"
                rows={3}
                required
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewId(null)}
                className="rounded-md border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
              >
                Simpan Penilaian
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
