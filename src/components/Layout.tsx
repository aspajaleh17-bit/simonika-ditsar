import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  FileSpreadsheet,
  FolderOpen,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Settings,
  Target,
  UserCircle,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { MONTHS_ID, ROLE_LABELS, type RoleCode } from '../shared/types';

export type RoutePath =
  | '/'
  | '/capaian'
  | '/target'
  | '/data-dukung'
  | '/realisasi'
  | '/verifikasi'
  | '/berisiko'
  | '/tindak-lanjut'
  | '/notifikasi'
  | '/laporan'
  | '/pengaturan/pengguna'
  | '/pengaturan/subdit'
  | '/pengaturan/ikk'
  | '/pengaturan/template'
  | '/pengaturan/konfigurasi'
  | '/pengaturan/periode'
  | '/audit-log'
  | '/profil';

interface NavItem {
  label: string;
  route: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: RoleCode[];
  badge?: number;
}

interface LayoutProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  breadcrumb: string;
  children: React.ReactNode;
}

export function DirectorateCrest() {
  return (
    <svg
      viewBox="0 0 40 40"
      className="h-9 w-9 shrink-0"
      aria-hidden="true"
      fill="none"
    >
      <rect width="40" height="40" rx="8" fill="#173866" />
      <path
        d="M20 6L31 11.5V20.5C31 27.1 26.3 32.8 20 34.5C13.7 32.8 9 27.1 9 20.5V11.5L20 6Z"
        stroke="#93C5FD"
        strokeWidth="1.6"
      />
      <path d="M15 26H25M17 14H23L24.5 22H15.5L17 14Z" stroke="#FBBF24" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="17.5" cy="19.5" r="1" fill="#FBBF24" />
      <circle cx="22.5" cy="19.5" r="1" fill="#FBBF24" />
      <path d="M16 26L14 29M24 26L26 29" stroke="#93C5FD" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function Layout({ currentPath, onNavigate, breadcrumb, children }: LayoutProps) {
  const {
    user,
    isDemoSession,
    years,
    selectedYear,
    selectedMonth,
    setSelectedYear,
    setSelectedMonth,
    unreadNotifCount,
    logout,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const navItems: NavItem[] = [
    {
      label: 'Dashboard',
      route: '/',
      icon: LayoutDashboard,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN', 'ADMIN_SISTEM'],
    },
    {
      label: 'Capaian Kinerja',
      route: '/capaian',
      icon: BarChart3,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN', 'ADMIN_SISTEM'],
    },
    {
      label: 'Perencanaan Target',
      route: '/target',
      icon: Target,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN'],
    },
    {
      label: 'Data Dukung',
      route: '/data-dukung',
      icon: FolderOpen,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN'],
    },
    {
      label: 'Input Realisasi',
      route: '/realisasi',
      icon: CheckSquare,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR'],
    },
    {
      label: 'Verifikasi',
      route: '/verifikasi',
      icon: ClipboardCheck,
      roles: ['VERIFIKATOR', 'PIC_SUBDIT', 'PIMPINAN'],
    },
    {
      label: 'IKK Berisiko',
      route: '/berisiko',
      icon: AlertTriangle,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN'],
    },
    {
      label: 'Tindak Lanjut',
      route: '/tindak-lanjut',
      icon: ListChecks,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN'],
    },
    {
      label: 'Notifikasi',
      route: '/notifikasi',
      icon: Bell,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN', 'ADMIN_SISTEM'],
      badge: unreadNotifCount > 0 ? unreadNotifCount : undefined,
    },
    {
      label: 'Laporan',
      route: '/laporan',
      icon: FileSpreadsheet,
      roles: ['PIC_SUBDIT', 'VERIFIKATOR', 'PIMPINAN', 'ADMIN_SISTEM'],
    },
    {
      label: 'Pengaturan',
      route: user.role === 'ADMIN_SISTEM' ? '/pengaturan/pengguna' : '/pengaturan/ikk',
      icon: Settings,
      roles: ['ADMIN_SISTEM', 'VERIFIKATOR'],
    },
    {
      label: 'Riwayat Aktivitas',
      route: '/audit-log',
      icon: Activity,
      roles: ['ADMIN_SISTEM', 'VERIFIKATOR'],
    },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(user.role));

  const isRouteActive = (route: string) => {
    if (route === '/') return currentPath === '/';
    if (route.startsWith('/pengaturan')) return currentPath.startsWith('/pengaturan');
    return currentPath === route || currentPath.startsWith(`${route}/`);
  };

  const handleNavClick = (route: string) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Navy Blue Government Identity) */}
      <aside
        aria-label="Navigasi Utama"
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#0B1F3A] text-slate-100 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <DirectorateCrest />
            <div className="min-w-0">
              <div className="font-display text-sm font-bold tracking-tight text-white truncate">
                SIMONIKA DITSAR
              </div>
              <div className="text-[11px] leading-tight text-slate-300 truncate">
                Direktorat Sarana Perkeretaapian
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu navigasi"
            className="rounded p-1 text-slate-300 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {visibleNav.map((item) => {
            const active = isRouteActive(item.route);
            const Icon = item.icon;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNavClick(item.route)}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="ml-2 rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-950">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3 space-y-1">
          <button
            type="button"
            onClick={() => handleNavClick('/profil')}
            className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
              currentPath === '/profil'
                ? 'bg-white/15 text-white'
                : 'text-slate-200 hover:bg-white/10'
            }`}
          >
            <UserCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Profil Pengguna</span>
          </button>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-medium text-red-200 hover:bg-red-950/60 hover:text-white transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Keluar Sistem</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-3 py-2 lg:px-6 lg:py-3">
          <div className="flex items-center justify-between gap-2 lg:gap-4">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka menu navigasi"
                className="rounded-md border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100 lg:hidden shrink-0"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0 hidden sm:block">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Kemenhub · DJKA</span>
                  <span aria-hidden="true">/</span>
                  <span className="font-medium text-slate-800 truncate">{breadcrumb}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              {/* Year & Month Filters */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="global-year-select" className="sr-only">
                  Tahun Kinerja
                </label>
                <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-500 hidden sm:block" aria-hidden="true" />
                  <select
                    id="global-year-select"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                  >
                    {(years.length > 0 ? years : [{ year: 2027, label: '2027' }]).map((y) => (
                      <option key={y.year} value={y.year}>
                        {y.year}
                      </option>
                    ))}
                  </select>
                </div>

                <label htmlFor="global-month-select" className="sr-only">
                  Bulan Periode
                </label>
                <select
                  id="global-month-select"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  {MONTHS_ID.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
              </div>

              {/* Notification Button */}
              <button
                type="button"
                onClick={() => onNavigate('/notifikasi')}
                aria-label={`Notifikasi (${unreadNotifCount} belum dibaca)`}
                className="relative rounded-md border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded bg-red-600 px-1 font-mono text-[10px] font-semibold text-white">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              {/* User Identity */}
              <button
                type="button"
                onClick={() => onNavigate('/profil')}
                className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 text-left hover:bg-slate-50"
              >
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#0B1F3A] text-[11px] font-semibold text-white">
                  {user.name
                    .split(' ')
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase()}
                </div>
                <div className="hidden sm:block max-w-[190px]">
                  <div className="truncate text-xs font-semibold text-slate-900">{user.name}</div>
                  <div className="truncate text-[11px] text-slate-500">
                    {ROLE_LABELS[user.role]}
                    {user.subditName ? ` · ${user.subditName}` : ''}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </header>

        {/* Transparent DEMO notice banner when active */}
        {isDemoSession && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 lg:px-6">
            <span className="font-semibold">LINGKUNGAN DEMO:</span> Anda masuk menggunakan akun pengujian berlabel DEMO dan data contoh 2027. Data contoh tidak merepresentasikan capaian resmi sebelum diganti dengan input dan verifikasi aktual.
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-[1380px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
