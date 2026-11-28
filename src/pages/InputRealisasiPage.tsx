import { useEffect, useState } from 'react';
import { Save, Send } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { calculateCapaianBulanan, getStatusCapaian } from '../shared/calculations';
import { MONTHS_ID, type DirectionType } from '../shared/types';

interface RealizationFormItem {
  id: string;
  code: string;
  name: string;
  subditId: string;
  subditName: string;
  unit: string;
  calculationType: string;
  direction: DirectionType;
  targetBulanan: number | null;
  targetStatus: string;
  numerator: number | null;
  denominator: number | null;
  realisasiBulanan: number | null;
  persentaseCapaian: number | null;
  statusCapaian: string;
  statusVerifikasi: string;
  evaluation: string;
  constraints: string;
  additionalNotes: string;
  verificationNotes: string;
  availableDocs: Array<{ id: string; document_name: string; status: string; due_date: string }>;
  linkedEvidences: string[];
}

export function InputRealisasiPage() {
  const { selectedYear, selectedMonth, thresholds } = useAuth();
  const [items, setItems] = useState<RealizationFormItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [numerator, setNumerator] = useState('');
  const [denominator, setDenominator] = useState('');
  const [manualValue, setManualValue] = useState('');
  const [evaluation, setEvaluation] = useState('');
  const [constraints, setConstraints] = useState('');
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: RealizationFormItem[] }>(
        `/realizations?year=${selectedYear}&month=${selectedMonth}`
      );
      setItems(res.items);
      const current = res.items.find((i) => i.id === selectedId) ?? res.items[0];
      if (current) {
        bindForm(current);
      }
    } finally {
      setLoading(false);
    }
  };

  const bindForm = (item: RealizationFormItem) => {
    setSelectedId(item.id);
    setNumerator(item.numerator !== null ? String(item.numerator) : '');
    setDenominator(item.denominator !== null ? String(item.denominator) : '');
    setManualValue(item.realisasiBulanan !== null ? String(item.realisasiBulanan) : '');
    setEvaluation(item.evaluation || '');
    setConstraints(item.constraints || '');
    setAdditionalNotes(item.additionalNotes || '');
    setSelectedDocs(item.linkedEvidences);
  };

  useEffect(() => {
    void loadData();
  }, [selectedYear, selectedMonth]);

  const active = items.find((i) => i.id === selectedId);
  const isLockedStatus =
    active?.statusVerifikasi === 'DIAJUKAN' || active?.statusVerifikasi === 'DISETUJUI';

  // Live preview of formula calculation (validated again on server)
  let previewValue: number | null = manualValue !== '' ? Number(manualValue) : null;
  if (active?.calculationType === 'PERSENTASE' && numerator !== '' && denominator !== '' && Number(denominator) > 0) {
    previewValue = Math.round((Number(numerator) / Number(denominator)) * 10000) / 100;
  }
  const previewCapaian = active
    ? calculateCapaianBulanan(previewValue, active.targetBulanan, active.direction)
    : null;
  const previewStatus = getStatusCapaian(previewCapaian, thresholds);

  const handleSave = async (action: 'SAVE_DRAFT' | 'SUBMIT') => {
    if (!active) return;
    setFeedback(null);
    try {
      await apiRequest('/realizations', {
        method: 'POST',
        body: JSON.stringify({
          indicatorId: active.id,
          year: selectedYear,
          month: selectedMonth,
          numerator: numerator === '' ? null : Number(numerator),
          denominator: denominator === '' ? null : Number(denominator),
          realizationValue: previewValue,
          evaluation,
          constraints,
          additionalNotes,
          evidenceDocIds: selectedDocs,
          action,
        }),
      });
      setFeedback({
        type: 'ok',
        text:
          action === 'SUBMIT'
            ? 'Realisasi berhasil diajukan ke antrean Verifikator.'
            : 'Draf realisasi berhasil disimpan.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan realisasi.',
      });
    }
  };

  const toggleDoc = (docId: string) => {
    setSelectedDocs((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Input Realisasi Kinerja ({MONTHS_ID[selectedMonth - 1]} {selectedYear})
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Perhitungan capaian dilakukan otomatis. Pengajuan hanya diizinkan jika target terkunci dan minimal satu dokumen bukti dukung terhubung.
        </p>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
            Pilih IKK Pelaporan ({items.length})
          </div>
          {loading ? (
            <div className="p-4 text-xs text-slate-500">Memuat daftar IKK...</div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[640px] overflow-y-auto">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    bindForm(item);
                    setFeedback(null);
                  }}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    item.id === selectedId ? 'bg-blue-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700">{item.code}</span>
                    <StatusBadge status={item.statusVerifikasi} />
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-900 line-clamp-2">{item.name}</div>
                  <div className="mt-1 text-[11px] text-slate-500">{item.subditName}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8">
          {active ? (
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {active.code} · {active.subditName}
                  </div>
                  <h2 className="mt-1 font-display text-base font-bold text-slate-900">{active.name}</h2>
                </div>
                <StatusBadge status={active.statusVerifikasi} />
              </div>

              {active.verificationNotes && (
                <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <span className="font-semibold">Catatan Pengembalian Verifikator: </span>
                  {active.verificationNotes}
                </div>
              )}

              {active.targetStatus !== 'TERKUNCI' && (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  Target bulan ini masih berstatus <span className="font-semibold">{active.targetStatus}</span>. Pengajuan realisasi membutuhkan target berstatus <span className="font-semibold">TERKUNCI</span>.
                </div>
              )}

              {/* Numeric Inputs & Auto-Calc */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 rounded-md border border-slate-200 bg-slate-50 p-4">
                <div>
                  <div className="text-xs text-slate-500">Target Periode</div>
                  <div className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {active.targetBulanan ?? '-'} {active.unit}
                  </div>
                </div>
                <div>
                  <label htmlFor="real-num" className="block text-xs font-medium text-slate-700">
                    Pembilang
                  </label>
                  <input
                    id="real-num"
                    type="number"
                    step="0.01"
                    disabled={isLockedStatus}
                    value={numerator}
                    onChange={(e) => setNumerator(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="real-den" className="block text-xs font-medium text-slate-700">
                    Penyebut
                  </label>
                  <input
                    id="real-den"
                    type="number"
                    step="0.01"
                    disabled={isLockedStatus}
                    value={denominator}
                    onChange={(e) => setDenominator(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="real-val" className="block text-xs font-medium text-slate-700">
                    Realisasi ({active.unit})
                  </label>
                  <input
                    id="real-val"
                    type="number"
                    step="0.01"
                    disabled={
                      isLockedStatus ||
                      (active.calculationType === 'PERSENTASE' && numerator !== '' && denominator !== '' && Number(denominator) > 0)
                    }
                    value={previewValue ?? ''}
                    onChange={(e) => setManualValue(e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 px-4 py-3">
                <div className="text-xs text-slate-600">
                  Persentase Capaian Otomatis:{' '}
                  <span className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    {previewCapaian !== null ? `${previewCapaian}%` : '-'}
                  </span>
                </div>
                <StatusBadge status={previewStatus} />
              </div>

              {/* Linked Documents */}
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Bukti Data Dukung Terhubung <span className="text-red-600">*</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Pilih minimal satu dokumen data dukung yang telah diunggah pada unit kerja ini.
                </p>
                <div className="mt-2 space-y-2">
                  {active.availableDocs.length === 0 ? (
                    <div className="text-xs text-slate-500">
                      Belum ada daftar dokumen wajib untuk unit ini pada periode berjalan.
                    </div>
                  ) : (
                    active.availableDocs.map((d) => (
                      <label
                        key={d.id}
                        className="flex items-center justify-between gap-3 rounded border border-slate-200 px-3 py-2 text-xs cursor-pointer hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={isLockedStatus}
                            checked={selectedDocs.includes(d.id)}
                            onChange={() => toggleDoc(d.id)}
                            className="rounded border-slate-300"
                          />
                          <span className="font-medium text-slate-800">{d.document_name}</span>
                        </span>
                        <StatusBadge status={d.status} />
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Qualitative Fields */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="real-eval" className="block text-xs font-medium text-slate-700">
                    Evaluasi Capaian <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="real-eval"
                    rows={2}
                    disabled={isLockedStatus}
                    value={evaluation}
                    onChange={(e) => setEvaluation(e.target.value)}
                    placeholder="Jelaskan progres realisasi dan kesesuaian terhadap rencana..."
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="real-constraints" className="block text-xs font-medium text-slate-700">
                      Kendala / Hambatan
                    </label>
                    <textarea
                      id="real-constraints"
                      rows={2}
                      disabled={isLockedStatus}
                      value={constraints}
                      onChange={(e) => setConstraints(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="real-notes" className="block text-xs font-medium text-slate-700">
                      Keterangan Tambahan
                    </label>
                    <textarea
                      id="real-notes"
                      rows={2}
                      disabled={isLockedStatus}
                      value={additionalNotes}
                      onChange={(e) => setAdditionalNotes(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                    />
                  </div>
                </div>
              </div>

              {!isLockedStatus && (
                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => void handleSave('SAVE_DRAFT')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Simpan Draf</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave('SUBMIT')}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Ajukan Realisasi</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Pilih indikator IKK untuk mengisi realisasi.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
