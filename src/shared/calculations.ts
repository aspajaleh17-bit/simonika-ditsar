import type {
  AnnualMethodType,
  CapaianStatus,
  DirectionType,
  DistributionPattern,
  FrequencyType,
  MilestoneStatus,
  ThresholdConfig,
} from './types';

export const DEFAULT_THRESHOLDS: ThresholdConfig = {
  minOnTrack: 90,
  maxOnTrack: 110,
};

/**
 * Menghitung persentase capaian bulanan dengan penanganan pembagi nol & nilai kosong.
 * Tidak pernah menghasilkan NaN atau Infinity.
 */
export function calculateCapaianBulanan(
  realisasi: number | null | undefined,
  target: number | null | undefined,
  direction: DirectionType = 'MAKIN_TINGGI_MAKIN_BAIK'
): number | null {
  if (realisasi === null || realisasi === undefined || !Number.isFinite(realisasi)) {
    return null;
  }
  if (target === null || target === undefined || !Number.isFinite(target)) {
    return null;
  }

  if (direction === 'MAKIN_TINGGI_MAKIN_BAIK') {
    if (target <= 0) {
      return null;
    }
    const raw = (realisasi / target) * 100;
    return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null;
  }

  // MAKIN_RENDAH_MAKIN_BAIK
  if (realisasi <= 0) {
    return null;
  }
  const raw = (target / realisasi) * 100;
  return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null;
}

/**
 * Menentukan status capaian berdasarkan ambang batas default 90% - 110%.
 * < 90% = DI_BAWAH
 * 90% - 110% = ON_TRACK
 * > 110% = MELEBIHI
 * null / NaN = KOSONG
 */
export function getStatusCapaian(
  capaian: number | null | undefined,
  thresholds: ThresholdConfig = DEFAULT_THRESHOLDS
): CapaianStatus {
  if (capaian === null || capaian === undefined || !Number.isFinite(capaian)) {
    return 'KOSONG';
  }
  if (capaian < thresholds.minOnTrack) {
    return 'DI_BAWAH';
  }
  if (capaian > thresholds.maxOnTrack) {
    return 'MELEBIHI';
  }
  return 'ON_TRACK';
}

export interface MonthlyPerformancePoint {
  month: number; // 1..12
  target: number | null;
  realisasi: number | null;
}

/**
 * Menghitung capaian YTD untuk IKK jenis Akumulasi sampai bulan berjalan.
 * Rumus: (Jumlah Realisasi s.d. bulan berjalan / Jumlah Target s.d. bulan berjalan) * 100%
 */
export function calculateCapaianYTD(
  monthlyRows: MonthlyPerformancePoint[],
  upToMonth: number,
  direction: DirectionType = 'MAKIN_TINGGI_MAKIN_BAIK'
): {
  totalTarget: number;
  totalRealisasi: number;
  capaianYtd: number | null;
  hasAnyRealisasi: boolean;
} {
  const filtered = monthlyRows.filter((row) => row.month >= 1 && row.month <= upToMonth);
  let totalTarget = 0;
  let totalRealisasi = 0;
  let hasAnyRealisasi = false;

  for (const row of filtered) {
    if (row.target !== null && Number.isFinite(row.target)) {
      totalTarget += row.target;
    }
    if (row.realisasi !== null && Number.isFinite(row.realisasi)) {
      totalRealisasi += row.realisasi;
      hasAnyRealisasi = true;
    }
  }

  if (!hasAnyRealisasi) {
    return { totalTarget, totalRealisasi: 0, capaianYtd: null, hasAnyRealisasi: false };
  }

  const capaianYtd = calculateCapaianBulanan(totalRealisasi, totalTarget, direction);
  return {
    totalTarget: Math.round(totalTarget * 100) / 100,
    totalRealisasi: Math.round(totalRealisasi * 100) / 100,
    capaianYtd,
    hasAnyRealisasi,
  };
}

/**
 * Menghitung capaian tahunan dengan dua metode sekaligus:
 * Metode 1: Rata-rata capaian bulanan yang telah terisi.
 * Metode 2: Nilai kumulatif atau nilai akhir dibandingkan target tahunan.
 */
