# SIMONIKA DITSAR — Sistem Monitoring Capaian Kinerja
**Direktorat Sarana Perkeretaapian · Direktorat Jenderal Perkeretaapian · Kementerian Perhubungan Republik Indonesia**

Aplikasi full-stack untuk pengelolaan perencanaan target tahunan dan bulanan, pengumpulan dokumen data dukung privat, pengisian dan perhitungan otomatis realisasi IKK, verifikasi berjenjang, deteksi IKK berisiko (rentang kendali 90–110%), rencana tindak lanjut terstruktur, pengingat otomatis, pelaporan PDF/Excel resmi, dan audit trail append-only.

---

## 1. Struktur Arsitektur Aplikasi

- **Frontend (`src/`)**: React 19, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons, SheetJS (`xlsx`), dan jsPDF (`jspdf-autotable`).
- **Backend (`server.ts`, `src/server/`)**: Express REST API dengan validasi sisi server, RBAC, pembatasan lintas subdit, perhitungan rumus terpusat, penyimpanan berkas privat (`uploads/`), dan database relasional SQLite (`data/simonika.db`) yang langsung siap pakai.
- **Migrasi Supabase (`supabase/`)**: Skema PostgreSQL lengkap 22 tabel + kebijakan Row Level Security (RLS) + trigger append-only `audit_logs`.
- **Shared Business Logic (`src/shared/`)**: Rumus perhitungan capaian dan pengujian otomatis (`node:test`).

---

## 2. Instalasi dan Menjalankan Aplikasi

1. Salin konfigurasi environment:
   ```bash
   cp .env.example .env
   ```
2. Pasang dependensi:
   ```bash
   npm install
   ```
3. Jalankan server pengembangan (Express + Vite pada port `3000`):
   ```bash
   npm run dev
   ```
4. Build produksi & jalankan server:
   ```bash
   npm run build
   npm start
   ```
5. Jalankan pengujian otomatis rumus dan RBAC:
   ```bash
   npx --yes tsx --test src/shared/calculations.test.ts src/server/rbac.test.ts
   ```

---

## 3. Konfigurasi Supabase (Opsional untuk Deployment Cloud PostgreSQL)

1. Buat proyek Supabase baru dan buka **SQL Editor**.
2. Jalankan isi berkas `supabase/migrations/001_initial_schema.sql` untuk membuat seluruh 22 tabel, trigger append-only `audit_logs`, dan kebijakan RLS lintas subdit.
3. Jalankan `supabase/seed.sql` untuk mengisi master data awal (4 peran, 6 unit pelapor, frekuensi, dan konfigurasi default).
4. Buat bucket **Private Storage** bernama `supporting-documents` di Supabase Storage (jangan gunakan public bucket).
5. Isi variabel `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` pada environment variables server (`.env` / Secrets). Jangan menaruh `SUPABASE_SERVICE_ROLE_KEY` di frontend.

---

## 4. Matriks Hak Akses (RBAC)

| Kemampuan | PIC Subdit / Unit | Verifikator | Pimpinan | Admin Sistem |
| :--- | :---: | :---: | :---: | :---: |
| Melihat data seluruh subdit | Tidak (Hanya Unit Sendiri) | Ya | Ya (Baca Saja) | Ya (Master/Log) |
| Mengusulkan target bulanan | Ya | Ya | Tidak | Tidak |
| Menetapkan target tahunan & mengunci target | Tidak | Ya | Tidak | Tidak |
| Mengunggah data dukung & input realisasi | Ya (Unit Sendiri) | Tidak (Kecuali revisi) | Tidak | Tidak |
| Memverifikasi dokumen & realisasi | Tidak | Ya (Bukan milik sendiri) | Tidak | Tidak |
| Membuka kembali periode tertutup | Tidak | Ya (Wajib alasan) | Tidak | Tidak |
| Mengelola pengguna, subdit, template, konfigurasi | Tidak | Terbatas (IKK/Ambang) | Tidak | Ya |
| Mengakses Audit Log (Read-Only) | Tidak | Ya | Tidak | Ya |

---

## 5. Rumus Perhitungan Resmi

- **Arah Makin Tinggi Makin Baik**: `Capaian = (Realisasi / Target) × 100%`
- **Arah Makin Rendah Makin Baik**: `Capaian = (Target / Realisasi) × 100%` (aman terhadap pembagi nol).
- **IKK Gabungan Wilayah I & II (Rampcheck & Sertifikasi)**:
  `Capaian Gabungan = ((Realisasi Wil I + Realisasi Wil II) / (Target Wil I + Target Wil II)) × 100%`
  *(Dilarang merata-ratakan persentase kedua wilayah).*
- **Capaian YTD IKK Akumulasi**:
  `Capaian YTD = (Jumlah Realisasi s.d. Bulan Berjalan / Jumlah Target s.d. Bulan Berjalan) × 100%`
- **Capaian Tahunan Dual Metode**: Menampilkan rata-rata capaian bulanan terisi dan nilai kumulatif/akhir terhadap target tahunan; Verifikator menetapkan metode resmi tiap IKK.
- **Status Rentang Kendali**:
  - `< 90%` → **Di Bawah**
  - `90% – 110%` → **On Track**
  - `> 110%` → **Melebihi**
  - Kosong / Non-Periode → **Kosong** atau **Milestone** (`Belum Jatuh Tempo`, `Tepat Waktu`, `Terlambat`).

---

## 6. Checklist Pengujian Fungsional

- [x] Nilai batas status `89.9%` (Di Bawah), `90%` (On Track), `110%` (On Track), `110.1%` (Melebihi).
- [x] Penanganan pembagi nol dan nilai kosong tanpa `NaN`/`Infinity`.
- [x] Akumulasi IKK Gabungan Wilayah I + II tanpa rata-rata persentase.
- [x] Isolasi akses lintas subdit untuk `PIC_SUBDIT`.
- [x] Larangan persetujuan realisasi milik sendiri (`self-approval block`).
- [x] Pengajuan realisasi ditolak jika target belum `TERKUNCI` atau dokumen dukung kosong.
- [x] Tindak lanjut menolak kalimat normatif umum dan mewajibkan penjelasan untuk capaian `> 110%`.
- [x] Ekspor laporan Excel (`.xlsx`) dan PDF hanya menggunakan realisasi berstatus `DISETUJUI`.
- [x] Audit log bersifat append-only (UPDATE/DELETE diblokir di level database).
