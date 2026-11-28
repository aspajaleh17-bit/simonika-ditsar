import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Download, FileUp, XCircle } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadPrivateFile } from '../lib/api';

interface DocumentDetailResponse {
  document: {
    id: string;
    document_name: string;
    subdit_id: string;
    subdit_name: string;
    year: number;
    month: number;
    due_date: string;
    requires_signature: number;
    signature_verified: number;
    status: string;
    is_permanently_late: number;
    allowed_formats: string;
    rejection_notes: string;
  };
  versions: Array<{
    id: string;
    version: number;
    original_filename: string;
    file_format: string;
    file_size: number;
    uploader_name: string;
    uploaded_at: string;
    is_current: number;
  }>;
  history: Array<{
    id: string;
    action: string;
    actor_name: string;
    actor_role: string;
    notes: string;
    created_at: string;
  }>;
}

export function DetailDokumenPage({
  docId,
  onNavigate,
}: {
  docId: string;
  onNavigate: (path: string) => void;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<DocumentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sigChecked, setSigChecked] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);

  const loadDetail = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DocumentDetailResponse>(`/documents/${encodeURIComponent(docId)}`);
      setData(res);
      setSigChecked(res.document.signature_verified === 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail dokumen.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
  }, [docId]);

  const handleUploadReplacement = async (file: File | undefined) => {
    if (!file) return;
    setFeedback(null);
    const form = new FormData();
    form.append('file', file);
    try {
      await apiRequest(`/documents/${docId}/upload`, { method: 'POST', body: form });
      setFeedback({ type: 'ok', text: 'Versi baru dokumen berhasil diunggah.' });
      await loadDetail();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunggah dokumen.' });
    }
  };

  const handleVerify = async (decision: 'SESUAI' | 'KURANG_DITOLAK', notes = '') => {
    setFeedback(null);
    try {
      await apiRequest(`/verifications/document/${docId}`, {
        method: 'POST',
        body: JSON.stringify({ decision, notes, signatureVerified: sigChecked }),
      });
      setFeedback({
        type: 'ok',
        text:
          decision === 'SESUAI'
            ? 'Dokumen data dukung dinyatakan SESUAI.'
            : 'Dokumen dikembalikan dengan catatan kekurangan.',
      });
      setRejectOpen(false);
      await loadDetail();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memverifikasi dokumen.' });
      setRejectOpen(false);
    }
  };

  if (loading) return <div className="p-6 text-sm text-slate-500">Memuat informasi dokumen...</div>;
  if (error || !data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => onNavigate('/data-dukung')}
          className="inline-flex items-center gap-1.5 text-sm text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Data Dukung</span>
        </button>
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      </div>
    );
  }

  const { document: doc, versions, history } = data;
  const canUpload =
    user?.role === 'PIC_SUBDIT' ? user.subditId === doc.subdit_id : user?.role === 'VERIFIKATOR';

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={() => onNavigate('/data-dukung')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Kembali ke Data Dukung</span>
        </button>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">
              {doc.subdit_name} · Periode {doc.month}/{doc.year} · Tenggat{' '}
              <span className="font-mono">{doc.due_date}</span>
            </div>
            <h1 className="mt-1 font-display text-xl font-bold text-slate-900">{doc.document_name}</h1>
          </div>
          <StatusBadge status={doc.status} />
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Version History */}
        <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold text-slate-900">
              Riwayat Versi Berkas ({versions.length})
            </h2>
            {canUpload && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800">
                <FileUp className="h-3.5 w-3.5" />
                <span>Unggah Versi Pengganti</span>
                <input
                  type="file"
                  className="sr-only"
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    void handleUploadReplacement(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>

          {versions.length === 0 ? (
            <div className="rounded border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              Belum ada berkas yang diunggah untuk dokumen ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {versions.map((v) => (
                <div key={v.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">
                      Versi {v.version} — {v.original_filename}{' '}
                      {v.is_current === 1 && (
                        <span className="ml-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] text-blue-700">
                          Aktif
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-slate-500">
                      Diunggah oleh {v.uploader_name} ·{' '}
                      <span className="font-mono">{v.uploaded_at.slice(0, 16).replace('T', ' ')}</span> ·{' '}
                      {(v.file_size / 1024).toFixed(1)} KB ({v.file_format})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void downloadPrivateFile(v.id, v.original_filename)}
                    className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh Privat</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Verification Panel */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Pemeriksaan & Verifikasi Dokumen
          </h2>
          <div className="text-xs space-y-2 text-slate-600">
            <div>
              Format Diizinkan: <span className="font-mono font-medium text-slate-900">{doc.allowed_formats}</span>
            </div>
            <div>
              Status Keterlambatan:{' '}
              <span className="font-medium text-slate-900">
                {doc.is_permanently_late === 1 ? 'Terlambat Permanen' : 'Tepat Waktu / Dalam Tenggat'}
              </span>
            </div>
            {doc.rejection_notes && (
              <div className="rounded border border-red-200 bg-red-50 p-2.5 text-red-800">
                <div className="font-semibold">Catatan Kekurangan:</div>
                <div>{doc.rejection_notes}</div>
              </div>
            )}
          </div>

          {user?.role === 'VERIFIKATOR' && versions.length > 0 && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              {doc.requires_signature === 1 && (
                <label className="flex items-start gap-2 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sigChecked}
                    onChange={(e) => setSigChecked(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <span>
                    Saya telah memeriksa dan memastikan dokumen memuat tanda tangan/pengesahan pejabat berwenang.
                  </span>
                </label>
              )}

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void handleVerify('SESUAI')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Tetapkan Sesuai</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRejectOpen(true)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
                >
                  <XCircle className="h-4 w-4" />
                  <span>Tolak / Kembalikan (Kurang)</span>
                </button>
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div className="border-t border-slate-200 pt-4">
              <h3 className="text-xs font-semibold text-slate-700 mb-2">Riwayat Pemeriksaan</h3>
              <div className="space-y-2 text-xs">
                {history.map((h) => (
                  <div key={h.id} className="rounded bg-slate-50 p-2">
                    <div className="font-medium text-slate-900">
                      {h.action} oleh {h.actor_name}
                    </div>
                    {h.notes && <div className="text-slate-600 mt-0.5">{h.notes}</div>}
                    <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                      {h.created_at.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={rejectOpen}
        title="Tolak / Kembalikan Dokumen"
        description="Wajib mencantumkan catatan kekurangan agar PIC Subdit dapat memperbaiki dan mengunggah ulang versi revisi."
        confirmLabel="Kembalikan Dokumen"
        variant="danger"
        requireReason
        reasonLabel="Catatan Kekurangan"
        onCancel={() => setRejectOpen(false)}
        onConfirm={async (notes) => {
          await handleVerify('KURANG_DITOLAK', notes);
        }}
      />
    </div>
  );
}
