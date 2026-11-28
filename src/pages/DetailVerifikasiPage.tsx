import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export function DetailVerifikasiPage({
  realizationId,
  onNavigate,
}: {
  realizationId: string;
  onNavigate: (path: string) => void;
}) {
  const { user, selectedYear, selectedMonth } = useAuth();
  const [item, setItem] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [modalMode, setModalMode] = useState<'APPROVE' | 'RETURN' | null>(null);

  const loadItem = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ realizations: Array<Record<string, unknown>> }>(
        `/verifications?year=${selectedYear}&month=${selectedMonth}`
      );
      setItem(res.realizations.find((r) => String(r.id) === realizationId) ?? null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadItem();
  }, [realizationId, selectedYear, selectedMonth]);

  const handleDecision = async (notes: string) => {
    if (!modalMode) return;
    try {
      await apiRequest(`/verifications/realization/${realizationId}`, {
        method: 'POST',
        body: JSON.stringify({
          decision: modalMode === 'APPROVE' ? 'DISETUJUI' : 'DIKEMBALIKAN',
          notes,
        }),
      });
      setFeedback({
        type: 'ok',
        text:
          modalMode === 'APPROVE'
            ? 'Realisasi berhasil disetujui.'
            : 'Realisasi dikembalikan kepada PIC untuk perbaikan.',
      });
      setModalMode(null);
      await loadItem();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memverifikasi.' });
      setModalMode(null);
    }
  };

  if (loading) return <div className="p-6 text-sm text-slate-500">Memuat detail verifikasi...</div>;
  if (!item) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={() => onNavigate('/verifikasi')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Antrean Verifikasi</span>
        </button>
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Pengajuan verifikasi tidak ditemukan pada periode aktif.
        </div>
      </div>
    );
  }

  const isSelf = String(item.submitted_by) === user?.id;
  const canDecide = user?.role === 'VERIFIKATOR' && !isSelf && String(item.workflow_status) === 'DIAJUKAN';

  return (
    <div className="space-y-5">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/verifikasi')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Antrean Verifikasi</span>
        </button>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-slate-500">
              {String(item.code)} · {String(item.subdit_name)}
            </div>
            <h1 className="mt-1 font-display text-xl font-bold text-slate-900">
              {String(item.indicator_name)}
            </h1>
          </div>
          <StatusBadge status={String(item.workflow_status)} />
        </div>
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

      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Target Bulanan</div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
              {String(item.target_value ?? '-')} {String(item.unit)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Realisasi</div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
              {String(item.realization_value ?? '-')} {String(item.unit)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Capaian</div>
            <div className="mt-1 font-mono text-base font-bold text-blue-700 tabular-nums">
              {item.capaian_percent !== null ? `${String(item.capaian_percent)}%` : '-'}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Status Rentang</div>
            <div className="mt-1">
              <StatusBadge status={String(item.status_capaian)} />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 space-y-3 text-xs">
          <div>
            <div className="font-semibold text-slate-700">Evaluasi PIC ({String(item.pic_name ?? '-')})</div>
            <p className="mt-1 text-slate-800">{String(item.evaluation || '-')}</p>
          </div>
          <div>
            <div className="font-semibold text-slate-700">Kendala</div>
            <p className="mt-1 text-slate-800">{String(item.constraints || '-')}</p>
          </div>
          {Boolean(item.verification_notes) && (
            <div className="rounded border border-red-200 bg-red-50 p-3 text-red-800">
              <div className="font-semibold">Catatan Verifikasi Terakhir</div>
              <p className="mt-0.5">{String(item.verification_notes)}</p>
            </div>
          )}
        </div>

        {canDecide && (
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalMode('RETURN')}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              <XCircle className="h-4 w-4" />
              <span>Kembalikan dengan Catatan</span>
            </button>
            <button
              type="button"
              onClick={() => setModalMode('APPROVE')}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Setujui Realisasi</span>
            </button>
          </div>
        )}
      </div>

      <ConfirmModal
        open={modalMode !== null}
        title={modalMode === 'APPROVE' ? 'Setujui Realisasi' : 'Kembalikan Realisasi'}
        description={
          modalMode === 'APPROVE'
            ? 'Realisasi akan disetujui dan otomatis diperhitungkan dalam laporan final.'
            : 'Cantumkan alasan pengembalian agar PIC dapat memperbaiki data.'
        }
        confirmLabel={modalMode === 'APPROVE' ? 'Setujui' : 'Kembalikan'}
        variant={modalMode === 'APPROVE' ? 'primary' : 'danger'}
        requireReason={modalMode === 'RETURN'}
        reasonLabel="Catatan Verifikasi"
        onCancel={() => setModalMode(null)}
        onConfirm={handleDecision}
      />
    </div>
  );
}
