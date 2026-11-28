import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { ROLE_LABELS, type UserSession } from '../shared/types';

export function ProfilePage() {
  const { user, updateUserLocal } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [nip, setNip] = useState(user?.nip ?? '');
  const [jabatan, setJabatan] = useState(user?.jabatan ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiRequest<{ user: UserSession }>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, nip, jabatan, newPassword: newPassword || undefined }),
      });
      updateUserLocal(res.user);
      setNewPassword('');
      setFeedback({ type: 'ok', text: 'Profil pengguna berhasil diperbarui.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal memperbarui profil.' });
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">Profil Pengguna</h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Informasi identitas akun dan pengaturan kata sandi pribadi. Peran dan unit kerja dikelola oleh Admin Sistem.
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

      <form onSubmit={handleSave} className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Alamat Email</div>
            <div className="mt-1 font-medium text-slate-900">{user.email}</div>
          </div>
          <div>
            <div className="text-slate-500">Peran & Unit Kerja</div>
            <div className="mt-1 font-medium text-slate-900">
              {ROLE_LABELS[user.role]} {user.subditName ? `· ${user.subditName}` : ''}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-200 pt-4 space-y-3">
          <div>
            <label htmlFor="prof-name" className="block text-xs font-medium text-slate-700">
              Nama Lengkap
            </label>
            <input
              id="prof-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="prof-nip" className="block text-xs font-medium text-slate-700">
                NIP
              </label>
              <input
                id="prof-nip"
                type="text"
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label htmlFor="prof-jabatan" className="block text-xs font-medium text-slate-700">
                Jabatan
              </label>
              <input
                id="prof-jabatan"
                type="text"
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="prof-pass" className="block text-xs font-medium text-slate-700">
              Kata Sandi Baru (opsional, minimal 8 karakter)
            </label>
            <input
              id="prof-pass"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Kosongkan jika tidak ingin mengubah"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Simpan Profil</span>
          </button>
        </div>
      </form>
    </div>
  );
}
