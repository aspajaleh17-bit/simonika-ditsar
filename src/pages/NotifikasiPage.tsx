import { useEffect, useState } from 'react';
import { Bell, Check, Mail, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

interface NotifItem {
  id: string;
  title: string;
  message: string;
  reminder_stage: string;
  target_route: string;
  period_label: string;
  due_date: string;
  is_read: number;
  created_at: string;
}

interface NotifLog {
  id: string;
  recipient_name: string;
  recipient_email: string;
  channel: string;
  delivery_status: string;
  detail: string;
  sent_at: string;
}

export function NotifikasiPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, selectedYear, selectedMonth, refreshMetadata } = useAuth();
  const [items, setItems] = useState<NotifItem[]>([]);
  const [logs, setLogs] = useState<NotifLog[]>([]);
  const [channelStatus, setChannelStatus] = useState<{
    inAppActive: boolean;
    emailConfigured: boolean;
    emailStatusLabel: string;
    whatsappStatus: string;
  } | null>(null);
  const [stage, setStage] = useState('H5');
  const [feedback, setFeedback] = useState('');

  const loadNotifications = async () => {
    const res = await apiRequest<{
      items: NotifItem[];
      logs: NotifLog[];
      channelStatus: typeof channelStatus;
    }>('/notifications');
    setItems(res.items);
    setLogs(res.logs);
    setChannelStatus(res.channelStatus);
  };

  useEffect(() => {
    void loadNotifications();
  }, []);

  const markRead = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    await loadNotifications();
    await refreshMetadata();
  };

  const runScheduler = async () => {
    setFeedback('');
    const res = await apiRequest<{ sentCount: number; emailConfigured: boolean }>(
      '/notifications/run-scheduler',
      {
        method: 'POST',
        body: JSON.stringify({ year: selectedYear, month: selectedMonth, stage }),
      }
    );
    setFeedback(
      `Penjadwal pengingat ${stage} selesai dijalankan: ${res.sentCount} ringkasan notifikasi diproses (1 ringkasan per PIC/hari).`
    );
    await loadNotifications();
    await refreshMetadata();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Notifikasi, Pengingat Otomatis & Eskalasi
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            Jadwal standar: Hari ke-1 (Awal), ke-3 (Lanjutan), ke-5 (Tenggat), ke-6 (Eskalasi Verifikator), ke-8 (Eskalasi Direktur). Satu ringkasan harian per PIC.
          </p>
        </div>

        {(user?.role === 'ADMIN_SISTEM' || user?.role === 'VERIFIKATOR') && (
          <div className="flex items-center gap-2">
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              aria-label="Tahap jadwal pengingat"
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium"
            >
              <option value="H1">Hari ke-1 (Awal)</option>
              <option value="H3">Hari ke-3 (Lanjutan)</option>
              <option value="H5">Hari ke-5 (Tenggat)</option>
              <option value="H6">Hari ke-6 (Eskalasi Verifikator)</option>
              <option value="H8">Hari ke-8 (Eskalasi Direktur)</option>
            </select>
            <button
              type="button"
              onClick={() => void runScheduler()}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Jalankan Pengingat</span>
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {/* Channel Configuration Status (Honest Reporting) */}
      {channelStatus && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Bell className="h-4 w-4 text-emerald-700" />
              <span>Kanal In-App</span>
            </div>
            <p className="mt-1 text-slate-600">Aktif · Ringkasan harian terkirim ke kotak masuk sistem.</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Mail className="h-4 w-4 text-blue-700" />
              <span>Kanal Email (SMTP)</span>
            </div>
            <p className="mt-1 text-slate-600">{channelStatus.emailStatusLabel}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs">
            <div className="font-semibold text-slate-900">Integrasi WhatsApp Resmi</div>
            <p className="mt-1 text-slate-600">
              Status arsitektur: <span className="font-mono">{channelStatus.whatsappStatus}</span> (disiapkan untuk Rilis 2).
            </p>
          </div>
        </div>
      )}

      {/* Inbox */}
      <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-700">
          Kotak Masuk Notifikasi Anda ({items.length})
        </div>
        {items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada notifikasi pada kotak masuk Anda.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {items.map((n) => (
              <div
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-4 px-5 py-4 text-xs ${
                  n.is_read === 0 ? 'bg-blue-50/40' : 'bg-white'
                }`}
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                      {n.reminder_stage}
                    </span>
                    <span className="font-semibold text-slate-900">{n.title}</span>
                    {n.is_read === 0 && (
                      <span className="text-[11px] font-semibold text-blue-700">Baru</span>
                    )}
                  </div>
                  <p className="text-slate-700">{n.message}</p>
                  <div className="text-[11px] text-slate-500">
                    Periode: {n.period_label} · Tenggat: <span className="font-mono">{n.due_date}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(n.target_route)}
                    className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Buka Halaman Terkait
                  </button>
                  {n.is_read === 0 && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Tandai Dibaca</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Delivery Logs (Verifikator / Admin) */}
      {logs.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-700">
            Riwayat Pengiriman Notifikasi
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Waktu</th>
                  <th className="px-4 py-2.5 font-semibold">Penerima</th>
                  <th className="px-4 py-2.5 font-semibold">Kanal</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {l.sent_at.slice(0, 16).replace('T', ' ')}
                    </td>
                    <td className="px-4 py-2 text-slate-800">{l.recipient_name}</td>
                    <td className="px-4 py-2 font-mono">{l.channel}</td>
                    <td className="px-4 py-2">
                      <span
                        className={`font-semibold ${
                          l.delivery_status === 'TERKIRIM' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {l.delivery_status}
                      </span>
                    </td>
                    <td className="px-4 py-2 text-slate-600">{l.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
