import React, { useEffect, useState } from 'react';
import { Lock, Plus, Save, Unlock } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { MONTHS_ID, ROLE_LABELS, type RoleCode } from '../shared/types';

export function SettingsPages({
  subPath,
  onNavigate,
}: {
  subPath: string;
  onNavigate: (path: string) => void;
}) {
  const { user, subdits, selectedYear, refreshMetadata } = useAuth();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const tabs = [
    { path: '/pengaturan/pengguna', label: 'Manajemen Pengguna', roles: ['ADMIN_SISTEM'] },
    { path: '/pengaturan/subdit', label: 'Master Subdit', roles: ['ADMIN_SISTEM'] },
    { path: '/pengaturan/ikk', label: 'Master Sasaran & IKK', roles: ['ADMIN_SISTEM', 'VERIFIKATOR'] },
    { path: '/pengaturan/template', label: 'Template Dokumen', roles: ['ADMIN_SISTEM'] },
    { path: '/pengaturan/konfigurasi', label: 'Konfigurasi Sistem', roles: ['ADMIN_SISTEM', 'VERIFIKATOR'] },
    { path: '/pengaturan/periode', label: 'Periode Kinerja', roles: ['ADMIN_SISTEM', 'VERIFIKATOR'] },
  ].filter((t) => user && t.roles.includes(user.role));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-xl font-bold text-slate-900">
          Pengaturan Master Data & Konfigurasi Sistem
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          Pengelolaan pengguna, unit kerja, daftar IKK, template dokumen wajib, ambang batas, dan siklus periode.
        </p>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.path}
            type="button"
            onClick={() => {
              setFeedback(null);
              onNavigate(t.path);
            }}
            className={`border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subPath === t.path
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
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

      {subPath === '/pengaturan/pengguna' && user?.role === 'ADMIN_SISTEM' && (
        <UsersSettingsSection subdits={subdits} setFeedback={setFeedback} />
      )}
      {subPath === '/pengaturan/subdit' && user?.role === 'ADMIN_SISTEM' && (
        <SubditSettingsSection setFeedback={setFeedback} refreshMetadata={refreshMetadata} />
      )}
      {subPath === '/pengaturan/ikk' && (
        <IndicatorSettingsSection
          year={selectedYear}
          subdits={subdits}
          setFeedback={setFeedback}
        />
      )}
      {subPath === '/pengaturan/template' && user?.role === 'ADMIN_SISTEM' && (
        <TemplateSettingsSection subdits={subdits} setFeedback={setFeedback} />
      )}
      {subPath === '/pengaturan/konfigurasi' && (
        <ConfigSettingsSection setFeedback={setFeedback} refreshMetadata={refreshMetadata} />
      )}
      {subPath === '/pengaturan/periode' && (
        <PeriodSettingsSection year={selectedYear} userRole={user?.role} setFeedback={setFeedback} />
      )}
    </div>
  );
}

function UsersSettingsSection({
  subdits,
  setFeedback,
}: {
  subdits: Array<{ id: string; name: string }>;
  setFeedback: (f: { type: 'ok' | 'err'; text: string } | null) => void;
}) {
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [nip, setNip] = useState('');
  const [jabatan, setJabatan] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode>('PIC_SUBDIT');
  const [subditId, setSubditId] = useState(subdits[0]?.id ?? '');
  const [password, setPassword] = useState('');

  const loadUsers = async () => {
    const res = await apiRequest<{ users: Array<Record<string, unknown>> }>('/admin/users');
    setUsers(res.users);
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify({ name, email, nip, jabatan, roleCode, subditId, password }),
      });
      setFeedback({ type: 'ok', text: `Pengguna ${name} berhasil ditambahkan.` });
      setName('');
      setEmail('');
      setNip('');
      setJabatan('');
      setPassword('');
      await loadUsers();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menambah pengguna.' });
    }
  };

  const toggleActive = async (id: string, currentActive: number) => {
    await apiRequest(`/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: currentActive !== 1 }),
    });
    await loadUsers();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleCreate} className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <h2 className="font-display text-sm font-bold text-slate-900">Tambah Pengguna Baru</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            placeholder="Nama Lengkap"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="email"
            required
            placeholder="Email Kedinasan"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Kata Sandi Awal (min. 8 karakter)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            placeholder="NIP"
            value={nip}
            onChange={(e) => setNip(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <select
            value={roleCode}
            onChange={(e) => setRoleCode(e.target.value as RoleCode)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          >
            {(Object.keys(ROLE_LABELS) as RoleCode[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          {roleCode === 'PIC_SUBDIT' ? (
            <select
              value={subditId}
              onChange={(e) => setSubditId(e.target.value)}
              className="rounded-md border border-slate-300 px-3 py-2 text-xs"
            >
              {subdits.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              placeholder="Jabatan"
              value={jabatan}
              onChange={(e) => setJabatan(e.target.value)}
              className="rounded-md border border-slate-300 px-3 py-2 text-xs"
            />
          )}
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Simpan Pengguna</span>
          </button>
        </div>
      </form>

      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
            <tr>
              <th className="px-4 py-3 font-semibold">Nama & Email</th>
              <th className="px-4 py-3 font-semibold">Peran</th>
              <th className="px-4 py-3 font-semibold">Unit Kerja</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {users.map((u) => (
              <tr key={String(u.id)}>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{String(u.name)}</div>
                  <div className="text-[11px] text-slate-500">{String(u.email)}</div>
                </td>
                <td className="px-4 py-3">{ROLE_LABELS[u.role_code as RoleCode] ?? String(u.role_code)}</td>
                <td className="px-4 py-3">{String(u.subdit_name ?? 'Lintas Direktorat')}</td>
                <td className="px-4 py-3">
                  <span className={Number(u.is_active) === 1 ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                    {Number(u.is_active) === 1 ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => void toggleActive(String(u.id), Number(u.is_active))}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {Number(u.is_active) === 1 ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SubditSettingsSection({
  setFeedback,
  refreshMetadata,
}: {
  setFeedback: (f: { type: 'ok' | 'err'; text: string } | null) => void;
  refreshMetadata: () => Promise<void>;
}) {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');

  const load = async () => {
    const res = await apiRequest<{ items: Array<Record<string, unknown>> }>('/admin/subdits');
    setItems(res.items);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/subdits', {
        method: 'POST',
        body: JSON.stringify({ code, name, shortName }),
      });
      setCode('');
      setName('');
      setShortName('');
      setFeedback({ type: 'ok', text: 'Unit kerja baru berhasil ditambahkan.' });
      await load();
      await refreshMetadata();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menambah subdit.' });
    }
  };

  const toggleStatus = async (id: string, active: number) => {
    await apiRequest(`/admin/subdits/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: active !== 1 }),
    });
    await load();
    await refreshMetadata();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="rounded-lg border border-slate-200 bg-white p-5 flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-700">Kode Unit</label>
          <input
            type="text"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="SUB-..."
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
          />
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-slate-700">Nama Unit Kerja Lengkap</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700">Nama Singkat</label>
          <input
            type="text"
            required
            value={shortName}
            onChange={(e) => setShortName(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
        >
          Tambah Unit
        </button>
      </form>

      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
            <tr>
              <th className="px-4 py-3 font-semibold">Kode</th>
              <th className="px-4 py-3 font-semibold">Nama Unit Pelapor</th>
              <th className="px-4 py-3 font-semibold">Nama Singkat</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 font-semibold text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((s) => (
              <tr key={String(s.id)}>
                <td className="px-4 py-3 font-mono font-semibold">{String(s.code)}</td>
                <td className="px-4 py-3 font-medium text-slate-900">{String(s.name)}</td>
                <td className="px-4 py-3">{String(s.short_name)}</td>
                <td className="px-4 py-3">{Number(s.is_active) === 1 ? 'Aktif' : 'Nonaktif'}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => void toggleStatus(String(s.id), Number(s.is_active))}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                  >
                    {Number(s.is_active) === 1 ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function IndicatorSettingsSection({
  year,
  subdits,
  setFeedback,
}: {
  year: number;
  subdits: Array<{ id: string; name: string }>;
  setFeedback: (f: { type: 'ok' | 'err'; text: string } | null) => void;
}) {
  const [sasarans, setSasarans] = useState<Array<Record<string, unknown>>>([]);
  const [indicators, setIndicators] = useState<Array<Record<string, unknown>>>([]);
  const [sasaranId, setSasaranId] = useState('');
  const [subditId, setSubditId] = useState(subdits[0]?.id ?? '');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('%');
  const [annualTarget, setAnnualTarget] = useState('90');
  const [frequencyCode, setFrequencyCode] = useState('BULANAN');

  const load = async () => {
    const res = await apiRequest<{
      sasarans: Array<Record<string, unknown>>;
      indicators: Array<Record<string, unknown>>;
    }>(`/admin/indicators?year=${year}`);
    setSasarans(res.sasarans);
    setIndicators(res.indicators);
    if (!sasaranId && res.sasarans[0]) setSasaranId(String(res.sasarans[0].id));
  };

  useEffect(() => {
    void load();
  }, [year]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/indicators', {
        method: 'POST',
        body: JSON.stringify({
          sasaranId,
          subditId,
          code,
          name,
          unit,
          annualTarget: Number(annualTarget),
          frequencyCode,
        }),
      });
      setCode('');
      setName('');
      setFeedback({ type: 'ok', text: 'Indikator IKK baru berhasil ditambahkan.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menambah IKK.' });
    }
  };

  const toggleAnnualMethod = async (id: string, current: string) => {
    const next = current === 'RATA_RATA_BULANAN' ? 'KUMULATIF_ATAU_AKHIR' : 'RATA_RATA_BULANAN';
    await apiRequest(`/admin/indicators/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ annualMethod: next }),
    });
    setFeedback({ type: 'ok', text: `Metode tahunan resmi diperbarui ke ${next.replaceAll('_', ' ')}.` });
    await load();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-display text-sm font-bold text-slate-900">Tambah Indikator Kinerja Kegiatan</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={sasaranId}
            onChange={(e) => setSasaranId(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          >
            {sasarans.map((s) => (
              <option key={String(s.id)} value={String(s.id)}>
                {String(s.code)} — {String(s.name)}
              </option>
            ))}
          </select>
          <select
            value={subditId}
            onChange={(e) => setSubditId(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          >
            {subdits.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Kode IKK (mis. IKK-13)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="text"
            required
            placeholder="Nama Lengkap IKK"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="sm:col-span-2 rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="Satuan"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-2 text-xs"
            />
            <input
              type="number"
              step="0.01"
              required
              placeholder="Target"
              value={annualTarget}
              onChange={(e) => setAnnualTarget(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-2 text-xs"
            />
            <select
              value={frequencyCode}
              onChange={(e) => setFrequencyCode(e.target.value)}
              className="rounded-md border border-slate-300 px-2 py-2 text-xs"
            >
              <option value="BULANAN">Bulanan</option>
              <option value="TRIWULANAN">Triwulanan</option>
              <option value="TAHUNAN_MILESTONE">Tahunan</option>
            </select>
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Simpan IKK Baru
          </button>
        </div>
      </form>

      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
            <tr>
              <th className="px-4 py-3 font-semibold">Kode</th>
              <th className="px-4 py-3 font-semibold">Nama IKK & Unit</th>
              <th className="px-4 py-3 font-semibold">Frekuensi</th>
              <th className="px-4 py-3 font-semibold text-right">Target Thn</th>
              <th className="px-4 py-3 font-semibold">Metode Tahunan Resmi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {indicators.map((i) => (
              <tr key={String(i.id)}>
                <td className="px-4 py-3 font-mono font-semibold">{String(i.code)}</td>
                <td className="px-4 py-3 max-w-[300px]">
                  <div className="font-medium text-slate-900">{String(i.name)}</div>
                  <div className="text-[11px] text-slate-500">{String(i.subdit_name)}</div>
                </td>
                <td className="px-4 py-3">{String(i.frequency_code)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {String(i.annual_target)} {String(i.unit)}
                </td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void toggleAnnualMethod(String(i.id), String(i.annual_method))}
                    className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-50"
                  >
                    {String(i.annual_method).replaceAll('_', ' ')} (Ubah)
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TemplateSettingsSection({
  subdits,
  setFeedback,
}: {
  subdits: Array<{ id: string; name: string }>;
  setFeedback: (f: { type: 'ok' | 'err'; text: string } | null) => void;
}) {
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [subditId, setSubditId] = useState(subdits[0]?.id ?? '');
  const [name, setName] = useState('');
  const [allowedFormats, setAllowedFormats] = useState('PDF,XLSX');
  const [requiresSignature, setRequiresSignature] = useState(true);
  const [deadlineDay, setDeadlineDay] = useState('5');

  const load = async () => {
    const res = await apiRequest<{ items: Array<Record<string, unknown>> }>('/admin/templates');
    setItems(res.items);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/templates', {
        method: 'POST',
        body: JSON.stringify({
          subditId,
          name,
          allowedFormats,
          requiresSignature,
          deadlineDay: Number(deadlineDay),
        }),
      });
      setName('');
      setFeedback({ type: 'ok', text: 'Template dokumen wajib berhasil ditambahkan.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menambah template.' });
    }
  };

  const toggleActive = async (id: string, active: number) => {
    await apiRequest(`/admin/templates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: active !== 1 }),
    });
    await load();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleAdd} className="rounded-lg border border-slate-200 bg-white p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-slate-700">Unit Pemilik</label>
          <select
            value={subditId}
            onChange={(e) => setSubditId(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs"
          >
            {subdits.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700">Nama Dokumen Wajib</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700">Format & Tgl Batas</label>
          <div className="mt-1 flex gap-1.5">
            <input
              type="text"
              value={allowedFormats}
              onChange={(e) => setAllowedFormats(e.target.value)}
              className="w-2/3 rounded-md border border-slate-300 px-2 py-2 text-xs"
            />
            <input
              type="number"
              min={1}
              max={28}
              value={deadlineDay}
              onChange={(e) => setDeadlineDay(e.target.value)}
              className="w-1/3 rounded-md border border-slate-300 px-2 py-2 text-xs"
            />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={requiresSignature}
              onChange={(e) => setRequiresSignature(e.target.checked)}
            />
            <span>Wajib TTD</span>
          </label>
          <button
            type="submit"
            className="rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Tambah
          </button>
        </div>
      </form>

      <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
            <tr>
              <th className="px-4 py-3 font-semibold">Nama Dokumen</th>
              <th className="px-4 py-3 font-semibold">Unit Pemilik</th>
              <th className="px-4 py-3 font-semibold">Format</th>
              <th className="px-4 py-3 font-semibold">Tenggat (Tgl)</th>
              <th className="px-4 py-3 font-semibold">Wajib TTD</th>
              <th className="px-4 py-3 font-semibold text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((t) => (
              <tr key={String(t.id)}>
                <td className="px-4 py-3 font-medium text-slate-900">{String(t.name)}</td>
                <td className="px-4 py-3">{String(t.subdit_name)}</td>
                <td className="px-4 py-3 font-mono">{String(t.allowed_formats)}</td>
                <td className="px-4 py-3 font-mono">Tgl {String(t.deadline_day)}</td>
                <td className="px-4 py-3">{Number(t.requires_signature) === 1 ? 'Ya' : 'Tidak'}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => void toggleActive(String(t.id), Number(t.is_active))}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                  >
                    {Number(t.is_active) === 1 ? 'Aktif' : 'Nonaktif'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ConfigSettingsSection({
  setFeedback,
  refreshMetadata,
}: {
  setFeedback: (f: { type: 'ok' | 'err'; text: string } | null) => void;
  refreshMetadata: () => Promise<void>;
}) {
  const [configs, setConfigs] = useState<Array<{ key: string; value: string; label: string; description: string }>>([]);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    apiRequest<{ configs: typeof configs }>('/admin/configs').then((res) => {
      setConfigs(res.configs);
      const map: Record<string, string> = {};
      for (const c of res.configs) map[c.key] = c.value;
      setValues(map);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/configs', {
        method: 'PUT',
        body: JSON.stringify({ updates: values }),
      });
      setFeedback({ type: 'ok', text: 'Konfigurasi sistem berhasil disimpan.' });
      await refreshMetadata();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi.' });
    }
  };

  return (
    <form onSubmit={handleSave} className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {configs.map((c) => (
          <div key={c.key} className="rounded border border-slate-200 p-3">
            <label htmlFor={`cfg-${c.key}`} className="block text-xs font-semibold text-slate-900">
              {c.label}
            </label>
            <p className="text-[11px] text-slate-500 mt-0.5">{c.description}</p>
            <input
              id={`cfg-${c.key}`}
              type="text"
              value={values[c.key] ?? ''}
              onChange={(e) => setValues((prev) => ({ ...prev, [c.key]: e.target.value }))}
              className="mt-2 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Simpan Konfigurasi</span>
        </button>
      </div>
    </form>
  );
}

function PeriodSettingsSection({
  year,
  userRole,
  setFeedback,
}: {
  year: number;
  userRole?: RoleCode;
  setFeedback: (f: { type: 'ok' | 'err'; text: string } | null) => void;
}) {
  const [periods, setPeriods] = useState<Array<Record<string, unknown>>>([]);
  const [reopenTarget, setReopenTarget] = useState<{ id: string; month: number } | null>(null);

  const load = async () => {
    const res = await apiRequest<{ periods: Array<Record<string, unknown>> }>(`/admin/periods?year=${year}`);
    setPeriods(res.periods);
  };

  useEffect(() => {
    void load();
  }, [year]);

  const handleClose = async (id: string) => {
    try {
      await apiRequest(`/admin/periods/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action: 'CLOSE' }),
      });
      setFeedback({ type: 'ok', text: 'Periode berhasil ditutup.' });
      await load();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menutup periode.' });
    }
  };

  const handleReopen = async (reason: string) => {
    if (!reopenTarget) return;
    try {
      await apiRequest(`/admin/periods/${reopenTarget.id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ action: 'REOPEN', reason }),
      });
      setFeedback({ type: 'ok', text: `Periode ${MONTHS_ID[reopenTarget.month - 1]} dibuka kembali dengan alasan tercatat.` });
      setReopenTarget(null);
      await load();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Gagal membuka periode.' });
      setReopenTarget(null);
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
          <tr>
            <th className="px-4 py-3 font-semibold">Bulan</th>
            <th className="px-4 py-3 font-semibold">Tenggat Data Dukung</th>
            <th className="px-4 py-3 font-semibold">Tenggat Verifikasi</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold">Catatan Pembukaan</th>
            <th className="px-4 py-3 font-semibold text-right">Aksi (Verifikator)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {periods.map((p) => (
            <tr key={String(p.id)}>
              <td className="px-4 py-3 font-semibold text-slate-900">
                {MONTHS_ID[Number(p.month) - 1]} {String(p.year)}
              </td>
              <td className="px-4 py-3 font-mono">{String(p.doc_deadline_date)}</td>
              <td className="px-4 py-3 font-mono">{String(p.verify_deadline_date)}</td>
              <td className="px-4 py-3">
                <StatusBadge status={String(p.status)} />
              </td>
              <td className="px-4 py-3 text-slate-600">{String(p.reopen_reason ?? '-')}</td>
              <td className="px-4 py-3 text-right">
                {userRole === 'VERIFIKATOR' && (
                  p.status === 'TERBUKA' ? (
                    <button
                      type="button"
                      onClick={() => void handleClose(String(p.id))}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Tutup Periode</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReopenTarget({ id: String(p.id), month: Number(p.month) })}
                      className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                    >
                      <Unlock className="h-3.5 w-3.5" />
                      <span>Buka Kembali</span>
                    </button>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ConfirmModal
        open={reopenTarget !== null}
        title="Buka Kembali Periode Tertutup"
        description="Pembukaan kembali periode yang telah ditutup wajib disertai alasan resmi dan dicatat pada Audit Log."
        confirmLabel="Buka Kembali Periode"
        requireReason
        reasonLabel="Alasan Pembukaan Periode"
        onCancel={() => setReopenTarget(null)}
        onConfirm={handleReopen}
      />
    </div>
  );
}