export function calculateCapaianTahunanDual(
  monthlyRows: MonthlyPerformancePoint[],
  annualTarget: number,
  direction: DirectionType = 'MAKIN_TINGGI_MAKIN_BAIK',
  officialMethod: AnnualMethodType = 'RATA_RATA_BULANAN',
  isCumulative: boolean = false
): {
  metodeRataRataBulanan: number | null;
  metodeKumulatifAtauAkhir: number | null;
  capaianResmi: number | null;
} {
  const filledPoints = monthlyRows.filter(
    (r) =>
      r.realisasi !== null &&
      Number.isFinite(r.realisasi) &&
      r.target !== null &&
      Number.isFinite(r.target)
  );

  let metodeRataRataBulanan: number | null = null;
  if (filledPoints.length > 0) {
    const monthlyCapaians = filledPoints
      .map((p) => calculateCapaianBulanan(p.realisasi, p.target, direction))
      .filter((v): v is number => v !== null);
    if (monthlyCapaians.length > 0) {
      const avg = monthlyCapaians.reduce((acc, v) => acc + v, 0) / monthlyCapaians.length;
      metodeRataRataBulanan = Math.round(avg * 100) / 100;
    }
  }

  let metodeKumulatifAtauAkhir: number | null = null;
  if (filledPoints.length > 0) {
    const sorted = [...filledPoints].sort((a, b) => a.month - b.month);
    const compareValue = isCumulative
      ? sorted.reduce((acc, p) => acc + (p.realisasi ?? 0), 0)
      : sorted[sorted.length - 1].realisasi;
    metodeKumulatifAtauAkhir = calculateCapaianBulanan(compareValue, annualTarget, direction);
  }

  const capaianResmi =
    officialMethod === 'RATA_RATA_BULANAN'
      ? metodeRataRataBulanan
      : metodeKumulatifAtauAkhir;

  return {
    metodeRataRataBulanan,
    metodeKumulatifAtauAkhir,
    capaianResmi,
  };
}

/**
 * Menggabungkan IKK lintas wilayah (Wilayah I + Wilayah II) pada level Direktorat.
 * WAJIB menjumlahkan realisasi & target, DILARANG merata-rata persentase.
 * Rumus: ((Realisasi I + Realisasi II) / (Target I + Target II)) * 100%
 */
export function calculateGabunganWilayah(
  wilayah1: { realisasi: number | null; target: number | null },
  wilayah2: { realisasi: number | null; target: number | null },
  direction: DirectionType = 'MAKIN_TINGGI_MAKIN_BAIK'
): {
  realisasiGabungan: number | null;
  targetGabungan: number | null;
  capaianGabungan: number | null;
} {
  const hasReal1 = wilayah1.realisasi !== null && Number.isFinite(wilayah1.realisasi);
  const hasReal2 = wilayah2.realisasi !== null && Number.isFinite(wilayah2.realisasi);
  const hasTgt1 = wilayah1.target !== null && Number.isFinite(wilayah1.target);
  const hasTgt2 = wilayah2.target !== null && Number.isFinite(wilayah2.target);

  const targetGabungan =
    hasTgt1 || hasTgt2
      ? Math.round(((wilayah1.target ?? 0) + (wilayah2.target ?? 0)) * 100) / 100
      : null;

  if (!hasReal1 && !hasReal2) {
    return {
      realisasiGabungan: null,
      targetGabungan,
      capaianGabungan: null,
    };
  }

  const realisasiGabungan =
    Math.round(((wilayah1.realisasi ?? 0) + (wilayah2.realisasi ?? 0)) * 100) / 100;

  const capaianGabungan = calculateCapaianBulanan(realisasiGabungan, targetGabungan, direction);

  return {
    realisasiGabungan,
    targetGabungan,
    capaianGabungan,
  };
}

/**
 * Menentukan apakah suatu bulan termasuk periode pelaporan resmi berdasarkan frekuensi IKK.
 * Mencegah IKK triwulanan/tahunan diberi status Di Bawah/On Track bulanan pada bulan non-pelaporan.
 */
export function isReportingMonthForFrequency(frequency: FrequencyType, month: number): boolean {
  if (frequency === 'BULANAN' || frequency === 'BULANAN_INDIKATIF') {
    return month >= 1 && month <= 12;
  }
  if (frequency === 'TRIWULANAN') {
    return month === 3 || month === 6 || month === 9 || month === 12;
  }
  if (frequency === 'TAHUNAN_MILESTONE') {
    return month === 12;
  }
  return false;
}

