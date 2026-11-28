import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Eye, XCircle } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MONTHS_ID } from '../shared/types';

interface VerifRealization {
  id: string;
  indicator_id: string;
  code: string;
  indicator_name: string;
  subdit_name: string;
  subdit_short_name: string;
  target_value: number;
  realization_value: number;
  capaian_percent: number;
  status_capaian: string;
  workflow_status: string;
  pic_name: string;
  submitted_by: string;
  submitted_at: string;
  queueAgeDays: number;
  isSlaBreached: boolean;
  evaluation: string;
  constraints: string;
  verification_notes: string;
}

interface VerifDoc {
  id: string;
  document_name: string;
  subdit_short_name: string;
  status: string;
  requires_signature: number;
  signature_verified: number;
  pic_name: string;
  uploaded_by: string;
  uploaded_at: string;
  queueAgeDays: number;
  isSlaBreached: boolean;
}

export function VerifikasiPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, selectedYear, selectedMonth } = useAuth();
  const [tab, setTab] = useState<'REALIZATIONS' | 'DOCUMENTS'>('REALIZATIONS');
  const [realizations, setRealizations] = useState<VerifRealization[]>([]);
  const [documents, setDocuments] = useState<VerifDoc[]>([]);
  const [slaDays, setSlaDays] = useState(2);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [actionModal, setActionModal] = useState<{
    kind: 'REALIZATION' | 'DOCUMENT';
    id: string;
    title: string;
    decision: 'APPROVE' | 'RETURN';
  } | null>(null);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        slaDays: number;
        realizations: VerifRealization[];
        documents: VerifDoc[];
      }>(`/verifications?year=${selectedYear}&month=${selectedMonth}`);
      setSlaDays(res.slaDays);
      setRealizations(res.realizations);
      setDocuments(res.documents);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadQueue();
  }, [selectedYear, selectedMonth]);

  const executeDecision = async (reason: string) => {
    if (!actionModal) return;
    setFeedback(null);
    try {
      if (actionModal.kind === 'REALIZATION') {
        await apiRequest(`/verifications/realization/${actionModal.id}`, {
          method: 'POST',
          body: JSON.stringify({
            decision: actionModal.decision === 'APPROVE' ? 'DISETUJUI' : 'DIKEMBALIKAN',
            notes: reason,
          }),
        });
      } else {
        await apiRequest(`/verifications/document/${actionModal.id}`, {
          method: 'POST',
          body: JSON.stringify({
            decision: actionModal.decision === 'APPROVE' ? 'SESUAI' : 'KURANG_DITOLAK',
            notes: reason,
            signatureVerified: true,
          }),
        });
      }
      setFeedback({
        type: 'ok',
        text:
          actionModal.decision === 'APPROVE'
            ? 'Pengajuan berhasil disetujui.'
            : 'Pengajuan dikembalikan dengan catatan perbaikan.',
      });
      setActionModal(null);
      await loadQueue();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memproses verifikasi.' });
      setActionModal(null);
    }
  };

  const pendingRealCount = realizations.filter((r) => r.workflow_status === 'DIAJUKAN').length;
  const pendingDocCount = documents.filter((d) => d.status === 'MENUNGGU_VERIFIKASI').length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Antrean Verifikasi Kinerja & Dokumen ({MONTHS_ID[selectedMonth - 1]} {selectedYear})
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          SLA pemeriksaan maksimal <span className="font-mono font-semibold">{slaDays} hari kerja</span>. Verifikator dilarang menyetujui pengajuan miliknya sendiri.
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

      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('REALIZATIONS')}
          className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            tab === 'REALIZATIONS'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Realisasi Diajukan ({pendingRealCount} menunggu / {realizations.length} total)
        </button>
        <button
          type="button"
          onClick={() => setTab('DOCUMENTS')}
          className={`border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
            tab === 'DOCUMENTS'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Dokumen Menunggu Verifikasi ({pendingDocCount} menunggu / {documents.length} total)
        </button>
      </div>

      {tab === 'REALIZATIONS' ? (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">IKK</th>
                  <th className="px-4 py-3 font-semibold">Subdit & PIC</th>
                  <th className="px-4 py-3 font-semibold text-right">Target / Realisasi</th>
                  <th className="px-4 py-3 font-semibold text-right">Capaian</th>
                  <th className="px-4 py-3 font-semibold">Tgl Pengajuan & SLA</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Memuat antrean verifikasi...
                    </td>
                  </tr>
                ) : realizations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      Belum ada pengajuan realisasi pada periode ini.
                    </td>
                  </tr>
                ) : (
                  realizations.map((r) => {
                    const isSelf = r.submitted_by === user?.id;
                    const canDecide = user?.role === 'VERIFIKATOR' && !isSelf && r.workflow_status === 'DIAJUKAN';
                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 max-w-[260px]">
                          <div className="font-mono text-[11px] text-slate-500">{r.code}</div>
                          <div className="font-medium text-slate-900">{r.indicator_name}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{r.subdit_short_name}</div>
                          <div className="text-[11px] text-slate-500">{r.pic_name || '-'}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          {r.target_value ?? '-'} / {r.realization_value ?? '-'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                          {r.capaian_percent !== null ? `${r.capaian_percent}%` : '-'}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-[11px] text-slate-700">
                            {r.submitted_at ? r.submitted_at.slice(0, 10) : '-'}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1 text-[11px]">
                            <Clock className="h-3 w-3 text-slate-400" />
                            <span className={r.isSlaBreached ? 'font-semibold text-red-700' : 'text-slate-500'}>
                              {r.queueAgeDays} hari kerja {r.isSlaBreached ? '(Melewati SLA)' : ''}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={r.workflow_status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onNavigate(`/verifikasi/realization/${r.id}`)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Detail</span>
                            </button>
                            {canDecide && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      kind: 'REALIZATION',
                                      id: r.id,
                                      title: r.indicator_name,
                                      decision: 'APPROVE',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>Setujui</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionModal({
                                      kind: 'REALIZATION',
                                      id: r.id,
                                      title: r.indicator_name,
                                      decision: 'RETURN',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-100"
                                >
                                  <XCircle className="h-3.5 w-3.5" />
                                  <span>Kembalikan</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nama Dokumen</th>
                  <th className="px-4 py-3 font-semibold">Unit Kerja & PIC</th>
                  <th className="px-4 py-3 font-semibold">Tgl Unggah & SLA</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {documents.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{d.document_name}</td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{d.subdit_short_name}</div>
                      <div className="text-[11px] text-slate-500">{d.pic_name || '-'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono text-[11px]">{d.uploaded_at?.slice(0, 10) ?? '-'}</div>
                      <div className={`text-[11px] ${d.isSlaBreached ? 'font-semibold text-red-700' : 'text-slate-500'}`}>
                        {d.queueAgeDays} hari kerja {d.isSlaBreached ? '(Melewati SLA)' : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onNavigate(`/data-dukung/${d.id}`)}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Periksa Dokumen</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={actionModal !== null}
        title={
          actionModal?.decision === 'APPROVE'
            ? 'Setujui Pengajuan Realisasi'
            : 'Kembalikan Pengajuan Realisasi'
        }
        description={
          actionModal?.decision === 'APPROVE'
            ? `Pengajuan "${actionModal.title}" akan disetujui dan masuk ke laporan kinerja resmi.`
            : `Wajib mencantumkan catatan perbaikan untuk pengajuan "${actionModal?.title}".`
        }
        confirmLabel={actionModal?.decision === 'APPROVE' ? 'Setujui' : 'Kembalikan'}
        variant={actionModal?.decision === 'APPROVE' ? 'primary' : 'danger'}
        requireReason={actionModal?.decision === 'RETURN'}
        reasonLabel="Catatan Verifikasi"
        onCancel={() => setActionModal(null)}
        onConfirm={executeDecision}
      />
    </div>
  );
}
