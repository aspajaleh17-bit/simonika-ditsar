import React, { useEffect, useState } from 'react';
import { Download, Eye, FileUp } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadPrivateFile } from '../lib/api';
import { MONTHS_ID } from '../shared/types';

interface RequiredDocRow {
  id: string;
  document_name: string;
  subdit_id: string;
  subdit_name: string;
  subdit_short_name: string;
  due_date: string;
  requires_signature: number;
  signature_verified: number;
  status: string;
  is_permanently_late: number;
  allowed_formats: string;
  current_file_id: string | null;
  version: number | null;
  original_filename: string | null;
  file_format: string | null;
  uploaded_at: string | null;
  uploader_name: string | null;
  rejection_notes: string;
}

export function DataDukungPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, subdits, selectedYear, selectedMonth } = useAuth();
  const [subditFilter, setSubditFilter] = useState('ALL');
  const [docs, setDocs] = useState<RequiredDocRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadDocs = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ documents: RequiredDocRow[] }>(
        `/documents?year=${selectedYear}&month=${selectedMonth}&subditId=${encodeURIComponent(subditFilter)}`
      );
      setDocs(res.documents);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDocs();
  }, [selectedYear, selectedMonth, subditFilter]);

  const handleFileUpload = async (docId: string, file: File | undefined) => {
    if (!file) return;
    setFeedback(null);
    setUploadingId(docId);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await apiRequest<{ version: number; isLate: boolean }>(`/documents/${docId}/upload`, {
        method: 'POST',
        body: form,
      });
      setFeedback({
        type: 'ok',
        text: `Dokumen berhasil diunggah (Versi ${res.version})${
          res.isLate ? ' — ditandai terlambat karena melewati tenggat.' : '.'
        }`,
      });
      await loadDocs();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal mengunggah berkas.' });
    } finally {
      setUploadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Pengelolaan Dokumen Data Dukung
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Daftar dokumen wajib otomatis berdasarkan template unit untuk periode{' '}
            <span className="font-medium text-slate-800">
              {MONTHS_ID[selectedMonth - 1]} {selectedYear}
            </span>
            . Disimpan dalam penyimpanan privat terautentikasi.
          </p>
        </div>

        {user?.role !== 'PIC_SUBDIT' && (
          <select
            value={subditFilter}
            onChange={(e) => setSubditFilter(e.target.value)}
            aria-label="Filter subdit dokumen"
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

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-3 font-semibold">Nama Dokumen</th>
                <th className="px-4 py-3 font-semibold">Unit Kerja</th>
                <th className="px-4 py-3 font-semibold">Tenggat</th>
                <th className="px-4 py-3 font-semibold">Tgl Unggah & Pengunggah</th>
                <th className="px-4 py-3 font-semibold">Format / Versi</th>
                <th className="px-4 py-3 font-semibold">Tanda Tangan</th>
                <th className="px-4 py-3 font-semibold">Status Verifikasi</th>
                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Memuat daftar dokumen wajib...
                  </td>
                </tr>
              ) : docs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Belum ada template dokumen wajib aktif pada periode ini.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => {
                  const canUpload =
                    user?.role === 'PIC_SUBDIT'
                      ? user.subditId === doc.subdit_id
                      : user?.role === 'VERIFIKATOR';
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 max-w-[260px]">
                        <div className="font-medium text-slate-900">{doc.document_name}</div>
                        {doc.rejection_notes && (
                          <div className="mt-1 text-[11px] text-red-700">
                            Catatan: {doc.rejection_notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {doc.subdit_short_name}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums whitespace-nowrap">
                        <div>{doc.due_date}</div>
                        {doc.is_permanently_late === 1 && (
                          <span className="text-[11px] font-sans font-semibold text-amber-800">
                            Terlambat Permanen
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {doc.uploaded_at ? (
                          <>
                            <div className="font-mono text-[11px]">
                              {doc.uploaded_at.slice(0, 10)}
                            </div>
                            <div className="text-[11px]">{doc.uploader_name}</div>
                          </>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono text-slate-800">
                          {doc.file_format ? `${doc.file_format} · v${doc.version}` : doc.allowed_formats}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {doc.requires_signature === 1 ? (
                          doc.signature_verified === 1 ? (
                            <span className="text-emerald-700 font-medium">TTD Terverifikasi</span>
                          ) : (
                            <span className="text-amber-800 font-medium">Wajib TTD</span>
                          )
                        ) : (
                          <span className="text-slate-500">Tidak Wajib</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={doc.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canUpload && (
                            <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-blue-600 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-100 whitespace-nowrap">
                              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{uploadingId === doc.id ? 'Mengunggah...' : doc.current_file_id ? 'Ganti' : 'Unggah'}</span>
                              <input
                                type="file"
                                className="sr-only"
                                accept=".pdf,.xlsx,.xls,.docx,.doc,.png,.jpg"
                                disabled={uploadingId === doc.id}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                  const f = e.target.files?.[0];
                                  void handleFileUpload(doc.id, f);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          )}
                          {doc.current_file_id && (
                            <button
                              type="button"
                              onClick={() =>
                                void downloadPrivateFile(
                                  doc.current_file_id!,
                                  doc.original_filename || 'dokumen-dukung'
                                )
                              }
                              aria-label={`Unduh ${doc.document_name}`}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigate(`/data-dukung/${doc.id}`)}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Detail</span>
                          </button>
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
    </div>
  );
}