/**
 * Menentukan status milestone untuk IKK non-bulanan.
 */
export function getMilestoneStatus(
  dueDateIso: string,
  submittedDateIso: string | null | undefined,
  referenceDateIso: string
): MilestoneStatus {
  const due = new Date(dueDateIso).getTime();
  const ref = new Date(referenceDateIso).getTime();

  if (submittedDateIso) {
    const sub = new Date(submittedDateIso).getTime();
    return sub <= due ? 'TEPAT_WAKTU' : 'TERLAMBAT';
  }

  return ref <= due ? 'BELUM_JATUH_TEMPO' : 'TERLAMBAT';
}

const NORMATIVE_BANNED_PATTERNS = [
  /^melakukan koordinasi( lebih lanjut)?\.?$/i,
  /^melakukan evaluasi\.?$/i,
  /^meningkatkan pengawasan\.?$/i,
  /^akan dikoordinasikan\.?$/i,
  /^koordinasi( internal| eksternal)?\.?$/i,
  /^evaluasi( rutin| berkala)?\.?$/i,
  /^monitoring( dan evaluasi)?\.?$/i,
  /^tindak lanjut\.?$/i,
];

/**
 * Memvalidasi apakah uraian aksi tindak lanjut bersifat spesifik dan terukur,
 * menolak kalimat normatif kosong sesuai PRD Modul 8.
 */
export function validateFollowUpAction(actionText: string): {
  valid: boolean;
  reason?: string;
} {
  const normalized = actionText.trim().replace(/\s+/g, ' ');
  if (normalized.length < 25) {
    return {
      valid: false,
      reason:
        'Aksi tindak lanjut terlalu singkat (minimal 25 karakter) dan harus menjelaskan tindakan konkret, objek yang ditangani, serta keluaran yang terukur.',
    };
  }

  for (const pattern of NORMATIVE_BANNED_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        valid: false,
        reason:
          'Kalimat normatif umum tidak diperbolehkan. Jelaskan tindakan konkret, objek yang ditangani, dan target output spesifik.',
      };
    }
  }

  const wordCount = normalized.split(' ').filter(Boolean).length;
  if (wordCount < 5) {
    return {
      valid: false,
      reason: 'Uraian aksi harus terdiri dari minimal 5 kata yang menjelaskan langkah kerja konkret.',
    };
  }

  return { valid: true };
}

/**
 * Mendistribusikan target tahunan ke 12 bulan untuk IKK Akumulasi atau Non-Akumulasi.
 * Untuk tipe AKUMULASI, jumlah 12 bulan DIJAMIN sama persis dengan annualTarget.
 */
export function distributeMonthlyTargets(
  annualTarget: number,
  pattern: DistributionPattern,
  isCumulative: boolean,
  seasonalWeights: number[] = [6, 6, 8, 8, 8, 10, 9, 9, 9, 9, 9, 9]
): number[] {
  if (!Number.isFinite(annualTarget) || annualTarget < 0) {
    return Array(12).fill(0);
  }

  if (!isCumulative) {
    // Persentase/nilai non-akumulasi: target tiap bulan mengikuti target tahunan atau rata
    const val = Math.round(annualTarget * 100) / 100;
    return Array(12).fill(val);
  }

  if (pattern === 'RATA') {
    const base = Math.floor((annualTarget / 12) * 100) / 100;
    const result = Array(12).fill(base);
    const currentSum = Math.round(base * 12 * 100) / 100;
    const remainder = Math.round((annualTarget - currentSum) * 100) / 100;
    result[11] = Math.round((result[11] + remainder) * 100) / 100;
    return result;
  }

  if (pattern === 'MUSIMAN') {
    const weights = seasonalWeights.length === 12 ? seasonalWeights : Array(12).fill(1);
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 12;
    const result = weights.map((w) => Math.floor(((annualTarget * w) / totalWeight) * 100) / 100);
    const currentSum = Math.round(result.reduce((a, b) => a + b, 0) * 100) / 100;
    const remainder = Math.round((annualTarget - currentSum) * 100) / 100;
    result[11] = Math.round((result[11] + remainder) * 100) / 100;
    return result;
  }

  return Array(12).fill(0);
}
