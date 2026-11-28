export type RoleCode = 'PIC_SUBDIT' | 'VERIFIKATOR' | 'PIMPINAN' | 'ADMIN_SISTEM';

export type FrequencyType =
  | 'BULANAN'
  | 'BULANAN_INDIKATIF'
  | 'TRIWULANAN'
  | 'TAHUNAN_MILESTONE';

export type CalculationType = 'AKUMULASI' | 'PERSENTASE' | 'NILAI' | 'GABUNGAN_WILAYAH';

export type DirectionType = 'MAKIN_TINGGI_MAKIN_BAIK' | 'MAKIN_RENDAH_MAKIN_BAIK';

export type AnnualMethodType = 'RATA_RATA_BULANAN' | 'KUMULATIF_ATAU_AKHIR';

export type CapaianStatus = 'DI_BAWAH' | 'ON_TRACK' | 'MELEBIHI' | 'KOSONG';

export type MilestoneStatus = 'BELUM_JATUH_TEMPO' | 'TEPAT_WAKTU' | 'TERLAMBAT';

export type TargetStatus = 'DRAF' | 'DIAJUKAN' | 'DISETUJUI' | 'TERKUNCI';

export type RealizationStatus = 'DRAF' | 'DIAJUKAN' | 'DISETUJUI' | 'DIKEMBALIKAN';

export type DocumentStatus =
  | 'BELUM_ADA'
  | 'MENUNGGU_VERIFIKASI'
  | 'SESUAI'
  | 'KURANG_DITOLAK'
  | 'TERLAMBAT';

export type FollowUpStatus = 'BELUM_DIMULAI' | 'BERJALAN' | 'SELESAI' | 'GAGAL';

export type CauseCategory =
  | 'Keterlambatan proses'
  | 'Kendala administrasi'
  | 'Kendala teknis'
  | 'Keterbatasan sumber daya'
  | 'Faktor eksternal'
  | 'Kesalahan input'
  | 'Target tidak realistis'
  | 'Lainnya';

export type DistributionPattern = 'RATA' | 'MUSIMAN' | 'MANUAL';

export interface ThresholdConfig {
  minOnTrack: number; // default 90
  maxOnTrack: number; // default 110
}

export interface UserSession {
  id: string;
  name: string;
  email: string;
  nip: string;
  jabatan: string;
  role: RoleCode;
  subditId: string | null;
  subditName: string | null;
  isActive: boolean;
}

export interface SubditItem {
  id: string;
  code: string;
  name: string;
  shortName: string;
  isTu: boolean;
  isActive: boolean;
}

export interface IndicatorItem {
  id: string;
  sasaranId: string;
  sasaranName: string;
  subditId: string;
  subditName: string;
  subditShortName: string;
  code: string;
  name: string;
  unit: string;
  calculationType: CalculationType;
  direction: DirectionType;
  formulaDescription: string;
  annualMethod: AnnualMethodType;
  frequency: FrequencyType;
  dataSource: string;
  combinedGroupCode: string | null;
  annualTarget: number;
  isActive: boolean;
  isDemoData: boolean;
}

export const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export const ROLE_LABELS: Record<RoleCode, string> = {
  PIC_SUBDIT: 'PIC Subdit / Unit',
  VERIFIKATOR: 'Verifikator',
  PIMPINAN: 'Pimpinan',
  ADMIN_SISTEM: 'Admin Sistem',
};

export const FREQUENCY_LABELS: Record<FrequencyType, string> = {
  BULANAN: 'Bulanan',
  BULANAN_INDIKATIF: 'Bulanan (Indikatif, Final Tahunan)',
  TRIWULANAN: 'Triwulanan',
  TAHUNAN_MILESTONE: 'Tahunan dengan Milestone',
};
