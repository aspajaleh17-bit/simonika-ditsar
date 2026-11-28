import { useEffect, useState } from 'react';
import { Check, Lock, Save, Send } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { distributeMonthlyTargets } from '../shared/calculations';
import { MONTHS_ID, type DistributionPattern } from '../shared/types';

interface TargetItem {
  indicatorId: string;
  code: string;
  name: string;
  unit: string;
  subditId: string;
  subditName: string;
  calculationType: string;
  frequencyCode: string;
  annualTarget: number;
  sumMonthly: number;
  overallStatus: string;
  months: Array<{
    month: number;
    targetValue: number;
    status: string;
    pattern: string;
    revisionReason: string;
  }>;
}

export function TargetPlanningPage() {
  const { user, selectedYear } = useAuth();
  const [items, setItems] = useState<TargetItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [draftValues, setDraftValues] = useState<number[]>(Array(12).fill(0));
  const [pattern, setPattern] = useState<DistributionPattern>('MANUAL');
  const [annualEdit, setAnnualEdit] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    mode: 'APPROVE_LOCK' | 'REVISE';
  } | null>(null);

  const loadTargets = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ items: TargetItem[] }>(`/targets?year=${selectedYear}`);
      setItems(res.items);
      const current = res.items.find((i) => i.indicatorId === selectedId) ?? res.items[0];
      if (current) {
        setSelectedId(current.indicatorId);
        setDraftValues(current.months.map((m) => m.targetValue));
        setAnnualEdit(String(current.annualTarget));
        setPattern((current.months[0]?.pattern as DistributionPattern) || 'MANUAL');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTargets();
  }, [selectedYear]);

  const activeItem = items.find((i) => i.indicatorId === selectedId);

  const handleSelectItem = (item: TargetItem) => {
    setSelectedId(item.indicatorId);
    setDraftValues(item.months.map((m) => m.targetValue));
    setAnnualEdit(String(item.annualTarget));
    setPattern((item.months[0]?.pattern as DistributionPattern) || 'MANUAL');
    setFeedback(null);
  };

  const applyDistribution = (p: DistributionPattern) => {
    if (!activeItem) return;
    setPattern(p);
    if (p === 'MANUAL') return;
    const isCum =
      activeItem.calculationType === 'AKUMULASI' ||
      activeItem.calculationType === 'GABUNGAN_WILAYAH';
    const next = distributeMonthlyTargets(Number(annualEdit || activeItem.annualTarget), p, isCum);
    setDraftValues(next);
  };

  const handleSaveAnnual = async () => {
    if (!activeItem) return;
    setFeedback(null);
    try {
      await apiRequest(`/targets/${activeItem.indicatorId}/annual`, {
        method: 'PATCH',
        body: JSON.stringify({ annualTarget: Number(annualEdit), reason: 'Penetapan target tahunan' }),
      });
      setFeedback({ type: 'ok', text: 'Target tahunan berhasil diperbarui dan dicatat di audit log.' });
      await loadTargets();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memperbarui target tahunan.' });
    }
  };

  const handleSaveMonthly = async (action: 'SAVE_DRAFT' | 'SUBMIT' | 'REVISE', revisionReason = '') => {
    if (!activeItem) return;
    setFeedback(null);
    try {
      await apiRequest(`/targets/${activeItem.indicatorId}/monthly`, {
        method: 'PUT',
        body: JSON.stringify({
          year: selectedYear,
          pattern,
          values: draftValues,
          action,
          revisionReason,
        }),
      });
      setFeedback({
        type: 'ok',
        text:
          action === 'SUBMIT'
            ? 'Usulan target bulanan berhasil diajukan ke Verifikator.'
            : action === 'REVISE'
            ? 'Revisi target terkunci berhasil disimpan dan dicatat dalam audit log.'
            : 'Draf target bulanan berhasil disimpan.',
      });
      await loadTargets();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan target bulanan.' });
    }
  };

  const handleApproveLock = async () => {
    if (!activeItem) return;
    setFeedback(null);
    try {
      await apiRequest(`/targets/${activeItem.indicatorId}/approve-lock`, {
        method: 'POST',
        body: JSON.stringify({ year: selectedYear }),
      });
      setFeedback({
        type: 'ok',
        text: 'Target bulanan disetujui dan dikunci. Realisasi bulanan kini dapat diajukan.',
      });
      setConfirmModal(null);
      await loadTargets();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunci target.' });
      setConfirmModal(null);
    }
  };

  const sumDraft = Math.round(draftValues.reduce((a, b) => a + (Number(b) || 0), 0) * 100) / 100;
  const isLocked = activeItem?.overallStatus === 'TERKUNCI';
  const canEdit =
    user?.role === 'PIC_SUBDIT'
      ? !isLocked
      : user?.role === 'VERIFIKATOR';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Perencanaan Target Tahunan dan Bulanan ({selectedYear})
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Alur penetapan target: Draf → Diajukan → Disetujui → Terkunci. IKK tanpa target terkunci tidak dapat menerima realisasi.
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
        {/* Left List of IKK */}
        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
            Daftar IKK ({items.length})
          </div>
          {loading ? (
            <div className="p-4 text-xs text-slate-500">Memuat daftar target...</div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[600px] overflow-y-auto">
              {items.map((item) => (
                <button
                  key={item.indicatorId}
                  type="button"
                  onClick={() => handleSelectItem(item)}
                  className={`w-full px-4 py-3 text-left transition-colors ${
                    item.indicatorId === selectedId ? 'bg-blue-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700">{item.code}</span>
                    <StatusBadge status={item.overallStatus} />
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-900 line-clamp-2">
                    {item.name}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {item.subditName} · Target Thn: <span className="font-mono">{item.annualTarget}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Detail Editor */}
        <div className="lg:col-span-8">
          {activeItem ? (
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {activeItem.code} · {activeItem.subditName}
                  </div>
                  <h2 className="mt-1 font-display text-base font-bold text-slate-900">
                    {activeItem.name}
                  </h2>
                  <div className="mt-1 text-xs text-slate-600">
                    Jenis: <span className="font-medium">{activeItem.calculationType}</span> · Satuan:{' '}
                    <span className="font-medium">{activeItem.unit}</span>
                  </div>
                </div>
                <StatusBadge status={activeItem.overallStatus} />
              </div>

              {/* Annual Target Control */}
              <div className="flex flex-wrap items-end gap-3 rounded-md border border-slate-200 bg-slate-50 p-4">
                <div>
                  <label htmlFor="annual-target-input" className="block text-xs font-medium text-slate-700">
                    Target Tahunan ({activeItem.unit})
                  </label>
                  <input
                    id="annual-target-input"
                    type="number"
                    step="0.01"
                    disabled={user?.role !== 'VERIFIKATOR'}
                    value={annualEdit}
                    onChange={(e) => setAnnualEdit(e.target.value)}
                    className="mt-1 w-40 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 disabled:bg-slate-100"
                  />
                </div>
                {user?.role === 'VERIFIKATOR' && (
                  <button
                    type="button"
                    onClick={handleSaveAnnual}
                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-900"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Tetapkan Target Tahunan</span>
                  </button>
                )}
                {(activeItem.calculationType === 'AKUMULASI' ||
                  activeItem.calculationType === 'GABUNGAN_WILAYAH') && (
                  <div className="ml-auto text-xs">
                    <span className="text-slate-500">Total 12 Bulan: </span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        Math.abs(sumDraft - activeItem.annualTarget) <= 0.05
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {sumDraft} / {activeItem.annualTarget}
                    </span>
                  </div>
                )}
              </div>

              {/* Distribution Pattern */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-700">Pola Distribusi:</span>
                  {(['RATA', 'MUSIMAN', 'MANUAL'] as DistributionPattern[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={!canEdit || (isLocked && user?.role !== 'VERIFIKATOR')}
                      onClick={() => applyDistribution(p)}
                      className={`rounded-md border px-3 py-1 text-xs font-medium transition-colors ${
                        pattern === p
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      } disabled:opacity-50`}
                    >
                      {p === 'RATA' ? 'Rata' : p === 'MUSIMAN' ? 'Musiman' : 'Manual'}
                    </button>
                  ))}
                </div>
              </div>

              {/* 12 Months Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {MONTHS_ID.map((mName, idx) => (
                  <div key={mName} className="rounded-md border border-slate-200 p-3">
                    <label
                      htmlFor={`target-month-${idx + 1}`}
                      className="block text-xs font-medium text-slate-600"
                    >
                      {mName}
                    </label>
                    <input
                      id={`target-month-${idx + 1}`}
                      type="number"
                      step="0.01"
                      disabled={!canEdit || (isLocked && user?.role !== 'VERIFIKATOR')}
                      value={draftValues[idx] ?? 0}
                      onChange={(e) => {
                        const next = [...draftValues];
                        next[idx] = Number(e.target.value);
                        setDraftValues(next);
                        setPattern('MANUAL');
                      }}
                      className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-sm tabular-nums text-slate-900 disabled:bg-slate-100"
                    />
                  </div>
                ))}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
                {user?.role !== 'PIMPINAN' && !isLocked && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSaveMonthly('SAVE_DRAFT')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Simpan Draf</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveMonthly('SUBMIT')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Ajukan Target</span>
                    </button>
                  </>
                )}

                {user?.role === 'VERIFIKATOR' && !isLocked && (
                  <button
                    type="button"
                    onClick={() => setConfirmModal({ mode: 'APPROVE_LOCK' })}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span>Setujui & Kunci Target</span>
                  </button>
                )}

                {user?.role === 'VERIFIKATOR' && isLocked && (
                  <button
                    type="button"
                    onClick={() => setConfirmModal({ mode: 'REVISE' })}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Revisi Target Terkunci</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Pilih indikator IKK di sebelah kiri untuk mengelola target.
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmModal !== null}
        title={
          confirmModal?.mode === 'APPROVE_LOCK'
            ? 'Setujui & Kunci Target Bulanan'
            : 'Revisi Target yang Sudah Terkunci'
        }
        description={
          confirmModal?.mode === 'APPROVE_LOCK'
            ? 'Setelah dikunci, PIC unit kerja tidak dapat mengubah nilai target tanpa mekanisme revisi resmi.'
            : 'Perubahan target terkunci wajib disertai alasan resmi dan akan dicatat permanen pada Audit Log.'
        }
        confirmLabel={confirmModal?.mode === 'APPROVE_LOCK' ? 'Setujui & Kunci' : 'Simpan Revisi'}
        requireReason={confirmModal?.mode === 'REVISE'}
        reasonLabel="Alasan Revisi Target"
        onCancel={() => setConfirmModal(null)}
        onConfirm={async (reason) => {
          if (confirmModal?.mode === 'APPROVE_LOCK') {
            await handleApproveLock();
          } else {
            await handleSaveMonthly('REVISE', reason);
            setConfirmModal(null);
          }
        }}
      />
    </div>
  );
}
