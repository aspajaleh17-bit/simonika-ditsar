import { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuditLogPage } from './pages/AuditLogPage';
import { CapaianPage } from './pages/CapaianPage';
import { DashboardPage } from './pages/DashboardPage';
import { DataDukungPage } from './pages/DataDukungPage';
import { DetailDokumenPage } from './pages/DetailDokumenPage';
import { DetailIkkPage } from './pages/DetailIkkPage';
import { DetailVerifikasiPage } from './pages/DetailVerifikasiPage';
import { IkkBerisikoPage } from './pages/IkkBerisikoPage';
import { InputRealisasiPage } from './pages/InputRealisasiPage';
import { LaporanPage } from './pages/LaporanPage';
import { LoginPage } from './pages/LoginPage';
import { NotifikasiPage } from './pages/NotifikasiPage';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPages } from './pages/SettingsPages';
import { TargetPlanningPage } from './pages/TargetPlanningPage';
import { TindakLanjutPage } from './pages/TindakLanjutPage';
import { VerifikasiPage } from './pages/VerifikasiPage';

function getBreadcrumbLabel(path: string): string {
  if (path === '/') return 'Dashboard';
  if (path === '/capaian') return 'Capaian Kinerja';
  if (path.startsWith('/capaian/')) return 'Capaian Kinerja / Detail IKK';
  if (path === '/target') return 'Perencanaan Target';
  if (path === '/data-dukung') return 'Data Dukung';
  if (path.startsWith('/data-dukung/')) return 'Data Dukung / Detail Dokumen';
  if (path === '/realisasi') return 'Input Realisasi';
  if (path === '/verifikasi') return 'Verifikasi';
  if (path.startsWith('/verifikasi/realization/')) return 'Verifikasi / Detail Realisasi';
  if (path === '/berisiko') return 'Monitoring IKK Berisiko';
  if (path === '/tindak-lanjut') return 'Tindak Lanjut';
  if (path === '/notifikasi') return 'Notifikasi';
  if (path === '/laporan') return 'Laporan';
  if (path.startsWith('/pengaturan')) return 'Pengaturan Sistem';
  if (path === '/audit-log') return 'Riwayat Aktivitas';
  if (path === '/profil') return 'Profil Pengguna';
  return 'Dashboard';
}

function AppShell() {
  const { user } = useAuth();
  const [currentPath, setCurrentPath] = useState('/');

  useEffect(() => {
    setCurrentPath('/');
  }, [user?.id]);

  if (!user) {
    return <LoginPage />;
  }

  const renderPage = () => {
    if (currentPath === '/') {
      return <DashboardPage onNavigate={setCurrentPath} />;
    }
    if (currentPath === '/capaian') {
      return <CapaianPage onNavigate={setCurrentPath} />;
    }
    if (currentPath.startsWith('/capaian/')) {
      const id = currentPath.replace('/capaian/', '');
      return <DetailIkkPage indicatorId={id} onNavigate={setCurrentPath} />;
    }
    if (currentPath === '/target') {
      return <TargetPlanningPage />;
    }
    if (currentPath === '/data-dukung') {
      return <DataDukungPage onNavigate={setCurrentPath} />;
    }
    if (currentPath.startsWith('/data-dukung/')) {
      const id = currentPath.replace('/data-dukung/', '');
      return <DetailDokumenPage docId={id} onNavigate={setCurrentPath} />;
    }
    if (currentPath === '/realisasi') {
      return <InputRealisasiPage />;
    }
    if (currentPath === '/verifikasi') {
      return <VerifikasiPage onNavigate={setCurrentPath} />;
    }
    if (currentPath.startsWith('/verifikasi/realization/')) {
      const id = currentPath.replace('/verifikasi/realization/', '');
      return <DetailVerifikasiPage realizationId={id} onNavigate={setCurrentPath} />;
    }
    if (currentPath === '/berisiko') {
      return <IkkBerisikoPage onNavigate={setCurrentPath} />;
    }
    if (currentPath === '/tindak-lanjut') {
      return <TindakLanjutPage />;
    }
    if (currentPath === '/notifikasi') {
      return <NotifikasiPage onNavigate={setCurrentPath} />;
    }
    if (currentPath === '/laporan') {
      return <LaporanPage />;
    }
    if (currentPath.startsWith('/pengaturan')) {
      return <SettingsPages subPath={currentPath} onNavigate={setCurrentPath} />;
    }
    if (currentPath === '/audit-log') {
      return <AuditLogPage />;
    }
    if (currentPath === '/profil') {
      return <ProfilePage />;
    }
    return <DashboardPage onNavigate={setCurrentPath} />;
  };

  return (
    <Layout
      currentPath={currentPath}
      onNavigate={setCurrentPath}
      breadcrumb={getBreadcrumbLabel(currentPath)}
    >
      {renderPage()}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  );
}
