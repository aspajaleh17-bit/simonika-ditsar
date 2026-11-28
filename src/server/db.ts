import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  calculateCapaianBulanan,
  getStatusCapaian,
} from '../shared/calculations';
import type { RoleCode, UserSession } from '../shared/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'simonika.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function uuid(): string {
  return crypto.randomUUID();
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_roles (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subdit (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      is_tu INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      nip TEXT NOT NULL DEFAULT '',
      jabatan TEXT NOT NULL DEFAULT '',
      password_hash TEXT,
      role_code TEXT NOT NULL REFERENCES user_roles(code),
      subdit_id TEXT REFERENCES subdit(id),
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS performance_years (
      id TEXT PRIMARY KEY,
      year INTEGER NOT NULL UNIQUE,
      label TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      is_locked INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sasaran (
      id TEXT PRIMARY KEY,
      performance_year_id TEXT NOT NULL REFERENCES performance_years(id),
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(performance_year_id, code)
    );

    CREATE TABLE IF NOT EXISTS indicator_frequencies (
      code TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS indicators (
      id TEXT PRIMARY KEY,
      sasaran_id TEXT NOT NULL REFERENCES sasaran(id),
      subdit_id TEXT NOT NULL REFERENCES subdit(id),
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      unit TEXT NOT NULL,
      calculation_type TEXT NOT NULL,
      direction TEXT NOT NULL DEFAULT 'MAKIN_TINGGI_MAKIN_BAIK',
      formula_description TEXT NOT NULL,
      annual_method TEXT NOT NULL DEFAULT 'RATA_RATA_BULANAN',
      frequency_code TEXT NOT NULL REFERENCES indicator_frequencies(code),
      data_source TEXT NOT NULL DEFAULT '',
      combined_group_code TEXT,
      annual_target REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_demo_data INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(sasaran_id, code)
    );

    CREATE TABLE IF NOT EXISTS periods (
      id TEXT PRIMARY KEY,
      performance_year_id TEXT NOT NULL REFERENCES performance_years(id),
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'TERBUKA',
      doc_deadline_date TEXT NOT NULL,
      verify_deadline_date TEXT NOT NULL,
      reopen_reason TEXT,
      reopened_by TEXT REFERENCES users(id),
      reopened_at TEXT,
      closed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(year, month)
    );

    CREATE TABLE IF NOT EXISTS monthly_targets (
      id TEXT PRIMARY KEY,
      indicator_id TEXT NOT NULL REFERENCES indicators(id),
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      target_value REAL NOT NULL DEFAULT 0,
      distribution_pattern TEXT NOT NULL DEFAULT 'RATA',
      status TEXT NOT NULL DEFAULT 'DRAF',
      revision_reason TEXT,
      submitted_by TEXT REFERENCES users(id),
      submitted_at TEXT,
      approved_by TEXT REFERENCES users(id),
      approved_at TEXT,
      locked_at TEXT,
      is_demo_data INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(indicator_id, year, month)
    );

    CREATE TABLE IF NOT EXISTS realizations (
      id TEXT PRIMARY KEY,
      indicator_id TEXT NOT NULL REFERENCES indicators(id),
      period_id TEXT NOT NULL REFERENCES periods(id),
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      numerator REAL,
      denominator REAL,
      realization_value REAL,
      capaian_percent REAL,
      status_capaian TEXT NOT NULL DEFAULT 'KOSONG',
      workflow_status TEXT NOT NULL DEFAULT 'DRAF',
      evaluation TEXT NOT NULL DEFAULT '',
      constraints TEXT NOT NULL DEFAULT '',
      additional_notes TEXT NOT NULL DEFAULT '',
      verification_notes TEXT NOT NULL DEFAULT '',
      submitted_by TEXT REFERENCES users(id),
      submitted_at TEXT,
      verified_by TEXT REFERENCES users(id),
      verified_at TEXT,
      is_demo_data INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(indicator_id, year, month)
    );

    CREATE TABLE IF NOT EXISTS supporting_document_templates (
      id TEXT PRIMARY KEY,
      subdit_id TEXT NOT NULL REFERENCES subdit(id),
      indicator_id TEXT REFERENCES indicators(id),
      name TEXT NOT NULL,
      allowed_formats TEXT NOT NULL DEFAULT 'PDF,XLSX',
      requires_signature INTEGER NOT NULL DEFAULT 1,
      deadline_day INTEGER NOT NULL DEFAULT 5,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS required_documents (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL REFERENCES supporting_document_templates(id),
      subdit_id TEXT NOT NULL REFERENCES subdit(id),
      indicator_id TEXT REFERENCES indicators(id),
      period_id TEXT NOT NULL REFERENCES periods(id),
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      document_name TEXT NOT NULL,
      due_date TEXT NOT NULL,
      requires_signature INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'BELUM_ADA',
      is_permanently_late INTEGER NOT NULL DEFAULT 0,
      signature_verified INTEGER NOT NULL DEFAULT 0,
      rejection_notes TEXT NOT NULL DEFAULT '',
      verified_by TEXT REFERENCES users(id),
      verified_at TEXT,
      is_demo_data INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(template_id, period_id)
    );

    CREATE TABLE IF NOT EXISTS submitted_documents (
      id TEXT PRIMARY KEY,
      required_document_id TEXT NOT NULL REFERENCES required_documents(id),
      version INTEGER NOT NULL DEFAULT 1,
      original_filename TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      file_format TEXT NOT NULL,
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
      is_current INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS realization_evidences (
      id TEXT PRIMARY KEY,
      realization_id TEXT NOT NULL REFERENCES realizations(id) ON DELETE CASCADE,
      required_document_id TEXT NOT NULL REFERENCES required_documents(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(realization_id, required_document_id)
    );

    CREATE TABLE IF NOT EXISTS follow_ups (
      id TEXT PRIMARY KEY,
      indicator_id TEXT NOT NULL REFERENCES indicators(id),
      realization_id TEXT REFERENCES realizations(id),
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      cause_category TEXT NOT NULL,
      cause_description TEXT NOT NULL,
      specific_action TEXT NOT NULL,
      pic_name TEXT NOT NULL,
      due_date TEXT NOT NULL,
      expected_impact TEXT NOT NULL,
      excess_explanation TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'BELUM_DIMULAI',
      before_capaian REAL,
      after_capaian REAL,
      created_by TEXT NOT NULL REFERENCES users(id),
      is_demo_data INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS follow_up_reviews (
      id TEXT PRIMARY KEY,
      follow_up_id TEXT NOT NULL REFERENCES follow_ups(id) ON DELETE CASCADE,
      reviewer_id TEXT NOT NULL REFERENCES users(id),
      is_effective INTEGER NOT NULL DEFAULT 0,
      review_notes TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY,
      indicator_id TEXT NOT NULL REFERENCES indicators(id),
      year INTEGER NOT NULL,
      quarter_or_stage TEXT NOT NULL,
      title TEXT NOT NULL,
      due_date TEXT NOT NULL,
      submitted_date TEXT,
      status TEXT NOT NULL DEFAULT 'BELUM_JATUH_TEMPO',
      evidence_note TEXT NOT NULL DEFAULT '',
      is_demo_data INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      subdit_id TEXT REFERENCES subdit(id),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      reminder_stage TEXT NOT NULL DEFAULT 'H1',
      target_route TEXT NOT NULL DEFAULT '/',
      period_label TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      channel TEXT NOT NULL DEFAULT 'IN_APP',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id TEXT PRIMARY KEY,
      notification_id TEXT REFERENCES notifications(id),
      recipient_user_id TEXT NOT NULL REFERENCES users(id),
      channel TEXT NOT NULL,
      delivery_status TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      sent_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_configurations (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      label TEXT NOT NULL,
      description TEXT NOT NULL,
      updated_by TEXT REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS verification_history (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_id TEXT NOT NULL REFERENCES users(id),
      actor_role TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      activity_type TEXT NOT NULL,
      object_type TEXT NOT NULL,
      object_id TEXT NOT NULL,
      old_value TEXT,
      new_value TEXT,
      ip_address TEXT NOT NULL DEFAULT '',
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TRIGGER IF NOT EXISTS prevent_audit_log_update
    BEFORE UPDATE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit log bersifat append-only dan tidak dapat diubah.');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_audit_log_delete
    BEFORE DELETE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit log bersifat append-only dan tidak dapat dihapus.');
    END;

    CREATE INDEX IF NOT EXISTS idx_indicators_subdit ON indicators(subdit_id);
    CREATE INDEX IF NOT EXISTS idx_targets_ind_year ON monthly_targets(indicator_id, year, month);
    CREATE INDEX IF NOT EXISTS idx_realizations_ind_year ON realizations(indicator_id, year, month);
    CREATE INDEX IF NOT EXISTS idx_req_docs_subdit_period ON required_documents(subdit_id, year, month);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
  `);
}

export function writeAuditLog(params: {
  userId?: string | null;
  userName: string;
  userRole: string;
  activityType: string;
  objectType: string;
  objectId: string;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string;
  userAgent?: string;
}): void {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (
      id, user_id, user_name, user_role, activity_type, object_type, object_id,
      old_value, new_value, ip_address, user_agent
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    uuid(),
    params.userId ?? null,
    params.userName,
    params.userRole,
    params.activityType,
    params.objectType,
    params.objectId,
    params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null,
    params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
    params.ipAddress ?? '',
    params.userAgent ?? ''
  );
}

export function getUserSessionById(id: string): UserSession | null {
  const row = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.nip, u.jabatan, u.role_code, u.subdit_id, u.is_active,
             s.name as subdit_name
      FROM users u
      LEFT JOIN subdit s ON s.id = u.subdit_id
      WHERE u.id = ?
    `)
    .get(id) as Record<string, unknown> | undefined;

  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    nip: String(row.nip ?? ''),
    jabatan: String(row.jabatan ?? ''),
    role: row.role_code as RoleCode,
    subditId: row.subdit_id ? String(row.subdit_id) : null,
    subditName: row.subdit_name ? String(row.subdit_name) : null,
    isActive: Number(row.is_active) === 1,
  };
}

export function getThresholdsFromConfig(): { minOnTrack: number; maxOnTrack: number } {
  const minRow = db
    .prepare(`SELECT value FROM system_configurations WHERE key = 'min_on_track'`)
    .get() as { value: string } | undefined;
  const maxRow = db
    .prepare(`SELECT value FROM system_configurations WHERE key = 'max_on_track'`)
    .get() as { value: string } | undefined;
  const minOnTrack = minRow ? Number(minRow.value) : 90;
  const maxOnTrack = maxRow ? Number(maxRow.value) : 110;
  return {
    minOnTrack: Number.isFinite(minOnTrack) ? minOnTrack : 90,
    maxOnTrack: Number.isFinite(maxOnTrack) ? maxOnTrack : 110,
  };
}

export function ensurePeriodAndDocuments(year: number, month: number): string {
  const existing = db
    .prepare(`SELECT id FROM periods WHERE year = ? AND month = ?`)
    .get(year, month) as { id: string } | undefined;

  const yearRow = db
    .prepare(`SELECT id FROM performance_years WHERE year = ?`)
    .get(year) as { id: string } | undefined;
  if (!yearRow) {
    throw new Error(`Tahun kinerja ${year} belum terdaftar.`);
  }

  let periodId = existing?.id;
  if (!periodId) {
    periodId = uuid();
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const mm = String(nextMonth).padStart(2, '0');
    const docDeadline = `${nextYear}-${mm}-05`;
    const verifyDeadline = `${nextYear}-${mm}-08`;
    db.prepare(`
      INSERT INTO periods (id, performance_year_id, year, month, status, doc_deadline_date, verify_deadline_date)
      VALUES (?, ?, ?, ?, 'TERBUKA', ?, ?)
    `).run(periodId, yearRow.id, year, month, docDeadline, verifyDeadline);
  }

  // Generate required documents automatically from active templates
  const templates = db
    .prepare(`SELECT * FROM supporting_document_templates WHERE is_active = 1`)
    .all() as Array<Record<string, unknown>>;

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;

  for (const tpl of templates) {
    const existsDoc = db
      .prepare(`SELECT id FROM required_documents WHERE template_id = ? AND period_id = ?`)
      .get(String(tpl.id), periodId) as { id: string } | undefined;
    if (!existsDoc) {
      const dd = String(Number(tpl.deadline_day ?? 5)).padStart(2, '0');
      const mm = String(nextMonth).padStart(2, '0');
      db.prepare(`
        INSERT INTO required_documents (
          id, template_id, subdit_id, indicator_id, period_id, year, month,
          document_name, due_date, requires_signature, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BELUM_ADA')
      `).run(
        uuid(),
        String(tpl.id),
        String(tpl.subdit_id),
        tpl.indicator_id ? String(tpl.indicator_id) : null,
        periodId,
        year,
        month,
        String(tpl.name),
        `${nextYear}-${mm}-${dd}`,
        Number(tpl.requires_signature ?? 1)
      );
    }
  }

  return periodId;
}

export function seedInitialData(): void {
  const roleCount = (db.prepare(`SELECT COUNT(*) as c FROM user_roles`).get() as { c: number }).c;
  if (roleCount > 0) {
    return;
  }

  // 1. Roles
  const roles = [
    ['PIC_SUBDIT', 'PIC Subdit / Unit', 'Mengelola target bulanan, dokumen dukung, realisasi, dan tindak lanjut unit kerjanya.'],
    ['VERIFIKATOR', 'Verifikator', 'Menetapkan target tahunan, menyetujui target bulanan, memverifikasi dokumen & realisasi.'],
    ['PIMPINAN', 'Pimpinan', 'Memantau dashboard kinerja, IKK berisiko, tren capaian, dan laporan (akses baca).'],
    ['ADMIN_SISTEM', 'Admin Sistem', 'Mengelola pengguna, peran, master subdit, konfigurasi sistem, dan template dokumen.'],
  ];
  for (const r of roles) {
    db.prepare(`INSERT INTO user_roles (code, name, description) VALUES (?, ?, ?)`).run(...r);
  }

  // 2. Frequencies
  const frequencies = [
    ['BULANAN', 'Bulanan', 'Pelaporan rutin setiap bulan (Januari–Desember).'],
    ['BULANAN_INDIKATIF', 'Bulanan (Indikatif, Final Tahunan)', 'Dipantau bulanan secara indikatif, status final ditetapkan pada akhir tahun.'],
    ['TRIWULANAN', 'Triwulanan', 'Pelaporan setiap akhir triwulan (Maret, Juni, September, Desember).'],
    ['TAHUNAN_MILESTONE', 'Tahunan dengan Milestone', 'Pelaporan tahunan dengan pemantauan milestone berkala.'],
  ];
  for (const f of frequencies) {
    db.prepare(`INSERT INTO indicator_frequencies (code, label, description) VALUES (?, ?, ?)`).run(...f);
  }

  // 3. 6 Unit Pelapor
  const subdits = [
    { id: 'sub-ps', code: 'SUB-PS', name: 'Subdit Pengembangan Sarana', short: 'Pengembangan Sarana', isTu: 0, order: 1 },
    { id: 'sub-ppps', code: 'SUB-PPPS', name: 'Subdit Pengawasan dan Pengendalian Perawatan Sarana', short: 'Pengawasan & Perawatan', isTu: 0, order: 2 },
    { id: 'sub-psmn', code: 'SUB-PSMN', name: 'Subdit Pengelolaan Sarana Milik Negara', short: 'Sarana Milik Negara', isTu: 0, order: 3 },
    { id: 'sub-ksw1', code: 'SUB-KSW1', name: 'Subdit Kelaikan Sarana Wilayah I', short: 'Kelaikan Wilayah I', isTu: 0, order: 4 },
    { id: 'sub-ksw2', code: 'SUB-KSW2', name: 'Subdit Kelaikan Sarana Wilayah II', short: 'Kelaikan Wilayah II', isTu: 0, order: 5 },
    { id: 'dir-tu', code: 'DIR-TU', name: 'Direktorat Sarana Perkeretaapian (TU)', short: 'Direktorat (TU)', isTu: 1, order: 6 },
  ];
  for (const s of subdits) {
    db.prepare(`
      INSERT INTO subdit (id, code, name, short_name, is_tu, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(s.id, s.code, s.name, s.short, s.isTu, s.order);
  }

  // 4. Demo Accounts (clearly marked is_demo = 1)
  const users = [
    { id: 'usr-admin-demo', name: 'Rahmat Hidayat (DEMO)', email: 'admin.demo@ditsar.dephub.go.id', nip: '198704122014021001', jabatan: 'Pranata Komputer Ahli Muda', role: 'ADMIN_SISTEM', subditId: null },
    { id: 'usr-verif-demo', name: 'Siti Nurhaliza (DEMO)', email: 'verifikator.demo@ditsar.dephub.go.id', nip: '198409212010122003', jabatan: 'Analis Kinerja Utama', role: 'VERIFIKATOR', subditId: null },
    { id: 'usr-pim-demo', name: 'Ir. Hendro Wibowo (DEMO)', email: 'pimpinan.demo@ditsar.dephub.go.id', nip: '197503152002121002', jabatan: 'Direktur Sarana Perkeretaapian', role: 'PIMPINAN', subditId: null },
    { id: 'usr-pic-ps', name: 'Andi Prasetyo (DEMO)', email: 'pic.pengembangan@ditsar.dephub.go.id', nip: '199106112018011004', jabatan: 'PIC Subdit Pengembangan Sarana', role: 'PIC_SUBDIT', subditId: 'sub-ps' },
    { id: 'usr-pic-ppps', name: 'Dewi Lestari (DEMO)', email: 'pic.perawatan@ditsar.dephub.go.id', nip: '199002182018012002', jabatan: 'PIC Subdit Pengawasan & Perawatan', role: 'PIC_SUBDIT', subditId: 'sub-ppps' },
    { id: 'usr-pic-psmn', name: 'Budi Santoso (DEMO)', email: 'pic.smn@ditsar.dephub.go.id', nip: '198911052015021001', jabatan: 'PIC Subdit Sarana Milik Negara', role: 'PIC_SUBDIT', subditId: 'sub-psmn' },
    { id: 'usr-pic-ksw1', name: 'Fajar Ramadhan (DEMO)', email: 'pic.kelaikan1@ditsar.dephub.go.id', nip: '199208202019021005', jabatan: 'PIC Kelaikan Sarana Wilayah I', role: 'PIC_SUBDIT', subditId: 'sub-ksw1' },
    { id: 'usr-pic-ksw2', name: 'Rina Marlina (DEMO)', email: 'pic.kelaikan2@ditsar.dephub.go.id', nip: '199301142019022003', jabatan: 'PIC Kelaikan Sarana Wilayah II', role: 'PIC_SUBDIT', subditId: 'sub-ksw2' },
    { id: 'usr-pic-tu', name: 'Petugas Tata Usaha Ditsar', email: 'tu.ditsarana@gmail.com', nip: '199405092020121007', jabatan: 'PIC Direktorat (Tata Usaha)', role: 'PIC_SUBDIT', subditId: 'dir-tu' },
  ];
  for (const u of users) {
    db.prepare(`
      INSERT INTO users (id, name, email, nip, jabatan, password_hash, role_code, subdit_id, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 1, 1)
    `).run(u.id, u.name, u.email, u.nip, u.jabatan, u.role, u.subditId);
  }

  // 5. System Configurations
  const configs = [
    ['min_on_track', '90', 'Batas Bawah On Track (%)', 'Capaian di bawah batas ini berstatus Di Bawah (<90%).'],
    ['max_on_track', '110', 'Batas Atas On Track (%)', 'Capaian di atas batas ini berstatus Melebihi (>110%).'],
    ['doc_deadline_day', '5', 'Tenggat Data Dukung (Tanggal)', 'Batas tanggal pengumpulan data dukung pada bulan berikutnya.'],
    ['verify_sla_days', '2', 'SLA Verifikasi (Hari Kerja)', 'Batas waktu maksimal pemeriksaan oleh Verifikator.'],
    ['reminder_h1', '1', 'Pengingat Awal (Hari ke-)', 'Jadwal pengingat awal periode berjalan.'],
    ['reminder_h3', '3', 'Pengingat Lanjutan (Hari ke-)', 'Jadwal pengingat lanjutan sebelum tenggat.'],
    ['reminder_h5', '5', 'Pengingat Tenggat (Hari ke-)', 'Jadwal pengingat tepat pada hari tenggat.'],
    ['escalation_verifikator_day', '6', 'Eskalasi ke Verifikator (Hari ke-)', 'Otomatis eskalasi ke Verifikator setelah melewati tenggat.'],
    ['escalation_direktur_day', '8', 'Eskalasi ke Direktur (Hari ke-)', 'Otomatis eskalasi ke Pimpinan/Direktur jika belum lengkap.'],
    ['whatsapp_release2_status', 'DISIAPKAN_UNTUK_RILIS_2', 'Integrasi WhatsApp (Rilis 2)', 'Slot arsitektur untuk integrasi penyedia WhatsApp resmi pada Rilis 2.'],
  ];
  for (const c of configs) {
    db.prepare(`INSERT INTO system_configurations (key, value, label, description) VALUES (?, ?, ?, ?)`).run(...c);
  }

  // 6. Performance Years (2027 Active, 2026 Historical)
  db.prepare(`INSERT INTO performance_years (id, year, label, is_active, is_locked) VALUES ('py-2027', 2027, 'Tahun Anggaran 2027 (DEMO)', 1, 0)`).run();
  db.prepare(`INSERT INTO performance_years (id, year, label, is_active, is_locked) VALUES ('py-2026', 2026, 'Tahun Anggaran 2026', 0, 1)`).run();

  // 7. Sasaran Kegiatan
  const sasarans = [
    ['sas-1', 'py-2027', 'SK-01', 'Terwujudnya Konektivitas, Perawatan, dan Ketersediaan Sarana Perkeretaapian'],
    ['sas-2', 'py-2027', 'SK-02', 'Terjaminnya Kelaikan dan Keselamatan Operasional Sarana Perkeretaapian'],
    ['sas-3', 'py-2027', 'SK-03', 'Terwujudnya Tata Kelola Pemerintahan dan Pelayanan Publik Direktorat Sarana yang Akuntabel'],
  ];
  for (const s of sasarans) {
    db.prepare(`INSERT INTO sasaran (id, performance_year_id, code, name) VALUES (?, ?, ?, ?)`).run(...s);
  }

  // 8. 12 Unique IKK -> 14 Reporting Rows (PRD Section 5)
  const indicators = [
    // Subdit Pengembangan Sarana
    {
      id: 'ikk-01', sasaranId: 'sas-1', subditId: 'sub-ps', code: 'IKK-01',
      name: 'Persentase Pemenuhan Perencanaan Teknis Bidang Konektivitas Sarana Perkeretaapian',
      unit: '%', calc: 'PERSENTASE', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Jumlah Dokumen Perencanaan Teknis Selesai / Jumlah Rencana Dokumen Teknis) × 100%',
      annualMethod: 'RATA_RATA_BULANAN', freq: 'BULANAN',
      source: 'Laporan Subdit Pengembangan Sarana', group: null, target: 95,
    },
    // Subdit Pengawasan dan Pengendalian Perawatan Sarana
    {
      id: 'ikk-02', sasaranId: 'sas-1', subditId: 'sub-ppps', code: 'IKK-02',
      name: 'Persentase Pengawasan Perawatan Sarana dan Tempat Perawatan Sarana Perkeretaapian yang ditindaklanjuti',
      unit: '%', calc: 'PERSENTASE', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Jumlah Temuan Pengawasan Perawatan yang Ditindaklanjuti / Total Temuan Pengawasan) × 100%',
      annualMethod: 'RATA_RATA_BULANAN', freq: 'BULANAN',
      source: 'Berita Acara Pengawasan Perawatan Sarana', group: null, target: 90,
    },
    // Subdit Pengelolaan Sarana Milik Negara
    {
      id: 'ikk-03', sasaranId: 'sas-1', subditId: 'sub-psmn', code: 'IKK-03',
      name: 'Persentase Pemenuhan Sarana Perkeretaapian Milik Negara',
      unit: '%', calc: 'PERSENTASE', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Jumlah Sarana Milik Negara Beroperasi Laik / Jumlah Total Kebutuhan Sarana Milik Negara) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'BULANAN',
      source: 'Laporan Pengelolaan SMN', group: null, target: 92,
    },
    // Subdit Kelaikan Sarana Wilayah I (2 IKK Gabungan)
    {
      id: 'ikk-04-w1', sasaranId: 'sas-2', subditId: 'sub-ksw1', code: 'IKK-04.W1',
      name: 'Persentase Sarana Perkeretaapian yang telah ditindaklanjuti sesuai hasil Rampcheck (Wilayah I)',
      unit: 'Unit', calc: 'GABUNGAN_WILAYAH', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: 'Gabungan Direktorat = (Realisasi Wil I + Realisasi Wil II) / (Target Wil I + Target Wil II) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'BULANAN',
      source: 'Laporan Rampcheck Wilayah I', group: 'IKK-RAMPCHECK', target: 120,
    },
    {
      id: 'ikk-05-w1', sasaranId: 'sas-2', subditId: 'sub-ksw1', code: 'IKK-05.W1',
      name: 'Persentase Pemenuhan Sertifikasi Sarana Perkeretaapian (Wilayah I)',
      unit: 'Sertifikat', calc: 'GABUNGAN_WILAYAH', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: 'Gabungan Direktorat = (Realisasi Wil I + Realisasi Wil II) / (Target Wil I + Target Wil II) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'BULANAN',
      source: 'Sistem Sertifikasi Sarana Wilayah I', group: 'IKK-SERTIFIKASI', target: 240,
    },
    // Subdit Kelaikan Sarana Wilayah II (2 IKK Gabungan)
    {
      id: 'ikk-04-w2', sasaranId: 'sas-2', subditId: 'sub-ksw2', code: 'IKK-04.W2',
      name: 'Persentase Sarana Perkeretaapian yang telah ditindaklanjuti sesuai hasil Rampcheck (Wilayah II)',
      unit: 'Unit', calc: 'GABUNGAN_WILAYAH', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: 'Gabungan Direktorat = (Realisasi Wil I + Realisasi Wil II) / (Target Wil I + Target Wil II) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'BULANAN',
      source: 'Laporan Rampcheck Wilayah II', group: 'IKK-RAMPCHECK', target: 96,
    },
    {
      id: 'ikk-05-w2', sasaranId: 'sas-2', subditId: 'sub-ksw2', code: 'IKK-05.W2',
      name: 'Persentase Pemenuhan Sertifikasi Sarana Perkeretaapian (Wilayah II)',
      unit: 'Sertifikat', calc: 'GABUNGAN_WILAYAH', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: 'Gabungan Direktorat = (Realisasi Wil I + Realisasi Wil II) / (Target Wil I + Target Wil II) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'BULANAN',
      source: 'Sistem Sertifikasi Sarana Wilayah II', group: 'IKK-SERTIFIKASI', target: 180,
    },
    // Direktorat Sarana Perkeretaapian (TU) - 7 IKK
    {
      id: 'ikk-06', sasaranId: 'sas-3', subditId: 'dir-tu', code: 'IKK-06',
      name: 'Indeks Kepuasan Masyarakat (IKM) terhadap Pelayanan Publik',
      unit: 'Nilai', calc: 'NILAI', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Nilai IKM Realisasi / Target IKM) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'TAHUNAN_MILESTONE',
      source: 'Survei IKM Pelayanan Publik Direktorat', group: null, target: 3.65,
    },
    {
      id: 'ikk-07', sasaranId: 'sas-3', subditId: 'dir-tu', code: 'IKK-07',
      name: 'Pemenuhan NSPK Bidang Sarana Perkeretaapian',
      unit: 'Dokumen', calc: 'AKUMULASI', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Jumlah NSPK Ditetapkan / Target NSPK Tahunan) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'TRIWULANAN',
      source: 'Tata Usaha & Bagian Hukum DJKA', group: null, target: 8,
    },
    {
      id: 'ikk-08', sasaranId: 'sas-3', subditId: 'dir-tu', code: 'IKK-08',
      name: 'Nilai AKIP',
      unit: 'Nilai', calc: 'NILAI', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Nilai Evaluasi AKIP / Target Nilai AKIP) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'TAHUNAN_MILESTONE',
      source: 'Laporan Hasil Evaluasi AKIP Itjen', group: null, target: 82.5,
    },
    {
      id: 'ikk-09', sasaranId: 'sas-3', subditId: 'dir-tu', code: 'IKK-09',
      name: 'Tingkat Penerapan Manajemen Risiko',
      unit: 'Nilai', calc: 'NILAI', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Skor Maturitas Manajemen Risiko / Target Skor) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'TRIWULANAN',
      source: 'Register Risiko Direktorat Sarana', group: null, target: 4.0,
    },
    {
      id: 'ikk-10', sasaranId: 'sas-3', subditId: 'dir-tu', code: 'IKK-10',
      name: 'Nilai Kinerja Anggaran',
      unit: 'Nilai', calc: 'NILAI', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Nilai SMART/IKPA Bulanan / Target Nilai Kinerja Anggaran) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'BULANAN_INDIKATIF',
      source: 'Aplikasi SMART DJA & OMSPAN', group: null, target: 92,
    },
    {
      id: 'ikk-11', sasaranId: 'sas-3', subditId: 'dir-tu', code: 'IKK-11',
      name: 'Persentase Realisasi PNBP',
      unit: '%', calc: 'PERSENTASE', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Realisasi Penerimaan PNBP / Target PNBP) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'BULANAN',
      source: 'SIMPONI & Laporan Keuangan PNBP', group: null, target: 100,
    },
    {
      id: 'ikk-12', sasaranId: 'sas-3', subditId: 'dir-tu', code: 'IKK-12',
      name: 'Nilai Pengawasan Kearsipan Internal',
      unit: 'Nilai', calc: 'NILAI', dir: 'MAKIN_TINGGI_MAKIN_BAIK',
      formula: '(Nilai Hasil Pengawasan Kearsipan / Target Nilai) × 100%',
      annualMethod: 'KUMULATIF_ATAU_AKHIR', freq: 'TAHUNAN_MILESTONE',
      source: 'Berita Acara Pengawasan Kearsipan Internal', group: null, target: 85,
    },
  ];

  for (const ind of indicators) {
    db.prepare(`
      INSERT INTO indicators (
        id, sasaran_id, subdit_id, code, name, unit, calculation_type, direction,
        formula_description, annual_method, frequency_code, data_source,
        combined_group_code, annual_target, is_active, is_demo_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
    `).run(
      ind.id, ind.sasaranId, ind.subditId, ind.code, ind.name, ind.unit,
      ind.calc, ind.dir, ind.formula, ind.annualMethod, ind.freq, ind.source,
      ind.group, ind.target
    );
  }

  // 9. Document Templates for all 6 units
  const templates = [
    ['tpl-ps-1', 'sub-ps', 'ikk-01', 'Rekap Dokumen Perencanaan Teknis Konektivitas', 'PDF,XLSX', 1, 5],
    ['tpl-ppps-1', 'sub-ppps', 'ikk-02', 'Laporan Tindak Lanjut Pengawasan Perawatan Sarana', 'PDF,XLSX', 1, 5],
    ['tpl-psmn-1', 'sub-psmn', 'ikk-03', 'Daftar Kesiapan Operasi Sarana Milik Negara (SMN)', 'PDF,XLSX', 1, 5],
    ['tpl-ksw1-1', 'sub-ksw1', 'ikk-04-w1', 'Berita Acara Tindak Lanjut Rampcheck Wilayah I', 'PDF', 1, 5],
    ['tpl-ksw1-2', 'sub-ksw1', 'ikk-05-w1', 'Rekap Penerbitan Sertifikat Sarana Wilayah I', 'PDF,XLSX', 1, 5],
    ['tpl-ksw2-1', 'sub-ksw2', 'ikk-04-w2', 'Berita Acara Tindak Lanjut Rampcheck Wilayah II', 'PDF', 1, 5],
    ['tpl-ksw2-2', 'sub-ksw2', 'ikk-05-w2', 'Rekap Penerbitan Sertifikat Sarana Wilayah II', 'PDF,XLSX', 1, 5],
    ['tpl-tu-1', 'dir-tu', 'ikk-11', 'Laporan Realisasi PNBP Bulanan (SIMPONI)', 'PDF,XLSX', 1, 5],
    ['tpl-tu-2', 'dir-tu', 'ikk-10', 'Cetakan Nilai Kinerja Anggaran (SMART/IKPA)', 'PDF', 0, 5],
    ['tpl-tu-3', 'dir-tu', 'ikk-07', 'Matriks Progres Penyusunan NSPK Sarana', 'PDF,DOCX', 1, 5],
  ];
  for (const t of templates) {
    db.prepare(`
      INSERT INTO supporting_document_templates (
        id, subdit_id, indicator_id, name, allowed_formats, requires_signature, deadline_day, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run(...t);
  }

  // 10. Create 12 periods for 2027 + seed Jan, Feb, Mar 2027 DEMO workflow data
  for (let m = 1; m <= 12; m++) {
    const pid = ensurePeriodAndDocuments(2027, m);
    if (m <= 2) {
      db.prepare(`UPDATE periods SET status = 'DITUTUP', closed_at = ? WHERE id = ?`).run(
        `2027-0${m + 1}-10T17:00:00Z`,
        pid
      );
    }
  }

  // 11. Monthly targets for all 14 indicators across Jan-Dec 2027 (locked for demo workflow)
  const monthlyValuesMap: Record<string, number[]> = {
    'ikk-01': [90, 92, 92, 94, 94, 95, 95, 95, 95, 95, 95, 95],
    'ikk-02': [88, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90, 90],
    'ikk-03': [90, 90, 92, 92, 92, 92, 92, 92, 92, 92, 92, 92],
    'ikk-04-w1': [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10],
    'ikk-05-w1': [20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20],
    'ikk-04-w2': [8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8],
    'ikk-05-w2': [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15],
    'ikk-06': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3.65],
    'ikk-07': [0, 0, 2, 0, 0, 2, 0, 0, 2, 0, 0, 2],
    'ikk-08': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 82.5],
    'ikk-09': [0, 0, 3.6, 0, 0, 3.8, 0, 0, 3.9, 0, 0, 4.0],
    'ikk-10': [88, 89, 90, 90, 91, 91, 91, 92, 92, 92, 92, 92],
    'ikk-11': [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100],
    'ikk-12': [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 85],
  };

  for (const ind of indicators) {
    const arr = monthlyValuesMap[ind.id] ?? Array(12).fill(ind.target);
    for (let m = 1; m <= 12; m++) {
      db.prepare(`
        INSERT INTO monthly_targets (
          id, indicator_id, year, month, target_value, distribution_pattern, status,
          submitted_by, submitted_at, approved_by, approved_at, locked_at, is_demo_data
        ) VALUES (?, ?, 2027, ?, ?, 'MANUAL', 'TERKUNCI', 'usr-pic-ps', '2027-01-03T08:00:00Z', 'usr-verif-demo', '2027-01-04T10:00:00Z', '2027-01-04T10:00:00Z', 1)
      `).run(uuid(), ind.id, m, arr[m - 1]);
    }
  }

  // Create sample file on disk so preview/download works for seeded DEMO documents
  const demoSampleFile = path.join(UPLOADS_DIR, 'demo-bukti-dukung-resmi.txt');
  if (!fs.existsSync(demoSampleFile)) {
    fs.writeFileSync(
      demoSampleFile,
      'DOKUMEN CONTOH [DEMO] - DIREKTORAT SARANA PERKERETAAPIAN\nDigunakan hanya untuk simulasi alur verifikasi dan pratinjau unduhan privat.\n',
      'utf8'
    );
  }

  // 12. Seed Required Document states & Realizations for Jan, Feb, Mar 2027 (DEMO)
  const sampleRealizations: Array<{
    indId: string;
    month: number;
    num: number;
    den: number;
    val: number;
    wfStatus: string;
    picId: string;
    evalText: string;
    constraints: string;
  }> = [
    // Januari 2027 (Disetujui)
    { indId: 'ikk-01', month: 1, num: 9, den: 10, val: 90, wfStatus: 'DISETUJUI', picId: 'usr-pic-ps', evalText: '9 dari 10 dokumen perencanaan konektivitas selesai sesuai jadwal.', constraints: 'Tidak ada kendala berarti.' },
    { indId: 'ikk-02', month: 1, num: 78, den: 100, val: 78, wfStatus: 'DISETUJUI', picId: 'usr-pic-ppps', evalText: 'Tindak lanjut perawatan di 3 Dipo masih menunggu pengadaan suku cadang.', constraints: 'Keterlambatan pengiriman komponen rem.' },
    { indId: 'ikk-03', month: 1, num: 86, den: 100, val: 86, wfStatus: 'DISETUJUI', picId: 'usr-pic-psmn', evalText: 'Kesiapan operasi SMN mencapai 86%.', constraints: '2 rangkaian menjalani perawatan P24.' },
    { indId: 'ikk-04-w1', month: 1, num: 9, den: 1, val: 9, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw1', evalText: '9 unit sarana Wilayah I telah ditindaklanjuti sesuai temuan rampcheck.', constraints: '1 unit menunggu verifikasi ulang.' },
    { indId: 'ikk-05-w1', month: 1, num: 19, den: 1, val: 19, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw1', evalText: '19 sertifikat uji sarana Wilayah I diterbitkan.', constraints: '-' },
    { indId: 'ikk-04-w2', month: 1, num: 8, den: 1, val: 8, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw2', evalText: 'Seluruh 8 unit rampcheck Wilayah II selesai ditindaklanjuti.', constraints: '-' },
    { indId: 'ikk-05-w2', month: 1, num: 18, den: 1, val: 18, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw2', evalText: 'Percepatan pengujian 18 sarana di Wilayah II.', constraints: 'Target bulanan terlampaui karena permohonan operator meningkat.' },
    { indId: 'ikk-10', month: 1, num: 85, den: 1, val: 85, wfStatus: 'DISETUJUI', picId: 'usr-pic-tu', evalText: 'Nilai indikatif kinerja anggaran Januari.', constraints: 'Optimalisasi RPD awal tahun.' },
    { indId: 'ikk-11', month: 1, num: 96, den: 100, val: 96, wfStatus: 'DISETUJUI', picId: 'usr-pic-tu', evalText: 'Realisasi PNBP jasa pengujian sarana tercapai 96%.', constraints: '-' },

    // Februari 2027 (Disetujui)
    { indId: 'ikk-01', month: 2, num: 92, den: 100, val: 92, wfStatus: 'DISETUJUI', picId: 'usr-pic-ps', evalText: 'Seluruh paket perencanaan teknis Februari rampung.', constraints: '-' },
    { indId: 'ikk-02', month: 2, num: 85, den: 100, val: 85, wfStatus: 'DISETUJUI', picId: 'usr-pic-ppps', evalText: 'Capaian meningkat menjadi 94.44% dari target 90%.', constraints: '-' },
    { indId: 'ikk-03', month: 2, num: 89, den: 100, val: 89, wfStatus: 'DISETUJUI', picId: 'usr-pic-psmn', evalText: 'Kesiapan operasi SMN naik menjadi 89%.', constraints: '-' },
    { indId: 'ikk-04-w1', month: 2, num: 8, den: 1, val: 8, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw1', evalText: '8 unit selesai ditindaklanjuti (80% dari target 10 unit).', constraints: 'Cuaca ekstrem menghambat inspeksi lapangan.' },
    { indId: 'ikk-05-w1', month: 2, num: 20, den: 1, val: 20, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw1', evalText: '20 sertifikat diterbitkan tepat waktu.', constraints: '-' },
    { indId: 'ikk-04-w2', month: 2, num: 9, den: 1, val: 9, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw2', evalText: '9 unit Wilayah II ditindaklanjuti (112.5%).', constraints: '-' },
    { indId: 'ikk-05-w2', month: 2, num: 15, den: 1, val: 15, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw2', evalText: '15 sertifikat diterbitkan sesuai target.', constraints: '-' },
    { indId: 'ikk-10', month: 2, num: 88, den: 1, val: 88, wfStatus: 'DISETUJUI', picId: 'usr-pic-tu', evalText: 'Kinerja anggaran Februari membaik.', constraints: '-' },
    { indId: 'ikk-11', month: 2, num: 104, den: 100, val: 104, wfStatus: 'DISETUJUI', picId: 'usr-pic-tu', evalText: 'Realisasi PNBP Februari melampaui target bulanan.', constraints: '-' },

    // Maret 2027 (Campuran: Disetujui, Diajukan untuk antrean Verifikasi, dan Dikembalikan)
    { indId: 'ikk-01', month: 3, num: 90, den: 100, val: 90, wfStatus: 'DISETUJUI', picId: 'usr-pic-ps', evalText: 'Capaian Maret sesuai rentang On Track.', constraints: '-' },
    { indId: 'ikk-02', month: 3, num: 74, den: 100, val: 74, wfStatus: 'DISETUJUI', picId: 'usr-pic-ppps', evalText: 'Tindak lanjut pengawasan menurun akibat antrean suku cadang dipo Sumatera.', constraints: 'Kendala logistik dipo.' },
    { indId: 'ikk-03', month: 3, num: 91, den: 100, val: 91, wfStatus: 'DIAJUKAN', picId: 'usr-pic-psmn', evalText: 'Pengajuan realisasi Maret menunggu verifikasi.', constraints: '-' },
    { indId: 'ikk-04-w1', month: 3, num: 9, den: 1, val: 9, wfStatus: 'DIAJUKAN', picId: 'usr-pic-ksw1', evalText: '9 unit rampcheck Wilayah I selesai.', constraints: '-' },
    { indId: 'ikk-05-w1', month: 3, num: 23, den: 1, val: 23, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw1', evalText: 'Percepatan sertifikasi sarana baru Wilayah I (115%).', constraints: 'Banyak pengajuan sertifikasi baru dari operator.' },
    { indId: 'ikk-04-w2', month: 3, num: 8, den: 1, val: 8, wfStatus: 'DIKEMBALIKAN', picId: 'usr-pic-ksw2', evalText: '8 unit rampcheck Wilayah II.', constraints: 'Menunggu tanda tangan pejabat pada berita acara.' },
    { indId: 'ikk-05-w2', month: 3, num: 15, den: 1, val: 15, wfStatus: 'DISETUJUI', picId: 'usr-pic-ksw2', evalText: '15 sertifikat Wilayah II terbit.', constraints: '-' },
    { indId: 'ikk-07', month: 3, num: 2, den: 1, val: 2, wfStatus: 'DIAJUKAN', picId: 'usr-pic-tu', evalText: '2 dokumen NSPK Triwulan I diajukan untuk verifikasi.', constraints: '-' },
    { indId: 'ikk-09', month: 3, num: 3.7, den: 1, val: 3.7, wfStatus: 'DISETUJUI', picId: 'usr-pic-tu', evalText: 'Skor penerapan manajemen risiko Triwulan I.', constraints: '-' },
    { indId: 'ikk-10', month: 3, num: 89, den: 1, val: 89, wfStatus: 'DISETUJUI', picId: 'usr-pic-tu', evalText: 'Nilai kinerja anggaran indikatif Maret.', constraints: '-' },
    { indId: 'ikk-11', month: 3, num: 102, den: 100, val: 102, wfStatus: 'DISETUJUI', picId: 'usr-pic-tu', evalText: 'Realisasi PNBP Triwulan I terjaga di atas 100%.', constraints: '-' },
  ];

  // Mark required documents for Jan-Mar
  for (const r of sampleRealizations) {
    const periodRow = db.prepare(`SELECT id FROM periods WHERE year = 2027 AND month = ?`).get(r.month) as { id: string };
    const tgtRow = db.prepare(`SELECT target_value FROM monthly_targets WHERE indicator_id = ? AND year = 2027 AND month = ?`).get(r.indId, r.month) as { target_value: number };
    const capaian = calculateCapaianBulanan(r.val, tgtRow.target_value, 'MAKIN_TINGGI_MAKIN_BAIK');
    const statusCap = getStatusCapaian(capaian);
    const realId = uuid();
    const submittedAt = r.month === 3 && r.wfStatus === 'DIAJUKAN'
      ? '2027-04-02T09:00:00Z'
      : `2027-0${r.month + 1}-04T09:00:00Z`;

    db.prepare(`
      INSERT INTO realizations (
        id, indicator_id, period_id, year, month, numerator, denominator, realization_value,
        capaian_percent, status_capaian, workflow_status, evaluation, constraints,
        verification_notes, submitted_by, submitted_at, verified_by, verified_at, is_demo_data
      ) VALUES (?, ?, ?, 2027, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      realId, r.indId, periodRow.id, r.month, r.num, r.den, r.val,
      capaian, statusCap, r.wfStatus, r.evalText, r.constraints,
      r.wfStatus === 'DIKEMBALIKAN' ? 'Berita Acara belum memuat tanda tangan Kepala Balai Uji; mohon unggah ulang dokumen yang telah ditandatangani.' : '',
      r.picId, submittedAt,
      r.wfStatus === 'DISETUJUI' || r.wfStatus === 'DIKEMBALIKAN' ? 'usr-verif-demo' : null,
      r.wfStatus === 'DISETUJUI' || r.wfStatus === 'DIKEMBALIKAN' ? `2027-0${r.month + 1}-05T14:00:00Z` : null
    );

    // Link required doc
    const reqDoc = db.prepare(`SELECT id FROM required_documents WHERE indicator_id = ? AND year = 2027 AND month = ?`).get(r.indId, r.month) as { id: string } | undefined;
    if (reqDoc) {
      const docStatus =
        r.wfStatus === 'DISETUJUI'
          ? 'SESUAI'
          : r.wfStatus === 'DIAJUKAN'
          ? 'MENUNGGU_VERIFIKASI'
          : 'KURANG_DITOLAK';

      db.prepare(`
        UPDATE required_documents
        SET status = ?, signature_verified = ?, rejection_notes = ?, verified_by = ?, verified_at = ?, is_demo_data = 1
        WHERE id = ?
      `).run(
        docStatus,
        docStatus === 'SESUAI' ? 1 : 0,
        docStatus === 'KURANG_DITOLAK' ? 'Tanda tangan pejabat berwenang belum tercantum pada halaman pengesahan.' : '',
        docStatus === 'SESUAI' || docStatus === 'KURANG_DITOLAK' ? 'usr-verif-demo' : null,
        docStatus === 'SESUAI' || docStatus === 'KURANG_DITOLAK' ? `2027-0${r.month + 1}-05T13:30:00Z` : null,
        reqDoc.id
      );

      db.prepare(`
        INSERT INTO submitted_documents (
          id, required_document_id, version, original_filename, stored_filename,
          mime_type, file_size, file_format, uploaded_by, is_current
        ) VALUES (?, ?, 1, ?, 'demo-bukti-dukung-resmi.txt', 'text/plain', 152, 'PDF', ?, 1)
      `).run(uuid(), reqDoc.id, `DEMO_${r.indId}_2027_${String(r.month).padStart(2, '0')}.pdf`, r.picId);

      db.prepare(`INSERT INTO realization_evidences (id, realization_id, required_document_id) VALUES (?, ?, ?)`).run(
        uuid(), realId, reqDoc.id
      );
    }
  }

  // 13. Seed Follow-ups for out-of-range indicators (Jan & Mar 2027)
  const rJanIkk02 = db.prepare(`SELECT id FROM realizations WHERE indicator_id = 'ikk-02' AND year = 2027 AND month = 1`).get() as { id: string };
  db.prepare(`
    INSERT INTO follow_ups (
      id, indicator_id, realization_id, year, month, cause_category, cause_description,
      specific_action, pic_name, due_date, expected_impact, status, before_capaian, after_capaian, created_by, is_demo_data
    ) VALUES (?, 'ikk-02', ?, 2027, 1, 'Kendala teknis',
      'Keterlambatan pengiriman komponen sistem pengereman pada 3 dipo lokomotif menghambat penyelesaian tindak lanjut temuan pengawasan.',
      'Melaksanakan inspeksi ulang dan percepatan distribusi komponen pengereman di Dipo Tanah Abang, Bandung, dan Cirebon bersama tim perawatan.',
      'Dewi Lestari (DEMO)', '2027-02-20', 'Capaian tindak lanjut pengawasan perawatan meningkat kembali di atas 90% pada periode Februari 2027.',
      'SELESAI', 88.64, 94.44, 'usr-pic-ppps', 1)
  `).run(uuid(), rJanIkk02.id);

  const rMarIkk02 = db.prepare(`SELECT id FROM realizations WHERE indicator_id = 'ikk-02' AND year = 2027 AND month = 3`).get() as { id: string };
  db.prepare(`
    INSERT INTO follow_ups (
      id, indicator_id, realization_id, year, month, cause_category, cause_description,
      specific_action, pic_name, due_date, expected_impact, status, before_capaian, after_capaian, created_by, is_demo_data
    ) VALUES (?, 'ikk-02', ?, 2027, 3, 'Keterbatasan sumber daya',
      'Penumpukan jadwal pemeriksaan perawatan berkala di balai yasa wilayah Sumatera menurunkan rasio penyelesaian tindak lanjut.',
      'Menugaskan 2 tim pengawas tambahan ke Balai Yasa Lahat dan Padang untuk menyelesaikan verifikasi 18 temuan perawatan sarana tertunda.',
      'Dewi Lestari (DEMO)', '2027-04-25', 'Menurunkan backlog temuan perawatan hingga minimal 92% pada bulan April 2027.',
      'BERJALAN', 82.22, NULL, 'usr-pic-ppps', 1)
  `).run(uuid(), rMarIkk02.id);

  const rMarIkk05w1 = db.prepare(`SELECT id FROM realizations WHERE indicator_id = 'ikk-05-w1' AND year = 2027 AND month = 3`).get() as { id: string };
  db.prepare(`
    INSERT INTO follow_ups (
      id, indicator_id, realization_id, year, month, cause_category, cause_description,
      specific_action, pic_name, due_date, expected_impact, excess_explanation, status, before_capaian, created_by, is_demo_data
    ) VALUES (?, 'ikk-05-w1', ?, 2027, 3, 'Faktor eksternal',
      'Lonjakan permohonan uji pertama dan uji berkala rangkaian KRL baru pada bulan Maret menyebabkan realisasi mencapai 115%.',
      'Melakukan kalibrasi proyeksi jadwal permohonan sertifikasi operator Wilayah I pada kuartal II agar distribusi target bulanan tetap proporsional.',
      'Fajar Ramadhan (DEMO)', '2027-04-18', 'Proyeksi sertifikasi triwulan II terpetakan akurat dalam rentang 90–110%.',
      'Percepatan kegiatan: Operator mengajukan permohonan sertifikasi sarana baru lebih awal dari jadwal semula.',
      'BERJALAN', 115, 'usr-pic-ksw1', 1)
  `).run(uuid(), rMarIkk05w1.id);

  // 14. Seed Milestones for Annual / Quarterly TU IKKs
  const milestoneSeeds = [
    ['ikk-06', 2027, 'Semester I', 'Penyusunan Instrumen & Pengumpulan Data Survei IKM Tahap I', '2027-06-30', null, 'BELUM_JATUH_TEMPO', ''],
    ['ikk-06', 2027, 'Tahunan', 'Penetapan Laporan Akhir Indeks Kepuasan Masyarakat 2027', '2027-12-15', null, 'BELUM_JATUH_TEMPO', ''],
    ['ikk-07', 2027, 'Triwulan I', 'Penyampaian 2 Rancangan NSPK Bidang Sarana Perkeretaapian', '2027-03-31', '2027-03-29', 'TEPAT_WAKTU', 'Draft NSPK telah disampaikan ke Bagian Hukum.'],
    ['ikk-08', 2027, 'Triwulan II', 'Reviu Dokumen Perjanjian Kinerja & Rencana Aksi AKIP', '2027-06-30', null, 'BELUM_JATUH_TEMPO', ''],
    ['ikk-12', 2027, 'Triwulan III', 'Audit Kearsipan Internal Unit Tata Usaha Direktorat', '2027-09-30', null, 'BELUM_JATUH_TEMPO', ''],
  ];
  for (const ms of milestoneSeeds) {
    db.prepare(`
      INSERT INTO milestones (
        id, indicator_id, year, quarter_or_stage, title, due_date, submitted_date, status, evidence_note, is_demo_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(uuid(), ...ms);
  }

  // 15. Seed Notifications (1 daily summary per PIC)
  const notifSeeds = [
    ['usr-pic-psmn', 'sub-psmn', 'Ringkasan Pengingat Periode Maret 2027 (DEMO)', 'Subdit Pengelolaan Sarana Milik Negara: Realisasi IKK-03 Maret 2027 telah diajukan dan sedang menunggu verifikasi.', 'H3', '/realisasi', 'Maret 2027', '2027-04-05'],
    ['usr-pic-ksw2', 'sub-ksw2', 'Dokumen & Realisasi Dikembalikan (DEMO)', 'Subdit Kelaikan Sarana Wilayah II: Berita Acara Rampcheck Maret 2027 dikembalikan karena tanda tangan pejabat belum tercantum.', 'H5', '/data-dukung', 'Maret 2027', '2027-04-05'],
    ['usr-verif-demo', null, 'Antrean Verifikasi Menunggu Pemeriksaan (DEMO)', 'Terdapat 3 pengajuan realisasi dan dokumen dukung periode Maret 2027 yang siap diverifikasi.', 'H6', '/verifikasi', 'Maret 2027', '2027-04-08'],
  ];
  for (const n of notifSeeds) {
    const nid = uuid();
    db.prepare(`
      INSERT INTO notifications (
        id, user_id, subdit_id, title, message, reminder_stage, target_route, period_label, due_date, is_read, channel
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'IN_APP')
    `).run(nid, ...n);
    db.prepare(`
      INSERT INTO notification_logs (id, notification_id, recipient_user_id, channel, delivery_status, detail)
      VALUES (?, ?, ?, 'IN_APP', 'TERKIRIM', 'Ringkasan notifikasi harian berhasil dikirim ke kotak masuk aplikasi.')
    `).run(uuid(), nid, n[0]);
  }

  // 16. Initial Audit Log
  writeAuditLog({
    userId: 'usr-admin-demo',
    userName: 'Sistem Inisialisasi',
    userRole: 'ADMIN_SISTEM',
    activityType: 'SEED_DATA_DEMO',
    objectType: 'system',
    objectId: 'py-2027',
    newValue: { units: 6, uniqueIkk: 12, reportingRows: 14, note: 'Data contoh awal berlabel DEMO' },
  });
}
