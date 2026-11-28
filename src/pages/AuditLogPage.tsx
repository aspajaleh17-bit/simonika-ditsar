import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AuditRow {
  id: string;
  user_name: string;
  user_role: string;
  activity_type: string;
  object_type: string;
  object_id: string;
  old_value: string | null;
  new_value: string | null;
  ip_address: string;
  created_at: string;
}

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ logs: AuditRow[]; totalPages: number; total: number }>(
      `/audit-logs?page=${page}&limit=20&q=${encodeURIComponent(q)}`
    )
      .then((res) => {
        if (active) {
          setLogs(res.logs);
          setTotalPages(res.totalPages);
          setTotal(res.total);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Riwayat Aktivitas (Audit Trail Append-Only)
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Seluruh perubahan penting terekam secara permanen (append-only) dan tidak dapat diubah atau dihapus oleh siapapun termasuk Admin.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Cari pengguna atau aktivitas..."
            aria-label="Cari riwayat aktivitas"
            className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm"
          />
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-3 font-semibold">Waktu</th>
                <th className="px-4 py-3 font-semibold">Pengguna & Peran</th>
                <th className="px-4 py-3 font-semibold">Aktivitas</th>
                <th className="px-4 py-3 font-semibold">Objek</th>
                <th className="px-4 py-3 font-semibold">Nilai Baru</th>
                <th className="px-4 py-3 font-semibold">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Memuat audit log...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Belum ada catatan aktivitas yang cocok.
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {l.created_at.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{l.user_name}</div>
                      <div className="text-[11px] text-slate-500">{l.user_role}</div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-blue-800 whitespace-nowrap">
                      {l.activity_type}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                      {l.object_type} ({l.object_id.slice(0, 14)})
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-600 max-w-[260px] truncate">
                      {l.new_value ?? '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{l.ip_address || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <div>Total {total} catatan aktivitas</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Sebelumnya</span>
            </button>
            <span className="font-mono tabular-nums">
              Hal {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
