import React, { useEffect, useState } from 'react';
import { Lock, LogIn, ShieldCheck } from 'lucide-react';
import { DirectorateCrest } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { ROLE_LABELS, type RoleCode } from '../shared/types';

interface DemoAccount {
  id: string;
  name: string;
  email: string;
  jabatan: string;
  role_code: RoleCode;
  subdit_short: string | null;
}

export function LoginPage() {
  const { loginWithPassword, loginWithDemoAccount } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccount[]>([]);

  useEffect(() => {
    apiRequest<{ accounts: DemoAccount[] }>('/auth/demo-accounts')
      .then((res) => setDemoAccounts(res.accounts))
      .catch(() => setDemoAccounts([]));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await loginWithPassword(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (userId: string) => {
    setError('');
    setLoading(true);
    try {
      await loginWithDemoAccount(userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun demo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-8 px-4">
      <div className="mx-auto w-full max-w-4xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm grid grid-cols-1 lg:grid-cols-12">
        {/* Institutional Identity Panel */}
        <div className="lg:col-span-5 bg-[#0B1F3A] p-8 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3">
              <DirectorateCrest />
              <div>
                <div className="font-display text-base font-bold tracking-tight">
                  SIMONIKA DITSAR
                </div>
                <div className="text-xs text-blue-200">
                  Kementerian Perhubungan RI
                </div>
              </div>
            </div>

            <h1 className="mt-8 font-display text-2xl font-bold leading-snug text-white">
              Sistem Monitoring Capaian Kinerja
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Direktorat Sarana Perkeretaapian · Direktorat Jenderal Perkeretaapian.
              Pengelolaan target IKK, verifikasi data dukung, pemantauan ambang
              90–110%, dan tindak lanjut penyimpangan kinerja.
            </p>
          </div>

          <div className="mt-8 border-t border-white/15 pt-4 text-xs text-slate-300 space-y-1.5">
            <div className="flex items-center gap-2 font-medium text-white">
              <ShieldCheck className="h-4 w-4 text-blue-300" aria-hidden="true" />
              <span>Pembatasan Akses Berbasis Peran</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Setiap unit pelapor hanya mengakses data unit kerjanya. Persetujuan
              realisasi dan dokumen dilakukan terpisah oleh Verifikator.
            </p>
          </div>
        </div>

        {/* Login Form & Demo Switcher */}
        <div className="lg:col-span-7 p-8">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Masuk ke Aplikasi
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Gunakan akun instansi Anda atau pilih akun simulasi pengujian (DEMO).
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-700">
                Alamat Email Kedinasan
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@dephub.go.id"
                className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                Kata Sandi
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <Lock
                  className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-blue-400 transition-colors"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{loading ? 'Memverifikasi...' : 'Masuk'}</span>
            </button>
          </form>

          {/* Demo Role Access */}
          {demoAccounts.length > 0 && (
            <div className="mt-7 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Akses Cepat Akun Pengujian (DEMO)
                </h3>
                <span className="text-[11px] text-slate-500">Data contoh 2027</span>
              </div>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDemoLogin(acc.id)}
                    className="flex flex-col items-start rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-blue-400 hover:bg-blue-50/50 transition-colors"
                  >
                    <span className="text-xs font-semibold text-slate-900 truncate w-full">
                      {acc.name}
                    </span>
                    <span className="text-[11px] text-slate-600 truncate w-full">
                      {ROLE_LABELS[acc.role_code]}
                      {acc.subdit_short ? ` · ${acc.subdit_short}` : ''}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
