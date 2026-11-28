import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCapaianBulanan,
  calculateCapaianTahunanDual,
  calculateCapaianYTD,
  calculateGabunganWilayah,
  distributeMonthlyTargets,
  getMilestoneStatus,
  getStatusCapaian,
  isReportingMonthForFrequency,
  validateFollowUpAction,
} from './calculations';

test('getStatusCapaian enforces exact PRD boundary values 89.9, 90, 110, 110.1', () => {
  assert.equal(getStatusCapaian(89.9), 'DI_BAWAH');
  assert.equal(getStatusCapaian(90), 'ON_TRACK');
  assert.equal(getStatusCapaian(100), 'ON_TRACK');
  assert.equal(getStatusCapaian(110), 'ON_TRACK');
  assert.equal(getStatusCapaian(110.1), 'MELEBIHI');
  assert.equal(getStatusCapaian(null), 'KOSONG');
  assert.equal(getStatusCapaian(undefined), 'KOSONG');
  assert.equal(getStatusCapaian(Number.NaN), 'KOSONG');
});

test('calculateCapaianBulanan handles both directions and safe zero division', () => {
  // Higher is better
  assert.equal(calculateCapaianBulanan(45, 50, 'MAKIN_TINGGI_MAKIN_BAIK'), 90);
  assert.equal(calculateCapaianBulanan(55, 50, 'MAKIN_TINGGI_MAKIN_BAIK'), 110);
  assert.equal(calculateCapaianBulanan(10, 0, 'MAKIN_TINGGI_MAKIN_BAIK'), null);
  assert.equal(calculateCapaianBulanan(null, 50, 'MAKIN_TINGGI_MAKIN_BAIK'), null);

  // Lower is better
  assert.equal(calculateCapaianBulanan(10, 10, 'MAKIN_RENDAH_MAKIN_BAIK'), 100);
  assert.equal(calculateCapaianBulanan(8, 10, 'MAKIN_RENDAH_MAKIN_BAIK'), 125);
  assert.equal(calculateCapaianBulanan(0, 10, 'MAKIN_RENDAH_MAKIN_BAIK'), null);
});

test('calculateGabunganWilayah sums realizations and targets instead of averaging percentages', () => {
  // Example: Wilayah I = 40/50 (80%), Wilayah II = 180/150 (120%)
  // Average of percentages would wrongly be 100%.
  // Correct combined formula: (40+180)/(50+150) = 220/200 = 110%
  const combined = calculateGabunganWilayah(
    { realisasi: 40, target: 50 },
    { realisasi: 180, target: 150 }
  );
  assert.equal(combined.realisasiGabungan, 220);
  assert.equal(combined.targetGabungan, 200);
  assert.equal(combined.capaianGabungan, 110);

  const emptyCombined = calculateGabunganWilayah(
    { realisasi: null, target: 50 },
    { realisasi: null, target: 50 }
  );
  assert.equal(emptyCombined.capaianGabungan, null);
});

test('calculateCapaianYTD compares cumulative realization against cumulative target up to month', () => {
  const rows = [
    { month: 1, target: 10, realisasi: 9 },
    { month: 2, target: 10, realisasi: 11 },
    { month: 3, target: 20, realisasi: 16 },
    { month: 4, target: 20, realisasi: null },
  ];
  const ytdMaret = calculateCapaianYTD(rows, 3);
  assert.equal(ytdMaret.totalTarget, 40);
  assert.equal(ytdMaret.totalRealisasi, 36);
  assert.equal(ytdMaret.capaianYtd, 90);
});

test('calculateCapaianTahunanDual computes both monthly average and cumulative/final value', () => {
  const rows = [
    { month: 1, target: 80, realisasi: 72 }, // 90%
    { month: 2, target: 80, realisasi: 88 }, // 110%
  ];
  const dual = calculateCapaianTahunanDual(
    rows,
    90,
    'MAKIN_TINGGI_MAKIN_BAIK',
    'RATA_RATA_BULANAN',
    false
  );
  assert.equal(dual.metodeRataRataBulanan, 100);
  // Latest realisasi 88 vs annualTarget 90 = 97.78%
  assert.equal(dual.metodeKumulatifAtauAkhir, 97.78);
  assert.equal(dual.capaianResmi, 100);
});

test('isReportingMonthForFrequency prevents monthly scoring on non-reporting months', () => {
  assert.equal(isReportingMonthForFrequency('TRIWULANAN', 1), false);
  assert.equal(isReportingMonthForFrequency('TRIWULANAN', 3), true);
  assert.equal(isReportingMonthForFrequency('TRIWULANAN', 6), true);
  assert.equal(isReportingMonthForFrequency('TAHUNAN_MILESTONE', 5), false);
  assert.equal(isReportingMonthForFrequency('TAHUNAN_MILESTONE', 12), true);
  assert.equal(isReportingMonthForFrequency('BULANAN', 2), true);
});

test('getMilestoneStatus distinguishes Belum Jatuh Tempo, Tepat Waktu, and Terlambat', () => {
  assert.equal(getMilestoneStatus('2027-06-30', null, '2027-05-15'), 'BELUM_JATUH_TEMPO');
  assert.equal(getMilestoneStatus('2027-06-30', null, '2027-07-02'), 'TERLAMBAT');
  assert.equal(getMilestoneStatus('2027-06-30', '2027-06-28', '2027-07-02'), 'TEPAT_WAKTU');
  assert.equal(getMilestoneStatus('2027-06-30', '2027-07-01', '2027-07-02'), 'TERLAMBAT');
});

test('validateFollowUpAction rejects generic normative phrases and accepts concrete action', () => {
  assert.equal(validateFollowUpAction('Melakukan koordinasi lebih lanjut.').valid, false);
  assert.equal(validateFollowUpAction('Melakukan evaluasi.').valid, false);
  assert.equal(validateFollowUpAction('Meningkatkan pengawasan.').valid, false);
  assert.equal(
    validateFollowUpAction(
      'Melaksanakan percepatan verifikasi berkas sertifikasi 14 lokomotif di Balai Yasa Manggarai bersama tim teknis.'
    ).valid,
    true
  );
});

test('distributeMonthlyTargets sums exactly to annualTarget for cumulative indicators', () => {
  const equal = distributeMonthlyTargets(100, 'RATA', true);
  const sumEqual = Math.round(equal.reduce((a, b) => a + b, 0) * 100) / 100;
  assert.equal(sumEqual, 100);

  const seasonal = distributeMonthlyTargets(250, 'MUSIMAN', true);
  const sumSeasonal = Math.round(seasonal.reduce((a, b) => a + b, 0) * 100) / 100;
  assert.equal(sumSeasonal, 250);
});
