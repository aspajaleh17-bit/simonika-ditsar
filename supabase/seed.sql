-- SIMONIKA DITSAR — Master Data Seed (6 Unit Pelapor, 12 IKK Unik -> 14 Baris Pelaporan, 4 Peran)

INSERT INTO user_roles (code, name, description) VALUES
  ('PIC_SUBDIT', 'PIC Subdit / Unit', 'Mengelola target bulanan, dokumen dukung, realisasi, dan tindak lanjut unit kerjanya.'),
  ('VERIFIKATOR', 'Verifikator', 'Menetapkan target tahunan, menyetujui target bulanan, memverifikasi dokumen & realisasi.'),
  ('PIMPINAN', 'Pimpinan', 'Memantau dashboard kinerja, IKK berisiko, tren capaian, dan laporan (akses baca).'),
  ('ADMIN_SISTEM', 'Admin Sistem', 'Mengelola pengguna, peran, master subdit, konfigurasi sistem, dan template dokumen.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO indicator_frequencies (code, label, description) VALUES
  ('BULANAN', 'Bulanan', 'Pelaporan rutin setiap bulan.'),
  ('BULANAN_INDIKATIF', 'Bulanan (Indikatif, Final Tahunan)', 'Dipantau bulanan secara indikatif, status final ditetapkan akhir tahun.'),
  ('TRIWULANAN', 'Triwulanan', 'Pelaporan pada akhir Maret, Juni, September, dan Desember.'),
  ('TAHUNAN_MILESTONE', 'Tahunan dengan Milestone', 'Pelaporan tahunan dengan milestone berkala.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO subdit (code, name, short_name, is_tu, sort_order) VALUES
  ('SUB-PS', 'Subdit Pengembangan Sarana', 'Pengembangan Sarana', false, 1),
  ('SUB-PPPS', 'Subdit Pengawasan dan Pengendalian Perawatan Sarana', 'Pengawasan & Perawatan', false, 2),
  ('SUB-PSMN', 'Subdit Pengelolaan Sarana Milik Negara', 'Sarana Milik Negara', false, 3),
  ('SUB-KSW1', 'Subdit Kelaikan Sarana Wilayah I', 'Kelaikan Wilayah I', false, 4),
  ('SUB-KSW2', 'Subdit Kelaikan Sarana Wilayah II', 'Kelaikan Wilayah II', false, 5),
  ('DIR-TU', 'Direktorat Sarana Perkeretaapian (TU)', 'Direktorat (TU)', true, 6)
ON CONFLICT (code) DO NOTHING;

INSERT INTO performance_years (year, label, is_active, is_locked) VALUES
  (2027, 'Tahun Anggaran 2027 (DEMO)', true, false)
ON CONFLICT (year) DO NOTHING;

INSERT INTO system_configurations (key, value, label, description) VALUES
  ('min_on_track', '90', 'Batas Bawah On Track (%)', 'Capaian di bawah batas ini berstatus Di Bawah.'),
  ('max_on_track', '110', 'Batas Atas On Track (%)', 'Capaian di atas batas ini berstatus Melebihi.'),
  ('doc_deadline_day', '5', 'Tenggat Data Dukung', 'Tanggal batas unggah bulan berikutnya.'),
  ('verify_sla_days', '2', 'SLA Verifikasi (Hari Kerja)', 'Batas waktu pemeriksaan Verifikator.'),
  ('reminder_h1', '1', 'Pengingat Awal', 'Hari ke-1'),
  ('reminder_h3', '3', 'Pengingat Lanjutan', 'Hari ke-3'),
  ('reminder_h5', '5', 'Pengingat Tenggat', 'Hari ke-5'),
  ('escalation_verifikator_day', '6', 'Eskalasi Verifikator', 'Hari ke-6'),
  ('escalation_direktur_day', '8', 'Eskalasi Direktur', 'Hari ke-8')
ON CONFLICT (key) DO NOTHING;
