import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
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
} from '../shared/calculations';
import {
  MONTHS_ID,
  type AnnualMethodType,
  type DirectionType,
  type DistributionPattern,
  type FrequencyType,
  type RoleCode,
} from '../shared/types';
import {
  canAccessSubditData,
  canApproveTargets,
  canEditTargets,
  canManageAdminSettings,
  canModifyData,
  canReopenPeriod,
  canVerifySubmission,
  createAuthMiddleware,
  hashPassword,
  requireRoles,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth';
import {
  db,
  ensurePeriodAndDocuments,
  getThresholdsFromConfig,
  getUserSessionById,
  UPLOADS_DIR,
  uuid,
  writeAuditLog,
} from './db';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const safeExt = path.extname(file.originalname).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 12);
    cb(null, `${uuid()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
});

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  return req.ip ?? '';
}

function addWorkingDaysCount(fromIso: string, nowIso: string): number {
  const start = new Date(fromIso);
  const end = new Date(nowIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return 0;
  }
  let count = 0;
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);
  const endDate = new Date(end);
  endDate.setHours(0, 0, 0, 0);
  while (cursor < endDate) {
    cursor.setDate(cursor.getDate() + 1);
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      count++;
    }
  }
  return count;
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  const requireAuth = createAuthMiddleware(getUserSessionById);

  // ========================
  // AUTH & PUBLIC METADATA
  // ========================
  router.get('/auth/demo-accounts', (_req: Request, res: Response) => {
    const rows = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.jabatan, u.role_code, u.subdit_id, s.short_name as subdit_short
        FROM users u
        LEFT JOIN subdit s ON s.id = u.subdit_id
        WHERE u.is_demo = 1 AND u.is_active = 1
        ORDER BY CASE u.role_code
          WHEN 'PIMPINAN' THEN 1
          WHEN 'VERIFIKATOR' THEN 2
          WHEN 'ADMIN_SISTEM' THEN 3
          ELSE 4
        END, s.sort_order ASC
      `)
      .all();
    res.json({ accounts: rows });
  });

  router.post('/auth/login', (req: Request, res: Response) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      return;
    }

    const row = db
      .prepare(`SELECT id, password_hash, is_active, is_demo FROM users WHERE LOWER(email) = ?`)
      .get(email) as { id: string; password_hash: string | null; is_active: number; is_demo: number } | undefined;

    if (!row || row.is_active !== 1) {
      res.status(401).json({ error: 'Email atau kata sandi tidak valid.' });
      return;
    }

    if (!row.password_hash) {
      res.status(401).json({
        error:
          'Akun demo ini belum memiliki kata sandi khusus. Gunakan panel Akses Cepat Demo di bawah atau atur kata sandi melalui menu Profil setelah masuk.',
      });
      return;
    }

    if (!verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Email atau kata sandi tidak valid.' });
      return;
    }

    const user = getUserSessionById(row.id);
    if (!user) {
      res.status(401).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const token = signSessionToken(user);
    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'LOGIN',
      objectType: 'auth',
      objectId: user.id,
      ipAddress: getClientIp(req),
      userAgent: String(req.headers['user-agent'] ?? ''),
    });

    res.json({ token, user });
  });

  router.post('/auth/demo-login', (req: Request, res: Response) => {
    const userId = String(req.body?.userId ?? '').trim();
    if (!userId) {
      res.status(400).json({ error: 'ID akun demo wajib dipilih.' });
      return;
    }

    const row = db
      .prepare(`SELECT id, is_demo, is_active FROM users WHERE id = ?`)
      .get(userId) as { id: string; is_demo: number; is_active: number } | undefined;

    if (!row || row.is_demo !== 1 || row.is_active !== 1) {
      res.status(403).json({ error: 'Akun ini bukan akun pengujian DEMO aktif.' });
      return;
    }

    const user = getUserSessionById(row.id);
    if (!user) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const token = signSessionToken(user);
    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'DEMO_LOGIN',
      objectType: 'auth',
      objectId: user.id,
      ipAddress: getClientIp(req),
      userAgent: String(req.headers['user-agent'] ?? ''),
    });

    res.json({ token, user, isDemoSession: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  router.patch('/auth/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const name = String(req.body?.name ?? '').trim();
    const nip = String(req.body?.nip ?? '').trim();
    const jabatan = String(req.body?.jabatan ?? '').trim();
    const newPassword = String(req.body?.newPassword ?? '');

    if (!name) {
      res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
      return;
    }

    db.prepare(`
      UPDATE users SET name = ?, nip = ?, jabatan = ?, updated_at = datetime('now') WHERE id = ?
    `).run(name, nip, jabatan, user.id);

    if (newPassword) {
      if (newPassword.length < 8) {
        res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
        return;
      }
      db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
        hashPassword(newPassword),
        user.id
      );
    }

    const updated = getUserSessionById(user.id);
    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'UPDATE_PROFILE',
      objectType: 'users',
      objectId: user.id,
      newValue: { name, nip, jabatan, passwordChanged: Boolean(newPassword) },
      ipAddress: getClientIp(req),
    });

    res.json({ user: updated });
  });

  // ========================
  // COMMON MASTER REFERENCE
  // ========================
  router.get('/meta/filters', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const years = db.prepare(`SELECT * FROM performance_years ORDER BY year DESC`).all();
    const subdits =
      user.role === 'PIC_SUBDIT' && user.subditId
        ? db.prepare(`SELECT * FROM subdit WHERE id = ? AND is_active = 1`).all(user.subditId)
        : db.prepare(`SELECT * FROM subdit WHERE is_active = 1 ORDER BY sort_order ASC`).all();
    const thresholds = getThresholdsFromConfig();
    const unreadNotifCount = (
      db
        .prepare(`SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0`)
        .get(user.id) as { c: number }
    ).c;

    res.json({ years, subdits, thresholds, unreadNotifCount });
  });

  // ========================
  // MODUL 1 & 2: DASHBOARD & CAPAIAN KINERJA
  // ========================
  function getCapaianRows(params: {
    user: NonNullable<AuthenticatedRequest['authUser']>;
    year: number;
    month: number;
    subditFilter?: string;
    approvedOnly?: boolean;
  }) {
    const { user, year, month, subditFilter, approvedOnly } = params;
    const thresholds = getThresholdsFromConfig();

    let where = `WHERE i.is_active = 1 AND py.year = ?`;
    const queryParams: Array<string | number> = [year];

    if (user.role === 'PIC_SUBDIT' && user.subditId) {
      where += ` AND i.subdit_id = ?`;
      queryParams.push(user.subditId);
    } else if (subditFilter && subditFilter !== 'ALL') {
      where += ` AND i.subdit_id = ?`;
      queryParams.push(subditFilter);
    }

    const indicators = db
      .prepare(`
        SELECT i.*, s.name as sasaran_name, s.code as sasaran_code,
               sub.name as subdit_name, sub.short_name as subdit_short_name, sub.is_tu
        FROM indicators i
        JOIN sasaran s ON s.id = i.sasaran_id
        JOIN performance_years py ON py.id = s.performance_year_id
        JOIN subdit sub ON sub.id = i.subdit_id
        ${where}
        ORDER BY sub.sort_order ASC, i.code ASC
      `)
      .all(...queryParams) as Array<Record<string, unknown>>;

    const rows = indicators.map((ind, idx) => {
      const indId = String(ind.id);
      const freq = ind.frequency_code as FrequencyType;
      const dir = ind.direction as DirectionType;
      const isReportingMonth = isReportingMonthForFrequency(freq, month);

      const allTargets = db
        .prepare(`SELECT month, target_value, status FROM monthly_targets WHERE indicator_id = ? AND year = ? ORDER BY month ASC`)
        .all(indId, year) as Array<{ month: number; target_value: number; status: string }>;

      const realQuery = approvedOnly
        ? `SELECT * FROM realizations WHERE indicator_id = ? AND year = ? AND workflow_status = 'DISETUJUI' ORDER BY month ASC`
        : `SELECT * FROM realizations WHERE indicator_id = ? AND year = ? ORDER BY month ASC`;
      const allReals = db.prepare(realQuery).all(indId, year) as Array<Record<string, unknown>>;

      const targetMap = new Map(allTargets.map((t) => [t.month, t]));
      const realMap = new Map(allReals.map((r) => [Number(r.month), r]));

      const currentTargetRow = targetMap.get(month);
      const currentRealRow = realMap.get(month);

      const monthlyTarget = currentTargetRow ? Number(currentTargetRow.target_value) : null;
      const monthlyReal =
        currentRealRow && currentRealRow.realization_value !== null
          ? Number(currentRealRow.realization_value)
          : null;

      // Only compute monthly capaian if it is an active reporting month or data exists on that reporting month
      const capaian = isReportingMonth
        ? calculateCapaianBulanan(monthlyReal, monthlyTarget, dir)
        : null;
      const statusCapaian = isReportingMonth
        ? getStatusCapaian(capaian, thresholds)
        : 'KOSONG';

      // Doc status for this indicator & month
      const reqDoc = db
        .prepare(`SELECT status, is_permanently_late FROM required_documents WHERE indicator_id = ? AND year = ? AND month = ?`)
        .get(indId, year, month) as { status: string; is_permanently_late: number } | undefined;

      // Milestone status for non-monthly IKKs
      const milestone = db
        .prepare(`SELECT status, title, due_date FROM milestones WHERE indicator_id = ? AND year = ? ORDER BY due_date ASC LIMIT 1`)
        .get(indId, year) as { status: string; title: string; due_date: string } | undefined;

      // 12-month history strip
      const history12 = Array.from({ length: 12 }, (_, mIdx) => {
        const m = mIdx + 1;
        const t = targetMap.get(m);
        const r = realMap.get(m);
        const rep = isReportingMonthForFrequency(freq, m);
        const val = r && r.realization_value !== null ? Number(r.realization_value) : null;
        const cap = rep ? calculateCapaianBulanan(val, t ? Number(t.target_value) : null, dir) : null;
        return {
          month: m,
          target: t ? Number(t.target_value) : null,
          realisasi: val,
          capaian: cap,
          status: rep ? getStatusCapaian(cap, thresholds) : 'KOSONG',
          workflowStatus: r ? String(r.workflow_status) : 'KOSONG',
        };
      });

      const ytd = calculateCapaianYTD(
        history12.map((h) => ({ month: h.month, target: h.target, realisasi: h.realisasi })),
        month,
        dir
      );

      const dual = calculateCapaianTahunanDual(
        history12.map((h) => ({ month: h.month, target: h.target, realisasi: h.realisasi })),
        Number(ind.annual_target),
        dir,
        ind.annual_method as AnnualMethodType,
        ind.calculation_type === 'AKUMULASI' || ind.calculation_type === 'GABUNGAN_WILAYAH'
      );

      return {
        no: idx + 1,
        id: indId,
        code: String(ind.code),
        name: String(ind.name),
        sasaranCode: String(ind.sasaran_code),
        sasaranName: String(ind.sasaran_name),
        subditId: String(ind.subdit_id),
        subditName: String(ind.subdit_name),
        subditShortName: String(ind.subdit_short_name),
        unit: String(ind.unit),
        calculationType: String(ind.calculation_type),
        direction: dir,
        formulaDescription: String(ind.formula_description),
        annualMethod: ind.annual_method as AnnualMethodType,
        frequencyCode: freq,
        combinedGroupCode: ind.combined_group_code ? String(ind.combined_group_code) : null,
        annualTarget: Number(ind.annual_target),
        targetBulanan: monthlyTarget,
        targetStatus: currentTargetRow ? String(currentTargetRow.status) : 'BELUM_ADA',
        realisasiBulanan: monthlyReal,
        persentaseCapaian: capaian,
        statusCapaian,
        isReportingMonth,
        milestoneStatus: !isReportingMonth ? (milestone?.status ?? 'BELUM_JATUH_TEMPO') : null,
        milestoneTitle: milestone?.title ?? null,
        statusDataDukung: reqDoc ? String(reqDoc.status) : 'BELUM_ADA',
        isDocLate: reqDoc ? Number(reqDoc.is_permanently_late) === 1 : false,
        statusVerifikasi: currentRealRow ? String(currentRealRow.workflow_status) : 'BELUM_INPUT',
        realizationId: currentRealRow ? String(currentRealRow.id) : null,
        evaluation: currentRealRow ? String(currentRealRow.evaluation ?? '') : '',
        constraints: currentRealRow ? String(currentRealRow.constraints ?? '') : '',
        ytd,
        dualAnnual: dual,
        history12,
        isDemoData: Number(ind.is_demo_data) === 1,
      };
    });

    return rows;
  }

  router.get('/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const year = Number(req.query.year ?? 2027);
    const month = Number(req.query.month ?? 3);
    const subditFilter = typeof req.query.subditId === 'string' ? req.query.subditId : 'ALL';
    const thresholds = getThresholdsFromConfig();

    const rows = getCapaianRows({ user, year, month, subditFilter, approvedOnly: false });

    // Count status across reporting rows
    const activeReportingRows = rows.filter((r) => r.isReportingMonth);
    const totalIkk = rows.length;
    const diBawah = activeReportingRows.filter((r) => r.statusCapaian === 'DI_BAWAH').length;
    const onTrack = activeReportingRows.filter((r) => r.statusCapaian === 'ON_TRACK').length;
    const melebihi = activeReportingRows.filter((r) => r.statusCapaian === 'MELEBIHI').length;
    const kosong = rows.filter((r) => !r.isReportingMonth || r.statusCapaian === 'KOSONG').length;
    const pctOnTrack =
      activeReportingRows.length > 0
        ? Math.round((onTrack / activeReportingRows.length) * 1000) / 10
        : 0;

    // Document compliance
    let docWhere = `WHERE year = ? AND month = ?`;
    const docParams: Array<string | number> = [year, month];
    if (user.role === 'PIC_SUBDIT' && user.subditId) {
      docWhere += ` AND subdit_id = ?`;
      docParams.push(user.subditId);
    } else if (subditFilter !== 'ALL') {
      docWhere += ` AND subdit_id = ?`;
      docParams.push(subditFilter);
    }
    const docs = db.prepare(`SELECT status FROM required_documents ${docWhere}`).all(...docParams) as Array<{ status: string }>;
    const docSesuai = docs.filter((d) => d.status === 'SESUAI').length;
    const docMenunggu = docs.filter((d) => d.status === 'MENUNGGU_VERIFIKASI').length;
    const docBelumAda = docs.filter((d) => d.status === 'BELUM_ADA').length;
    const docDitolak = docs.filter((d) => d.status === 'KURANG_DITOLAK').length;
    const docTerlambat = docs.filter((d) => d.status === 'TERLAMBAT').length;
    const pctDocComplete = docs.length > 0 ? Math.round((docSesuai / docs.length) * 1000) / 10 : 0;

    // Combined Wilayah I + II Direktorat calculation (NEVER average of percentages!)
    const allRowsUnfiltered =
      user.role === 'PIC_SUBDIT'
        ? []
        : getCapaianRows({ user, year, month, subditFilter: 'ALL', approvedOnly: false });

    const combinedMetrics: Array<{
      groupCode: string;
      name: string;
      wilayah1Real: number | null;
      wilayah1Target: number | null;
      wilayah2Real: number | null;
      wilayah2Target: number | null;
      realisasiGabungan: number | null;
      targetGabungan: number | null;
      capaianGabungan: number | null;
      status: string;
    }> = [];

    if (user.role !== 'PIC_SUBDIT') {
      for (const grp of [
        { code: 'IKK-RAMPCHECK', title: 'Tindak Lanjut Hasil Rampcheck (Gabungan Wilayah I & II)' },
        { code: 'IKK-SERTIFIKASI', title: 'Pemenuhan Sertifikasi Sarana (Gabungan Wilayah I & II)' },
      ]) {
        const w1 = allRowsUnfiltered.find((r) => r.combinedGroupCode === grp.code && r.subditId === 'sub-ksw1');
        const w2 = allRowsUnfiltered.find((r) => r.combinedGroupCode === grp.code && r.subditId === 'sub-ksw2');
        const gab = calculateGabunganWilayah(
          { realisasi: w1?.realisasiBulanan ?? null, target: w1?.targetBulanan ?? null },
          { realisasi: w2?.realisasiBulanan ?? null, target: w2?.targetBulanan ?? null }
        );
        combinedMetrics.push({
          groupCode: grp.code,
          name: grp.title,
          wilayah1Real: w1?.realisasiBulanan ?? null,
          wilayah1Target: w1?.targetBulanan ?? null,
          wilayah2Real: w2?.realisasiBulanan ?? null,
          wilayah2Target: w2?.targetBulanan ?? null,
          ...gab,
          status: getStatusCapaian(gab.capaianGabungan, thresholds),
        });
      }
    }

    // Chart 1: 12-month performance trend (target 100% baseline vs average capaian)
    const trendChart = MONTHS_ID.map((mName, idx) => {
      const m = idx + 1;
      const capValues = rows
        .map((r) => r.history12[idx]?.capaian)
        .filter((v): v is number => v !== null && Number.isFinite(v));
      const avgCap =
        capValues.length > 0
          ? Math.round((capValues.reduce((a, b) => a + b, 0) / capValues.length) * 100) / 100
          : null;
      return {
        month: m,
        bulan: mName.slice(0, 3),
        targetBaseline: 100,
        capaian: avgCap,
      };
    });

    // Chart 2: Capaian per Subdit
    const subditMap = new Map<string, { name: string; values: number[]; count: number }>();
    for (const r of rows) {
      if (!subditMap.has(r.subditId)) {
        subditMap.set(r.subditId, { name: r.subditShortName, values: [], count: 0 });
      }
      const entry = subditMap.get(r.subditId)!;
      entry.count++;
      if (r.persentaseCapaian !== null) {
        entry.values.push(r.persentaseCapaian);
      }
    }
    const perSubditChart = Array.from(subditMap.entries()).map(([id, item]) => ({
      subditId: id,
      subdit: item.name,
      capaian:
        item.values.length > 0
          ? Math.round((item.values.reduce((a, b) => a + b, 0) / item.values.length) * 100) / 100
          : 0,
      jumlahIkk: item.count,
    }));

    // Risky IKKs (out of 90-110%, returned, incomplete doc, or follow-up unfinished)
    const followUps = db
      .prepare(`SELECT * FROM follow_ups WHERE year = ? AND month = ?`)
      .all(year, month) as Array<Record<string, unknown>>;
    const followUpMap = new Map(followUps.map((f) => [String(f.indicator_id), f]));

    const riskyRows = rows
      .filter((r) => {
        if (!r.isReportingMonth) return false;
        const fu = followUpMap.get(r.id);
        const fuPending = fu && fu.status !== 'SELESAI';
        return (
          r.statusCapaian === 'DI_BAWAH' ||
          r.statusCapaian === 'MELEBIHI' ||
          r.statusVerifikasi === 'DIKEMBALIKAN' ||
          r.statusDataDukung === 'KURANG_DITOLAK' ||
          r.statusDataDukung === 'TERLAMBAT' ||
          r.statusDataDukung === 'BELUM_ADA' ||
          Boolean(fuPending)
        );
      })
      .map((r) => {
        const fu = followUpMap.get(r.id);
        let riskScore = 0;
        if (r.statusCapaian === 'DI_BAWAH') riskScore += 50;
        if (r.statusVerifikasi === 'DIKEMBALIKAN') riskScore += 40;
        if (r.statusDataDukung === 'TERLAMBAT' || r.statusDataDukung === 'KURANG_DITOLAK') riskScore += 30;
        if (r.statusCapaian === 'MELEBIHI') riskScore += 20;
        if (r.statusDataDukung === 'BELUM_ADA') riskScore += 15;
        return {
          indicatorId: r.id,
          code: r.code,
          name: r.name,
          subditName: r.subditShortName,
          target: r.targetBulanan,
          realisasi: r.realisasiBulanan,
          capaian: r.persentaseCapaian,
          status: r.statusCapaian,
          statusVerifikasi: r.statusVerifikasi,
          statusDataDukung: r.statusDataDukung,
          penyebab: fu ? String(fu.cause_category) : r.constraints || 'Belum diisi',
          tindakLanjut: fu ? String(fu.specific_action) : 'Belum ada rencana tindak lanjut',
          penanggungJawab: fu ? String(fu.pic_name) : '-',
          tenggat: fu ? String(fu.due_date) : '-',
          followUpStatus: fu ? String(fu.status) : 'BELUM_ADA',
          riskScore,
        };
      })
      .sort((a, b) => b.riskScore - a.riskScore);

    res.json({
      year,
      month,
      hasDemoData: rows.some((r) => r.isDemoData),
      stats: {
        totalIkk,
        diBawah,
        onTrack,
        melebihi,
        kosong,
        pctOnTrack,
        pctDocComplete,
        jumlahBerisiko: riskyRows.length,
      },
      combinedMetrics,
      charts: {
        trend: trendChart,
        perSubdit: perSubditChart,
        statusComposition: [
          { name: 'On Track (90–110%)', value: onTrack, color: '#16A34A' },
          { name: 'Di Bawah (<90%)', value: diBawah, color: '#DC2626' },
          { name: 'Melebihi (>110%)', value: melebihi, color: '#D97706' },
          { name: 'Kosong / Non-Periode', value: kosong, color: '#94A3B8' },
        ],
        documentCompliance: [
          { name: 'Sesuai', value: docSesuai, color: '#16A34A' },
          { name: 'Menunggu Verifikasi', value: docMenunggu, color: '#2563EB' },
          { name: 'Belum Ada', value: docBelumAda, color: '#94A3B8' },
          { name: 'Kurang / Ditolak', value: docDitolak, color: '#DC2626' },
          { name: 'Terlambat', value: docTerlambat, color: '#B45309' },
        ],
      },
      riskyRows,
    });
  });

  router.get('/capaian', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const year = Number(req.query.year ?? 2027);
    const month = Number(req.query.month ?? 3);
    const subditFilter = typeof req.query.subditId === 'string' ? req.query.subditId : 'ALL';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'ALL';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let rows = getCapaianRows({ user, year, month, subditFilter, approvedOnly: false });

    if (statusFilter !== 'ALL') {
      rows = rows.filter((r) => r.statusCapaian === statusFilter);
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          r.code.toLowerCase().includes(search) ||
          r.name.toLowerCase().includes(search) ||
          r.subditName.toLowerCase().includes(search)
      );
    }

    res.json({ rows, thresholds: getThresholdsFromConfig() });
  });

  router.get('/capaian/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const year = Number(req.query.year ?? 2027);
    const month = Number(req.query.month ?? 3);
    const id = String(req.params.id);

    const rows = getCapaianRows({ user, year, month, subditFilter: 'ALL', approvedOnly: false });
    const item = rows.find((r) => r.id === id);

    if (!item) {
      res.status(404).json({ error: 'Data IKK tidak ditemukan atau di luar cakupan unit kerja Anda.' });
      return;
    }

    const milestones = db
      .prepare(`SELECT * FROM milestones WHERE indicator_id = ? AND year = ? ORDER BY due_date ASC`)
      .all(id, year);

    const followUps = db
      .prepare(`SELECT * FROM follow_ups WHERE indicator_id = ? AND year = ? ORDER BY month DESC`)
      .all(id, year);

    res.json({ item, milestones, followUps });
  });

  // ========================
  // MODUL 3: PERENCANAAN TARGET
  // ========================
  router.get('/targets', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const year = Number(req.query.year ?? 2027);
    const subditFilter = typeof req.query.subditId === 'string' ? req.query.subditId : 'ALL';

    let where = `WHERE i.is_active = 1 AND py.year = ?`;
    const params: Array<string | number> = [year];

    if (user.role === 'PIC_SUBDIT' && user.subditId) {
      where += ` AND i.subdit_id = ?`;
      params.push(user.subditId);
    } else if (subditFilter !== 'ALL') {
      where += ` AND i.subdit_id = ?`;
      params.push(subditFilter);
    }

    const indicators = db
      .prepare(`
        SELECT i.*, sub.name as subdit_name, sub.short_name as subdit_short_name
        FROM indicators i
        JOIN sasaran s ON s.id = i.sasaran_id
        JOIN performance_years py ON py.id = s.performance_year_id
        JOIN subdit sub ON sub.id = i.subdit_id
        ${where}
        ORDER BY sub.sort_order ASC, i.code ASC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    const data = indicators.map((ind) => {
      const monthly = db
        .prepare(`SELECT * FROM monthly_targets WHERE indicator_id = ? AND year = ? ORDER BY month ASC`)
        .all(String(ind.id), year) as Array<Record<string, unknown>>;

      const months = Array.from({ length: 12 }, (_, idx) => {
        const m = idx + 1;
        const found = monthly.find((t) => Number(t.month) === m);
        return {
          month: m,
          targetValue: found ? Number(found.target_value) : 0,
          status: found ? String(found.status) : 'DRAF',
          pattern: found ? String(found.distribution_pattern) : 'MANUAL',
          revisionReason: found?.revision_reason ? String(found.revision_reason) : '',
        };
      });

      const sumMonthly = Math.round(months.reduce((a, b) => a + b.targetValue, 0) * 100) / 100;
      const overallStatus = months.every((m) => m.status === 'TERKUNCI')
        ? 'TERKUNCI'
        : months.some((m) => m.status === 'DIAJUKAN')
        ? 'DIAJUKAN'
        : months.some((m) => m.status === 'DISETUJUI')
        ? 'DISETUJUI'
        : 'DRAF';

      return {
        indicatorId: String(ind.id),
        code: String(ind.code),
        name: String(ind.name),
        unit: String(ind.unit),
        subditId: String(ind.subdit_id),
        subditName: String(ind.subdit_name),
        calculationType: String(ind.calculation_type),
        frequencyCode: String(ind.frequency_code),
        annualTarget: Number(ind.annual_target),
        sumMonthly,
        overallStatus,
        months,
      };
    });

    res.json({ year, items: data });
  });

  router.patch('/targets/:indicatorId/annual', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!canApproveTargets(user.role)) {
      res.status(403).json({ error: 'Hanya Verifikator yang berwenang menetapkan target tahunan.' });
      return;
    }

    const indicatorId = String(req.params.indicatorId);
    const annualTarget = Number(req.body?.annualTarget);
    const reason = String(req.body?.reason ?? '').trim();

    if (!Number.isFinite(annualTarget) || annualTarget < 0) {
      res.status(400).json({ error: 'Nilai target tahunan harus berupa angka valid (>= 0).' });
      return;
    }

    const existing = db.prepare(`SELECT * FROM indicators WHERE id = ?`).get(indicatorId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Indikator tidak ditemukan.' });
      return;
    }

    db.prepare(`UPDATE indicators SET annual_target = ?, is_demo_data = 0, updated_at = datetime('now') WHERE id = ?`).run(
      annualTarget,
      indicatorId
    );

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'UPDATE_ANNUAL_TARGET',
      objectType: 'indicators',
      objectId: indicatorId,
      oldValue: { annualTarget: existing.annual_target },
      newValue: { annualTarget, reason },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, annualTarget });
  });

  router.put('/targets/:indicatorId/monthly', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!canEditTargets(user.role)) {
      res.status(403).json({ error: 'Peran Anda tidak memiliki akses mengubah usulan target.' });
      return;
    }

    const indicatorId = String(req.params.indicatorId);
    const year = Number(req.body?.year ?? 2027);
    const pattern = String(req.body?.pattern ?? 'MANUAL') as DistributionPattern;
    const values = req.body?.values as number[];
    const action = String(req.body?.action ?? 'SAVE_DRAFT'); // SAVE_DRAFT | SUBMIT | REVISE
    const revisionReason = String(req.body?.revisionReason ?? '').trim();

    const ind = db.prepare(`SELECT * FROM indicators WHERE id = ?`).get(indicatorId) as Record<string, unknown> | undefined;
    if (!ind) {
      res.status(404).json({ error: 'Indikator tidak ditemukan.' });
      return;
    }

    if (!canAccessSubditData(user, String(ind.subdit_id))) {
      res.status(403).json({ error: 'Anda tidak diperbolehkan mengubah target subdit lain.' });
      return;
    }

    // Check if locked (only Verifikator can revise locked targets with reason)
    const lockedCount = (
      db
        .prepare(`SELECT COUNT(*) as c FROM monthly_targets WHERE indicator_id = ? AND year = ? AND status = 'TERKUNCI'`)
        .get(indicatorId, year) as { c: number }
    ).c;

    if (lockedCount > 0 && action !== 'REVISE') {
      res.status(400).json({ error: 'Target bulanan sudah TERKUNCI. Gunakan mekanisme revisi dengan alasan resmi oleh Verifikator.' });
      return;
    }

    if (action === 'REVISE') {
      if (user.role !== 'VERIFIKATOR') {
        res.status(403).json({ error: 'Revisi target terkunci hanya dapat dibuka oleh Verifikator.' });
        return;
      }
      if (!revisionReason) {
        res.status(400).json({ error: 'Alasan revisi target wajib diisi dan dicatat dalam audit log.' });
        return;
      }
    }

    let finalValues = Array.isArray(values) && values.length === 12 ? values.map((v) => Number(v)) : null;
    const isCumulative =
      ind.calculation_type === 'AKUMULASI' || ind.calculation_type === 'GABUNGAN_WILAYAH';

    if (pattern === 'RATA' || pattern === 'MUSIMAN') {
      if (!finalValues) {
        finalValues = distributeMonthlyTargets(Number(ind.annual_target), pattern, isCumulative);
      }
    }

    if (!finalValues || finalValues.some((v) => !Number.isFinite(v) || v < 0)) {
      res.status(400).json({ error: 'Seluruh 12 target bulanan harus berupa angka valid (>= 0).' });
      return;
    }

    // Cumulative IKK rule: sum of 12 monthly targets MUST equal annual target
    if (isCumulative && action === 'SUBMIT') {
      const sum = Math.round(finalValues.reduce((a, b) => a + b, 0) * 100) / 100;
      const annual = Math.round(Number(ind.annual_target) * 100) / 100;
      if (Math.abs(sum - annual) > 0.05) {
        res.status(400).json({
          error: `Untuk IKK jenis akumulasi/gabungan, total target 12 bulan (${sum}) wajib sama dengan target tahunan (${annual}).`,
        });
        return;
      }
    }

    const newStatus = action === 'SUBMIT' ? 'DIAJUKAN' : 'DRAF';

    for (let m = 1; m <= 12; m++) {
      const existing = db
        .prepare(`SELECT id FROM monthly_targets WHERE indicator_id = ? AND year = ? AND month = ?`)
        .get(indicatorId, year, m) as { id: string } | undefined;
      if (existing) {
        db.prepare(`
          UPDATE monthly_targets
          SET target_value = ?, distribution_pattern = ?, status = ?, revision_reason = ?,
              submitted_by = ?, submitted_at = CASE WHEN ? = 'DIAJUKAN' THEN datetime('now') ELSE submitted_at END,
              is_demo_data = 0, updated_at = datetime('now')
          WHERE id = ?
        `).run(finalValues[m - 1], pattern, newStatus, revisionReason || null, user.id, newStatus, existing.id);
      } else {
        db.prepare(`
          INSERT INTO monthly_targets (
            id, indicator_id, year, month, target_value, distribution_pattern, status,
            revision_reason, submitted_by, submitted_at, is_demo_data
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'DIAJUKAN' THEN datetime('now') ELSE NULL END, 0)
        `).run(uuid(), indicatorId, year, m, finalValues[m - 1], pattern, newStatus, revisionReason || null, user.id, newStatus);
      }
    }

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: action === 'REVISE' ? 'REVISE_TARGET' : action === 'SUBMIT' ? 'SUBMIT_MONTHLY_TARGET' : 'SAVE_MONTHLY_TARGET',
      objectType: 'monthly_targets',
      objectId: `${indicatorId}:${year}`,
      newValue: { pattern, status: newStatus, values: finalValues, revisionReason },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, status: newStatus, values: finalValues });
  });

  router.post('/targets/:indicatorId/approve-lock', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!canApproveTargets(user.role)) {
      res.status(403).json({ error: 'Hanya Verifikator yang berwenang menyetujui dan mengunci target.' });
      return;
    }

    const indicatorId = String(req.params.indicatorId);
    const year = Number(req.body?.year ?? 2027);

    const ind = db.prepare(`SELECT * FROM indicators WHERE id = ?`).get(indicatorId) as Record<string, unknown> | undefined;
    if (!ind) {
      res.status(404).json({ error: 'Indikator tidak ditemukan.' });
      return;
    }

    const rows = db
      .prepare(`SELECT target_value FROM monthly_targets WHERE indicator_id = ? AND year = ?`)
      .all(indicatorId, year) as Array<{ target_value: number }>;

    if (rows.length !== 12) {
      res.status(400).json({ error: 'Target 12 bulan belum lengkap.' });
      return;
    }

    const isCumulative =
      ind.calculation_type === 'AKUMULASI' || ind.calculation_type === 'GABUNGAN_WILAYAH';
    if (isCumulative) {
      const sum = Math.round(rows.reduce((a, b) => a + Number(b.target_value), 0) * 100) / 100;
      const annual = Math.round(Number(ind.annual_target) * 100) / 100;
      if (Math.abs(sum - annual) > 0.05) {
        res.status(400).json({
          error: `Total target 12 bulan (${sum}) tidak sama dengan target tahunan (${annual}).`,
        });
        return;
      }
    }

    db.prepare(`
      UPDATE monthly_targets
      SET status = 'TERKUNCI', approved_by = ?, approved_at = datetime('now'), locked_at = datetime('now'), updated_at = datetime('now')
      WHERE indicator_id = ? AND year = ?
    `).run(user.id, indicatorId, year);

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'APPROVE_AND_LOCK_TARGET',
      objectType: 'monthly_targets',
      objectId: `${indicatorId}:${year}`,
      newValue: { status: 'TERKUNCI' },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, status: 'TERKUNCI' });
  });

  // ========================
  // MODUL 4: DATA DUKUNG
  // ========================
  router.get('/documents', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const year = Number(req.query.year ?? 2027);
    const month = Number(req.query.month ?? 3);
    const subditFilter = typeof req.query.subditId === 'string' ? req.query.subditId : 'ALL';

    ensurePeriodAndDocuments(year, month);

    let where = `WHERE rd.year = ? AND rd.month = ?`;
    const params: Array<string | number> = [year, month];
    if (user.role === 'PIC_SUBDIT' && user.subditId) {
      where += ` AND rd.subdit_id = ?`;
      params.push(user.subditId);
    } else if (subditFilter !== 'ALL') {
      where += ` AND rd.subdit_id = ?`;
      params.push(subditFilter);
    }

    const docs = db
      .prepare(`
        SELECT rd.*, sub.name as subdit_name, sub.short_name as subdit_short_name,
               tpl.allowed_formats,
               sd.id as current_file_id, sd.version, sd.original_filename, sd.file_format,
               sd.file_size, sd.uploaded_at, u.name as uploader_name
        FROM required_documents rd
        JOIN subdit sub ON sub.id = rd.subdit_id
        JOIN supporting_document_templates tpl ON tpl.id = rd.template_id
        LEFT JOIN submitted_documents sd ON sd.required_document_id = rd.id AND sd.is_current = 1
        LEFT JOIN users u ON u.id = sd.uploaded_by
        ${where}
        ORDER BY sub.sort_order ASC, rd.document_name ASC
      `)
      .all(...params);

    res.json({ year, month, documents: docs });
  });

  router.get('/documents/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const id = String(req.params.id);

    const doc = db
      .prepare(`
        SELECT rd.*, sub.name as subdit_name, tpl.allowed_formats, tpl.requires_signature as tpl_req_sig
        FROM required_documents rd
        JOIN subdit sub ON sub.id = rd.subdit_id
        JOIN supporting_document_templates tpl ON tpl.id = rd.template_id
        WHERE rd.id = ?
      `)
      .get(id) as Record<string, unknown> | undefined;

    if (!doc) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }

    if (!canAccessSubditData(user, String(doc.subdit_id))) {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke dokumen subdit lain.' });
      return;
    }

    const versions = db
      .prepare(`
        SELECT sd.*, u.name as uploader_name
        FROM submitted_documents sd
        JOIN users u ON u.id = sd.uploaded_by
        WHERE sd.required_document_id = ?
        ORDER BY sd.version DESC
      `)
      .all(id);

    const history = db
      .prepare(`
        SELECT vh.*, u.name as actor_name
        FROM verification_history vh
        JOIN users u ON u.id = vh.actor_id
        WHERE vh.entity_type = 'DOCUMENT' AND vh.entity_id = ?
        ORDER BY vh.created_at DESC
      `)
      .all(id);

    res.json({ document: doc, versions, history });
  });

  router.post(
    '/documents/:id/upload',
    requireAuth,
    upload.single('file'),
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      if (!canModifyData(user.role)) {
        res.status(403).json({ error: 'Peran Pimpinan hanya memiliki akses baca.' });
        return;
      }

      const reqDocId = String(req.params.id);
      const doc = db
        .prepare(`
          SELECT rd.*, tpl.allowed_formats
          FROM required_documents rd
          JOIN supporting_document_templates tpl ON tpl.id = rd.template_id
          WHERE rd.id = ?
        `)
        .get(reqDocId) as Record<string, unknown> | undefined;

      if (!doc) {
        if (req.file) fs.unlinkSync(req.file.path);
        res.status(404).json({ error: 'Dokumen wajib tidak ditemukan.' });
        return;
      }

      if (!canAccessSubditData(user, String(doc.subdit_id))) {
        if (req.file) fs.unlinkSync(req.file.path);
        res.status(403).json({ error: 'Tidak diperbolehkan mengunggah dokumen untuk subdit lain.' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Berkas dokumen wajib dipilih.' });
        return;
      }

      const ext = path.extname(req.file.originalname).replace('.', '').toUpperCase() || 'FILE';
      const allowed = String(doc.allowed_formats)
        .split(',')
        .map((s) => s.trim().toUpperCase());

      if (!allowed.includes(ext) && !allowed.includes('ALL')) {
        fs.unlinkSync(req.file.path);
        res.status(400).json({
          error: `Format berkas .${ext} tidak sesuai template (${allowed.join(', ')}).`,
        });
        return;
      }

      const maxVerRow = db
        .prepare(`SELECT COALESCE(MAX(version), 0) as mv FROM submitted_documents WHERE required_document_id = ?`)
        .get(reqDocId) as { mv: number };
      const nextVersion = Number(maxVerRow.mv) + 1;

      db.prepare(`UPDATE submitted_documents SET is_current = 0 WHERE required_document_id = ?`).run(reqDocId);

      const subDocId = uuid();
      db.prepare(`
        INSERT INTO submitted_documents (
          id, required_document_id, version, original_filename, stored_filename,
          mime_type, file_size, file_format, uploaded_by, is_current
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `).run(
        subDocId,
        reqDocId,
        nextVersion,
        req.file.originalname,
        req.file.filename,
        req.file.mimetype,
        req.file.size,
        ext,
        user.id
      );

      // Permanent lateness check
      const todayIso = new Date().toISOString().slice(0, 10);
      const isLate = todayIso > String(doc.due_date) ? 1 : 0;

      db.prepare(`
        UPDATE required_documents
        SET status = 'MENUNGGU_VERIFIKASI',
            is_permanently_late = CASE WHEN is_permanently_late = 1 OR ? = 1 THEN 1 ELSE 0 END,
            is_demo_data = 0,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(isLate, reqDocId);

      writeAuditLog({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        activityType: 'UPLOAD_DOCUMENT',
        objectType: 'required_documents',
        objectId: reqDocId,
        newValue: { filename: req.file.originalname, version: nextVersion, isLate },
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true, version: nextVersion, isLate: isLate === 1 });
    }
  );

  router.get('/documents/file/:fileId/download', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const fileId = String(req.params.fileId);

    const fileRow = db
      .prepare(`
        SELECT sd.*, rd.subdit_id
        FROM submitted_documents sd
        JOIN required_documents rd ON rd.id = sd.required_document_id
        WHERE sd.id = ?
      `)
      .get(fileId) as Record<string, unknown> | undefined;

    if (!fileRow) {
      res.status(404).json({ error: 'Berkas tidak ditemukan.' });
      return;
    }

    if (!canAccessSubditData(user, String(fileRow.subdit_id))) {
      res.status(403).json({ error: 'Akses berkas privat ditolak.' });
      return;
    }

    const resolved = path.resolve(UPLOADS_DIR, path.basename(String(fileRow.stored_filename)));
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Berkas fisik tidak ditemukan di penyimpanan privat.' });
      return;
    }

    res.download(resolved, String(fileRow.original_filename));
  });

  // ========================
  // MODUL 5: INPUT REALISASI
  // ========================
  router.get('/realizations', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const year = Number(req.query.year ?? 2027);
    const month = Number(req.query.month ?? 3);

    ensurePeriodAndDocuments(year, month);
    const rows = getCapaianRows({ user, year, month, subditFilter: 'ALL', approvedOnly: false });

    const enriched = rows.map((row) => {
      const real = row.realizationId
        ? (db.prepare(`SELECT * FROM realizations WHERE id = ?`).get(row.realizationId) as Record<string, unknown> | undefined)
        : undefined;
      const availableDocs = db
        .prepare(`
          SELECT id, document_name, status, due_date
          FROM required_documents
          WHERE subdit_id = ? AND year = ? AND month = ?
        `)
        .all(row.subditId, year, month);
      const linkedEvidences = row.realizationId
        ? (db
            .prepare(`SELECT required_document_id FROM realization_evidences WHERE realization_id = ?`)
            .all(row.realizationId) as Array<{ required_document_id: string }>).map((e) => e.required_document_id)
        : [];

      return {
        ...row,
        numerator: real?.numerator ?? null,
        denominator: real?.denominator ?? null,
        additionalNotes: real?.additional_notes ? String(real.additional_notes) : '',
        verificationNotes: real?.verification_notes ? String(real.verification_notes) : '',
        availableDocs,
        linkedEvidences,
      };
    });

    res.json({ year, month, items: enriched });
  });

  router.post('/realizations', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!canModifyData(user.role)) {
      res.status(403).json({ error: 'Peran Pimpinan hanya memiliki akses baca.' });
      return;
    }

    const indicatorId = String(req.body?.indicatorId ?? '');
    const year = Number(req.body?.year ?? 2027);
    const month = Number(req.body?.month ?? 3);
    const numerator = req.body?.numerator !== null && req.body?.numerator !== '' ? Number(req.body.numerator) : null;
    const denominator = req.body?.denominator !== null && req.body?.denominator !== '' ? Number(req.body.denominator) : null;
    const manualValue =
      req.body?.realizationValue !== null && req.body?.realizationValue !== ''
        ? Number(req.body.realizationValue)
        : null;
    const evaluation = String(req.body?.evaluation ?? '').trim();
    const constraints = String(req.body?.constraints ?? '').trim();
    const additionalNotes = String(req.body?.additionalNotes ?? '').trim();
    const evidenceDocIds = Array.isArray(req.body?.evidenceDocIds)
      ? (req.body.evidenceDocIds as string[])
      : [];
    const action = String(req.body?.action ?? 'SAVE_DRAFT'); // SAVE_DRAFT | SUBMIT

    const ind = db.prepare(`SELECT * FROM indicators WHERE id = ?`).get(indicatorId) as Record<string, unknown> | undefined;
    if (!ind) {
      res.status(404).json({ error: 'Indikator tidak ditemukan.' });
      return;
    }

    if (!canAccessSubditData(user, String(ind.subdit_id))) {
      res.status(403).json({ error: 'Anda tidak diperbolehkan mengisi realisasi subdit lain.' });
      return;
    }

    const periodId = ensurePeriodAndDocuments(year, month);
    const period = db.prepare(`SELECT status FROM periods WHERE id = ?`).get(periodId) as { status: string };
    if (period.status === 'DITUTUP') {
      res.status(400).json({ error: 'Periode telah ditutup. Hubungi Verifikator untuk pembukaan kembali periode.' });
      return;
    }

    // Check locked target requirement
    const targetRow = db
      .prepare(`SELECT target_value, status FROM monthly_targets WHERE indicator_id = ? AND year = ? AND month = ?`)
      .get(indicatorId, year, month) as { target_value: number; status: string } | undefined;

    if (action === 'SUBMIT' && (!targetRow || targetRow.status !== 'TERKUNCI')) {
      res.status(400).json({
        error: 'IKK yang belum memiliki target bulanan TERKUNCI tidak boleh menerima pengajuan realisasi.',
      });
      return;
    }

    // Check existing realization lock
    const existing = db
      .prepare(`SELECT * FROM realizations WHERE indicator_id = ? AND year = ? AND month = ?`)
      .get(indicatorId, year, month) as Record<string, unknown> | undefined;

    if (existing && (existing.workflow_status === 'DIAJUKAN' || existing.workflow_status === 'DISETUJUI')) {
      res.status(400).json({
        error: 'Realisasi dengan status Diajukan atau Disetujui tidak dapat diubah oleh PIC.',
      });
      return;
    }

    // Compute realization value automatically
    let computedValue = manualValue;
    if (ind.calculation_type === 'PERSENTASE' && numerator !== null && denominator !== null && denominator > 0) {
      computedValue = Math.round((numerator / denominator) * 10000) / 100;
    } else if (computedValue === null && numerator !== null) {
      computedValue = numerator;
    }

    if (action === 'SUBMIT') {
      if (computedValue === null || !Number.isFinite(computedValue)) {
        res.status(400).json({ error: 'Nilai realisasi wajib terisi dengan angka valid sebelum diajukan.' });
        return;
      }
      if (!evaluation) {
        res.status(400).json({ error: 'Uraian evaluasi wajib diisi sebelum pengajuan.' });
        return;
      }
      if (evidenceDocIds.length === 0) {
        res.status(400).json({ error: 'Setiap realisasi wajib terhubung dengan minimal satu dokumen data dukung.' });
        return;
      }
      // Verify at least one linked doc actually has an uploaded file
      const uploadedCheck = db
        .prepare(`
          SELECT COUNT(*) as c FROM submitted_documents
          WHERE required_document_id IN (${evidenceDocIds.map(() => '?').join(',')}) AND is_current = 1
        `)
        .get(...evidenceDocIds) as { c: number };
      if (uploadedCheck.c === 0) {
        res.status(400).json({ error: 'Dokumen bukti dukung yang dipilih belum memiliki berkas terunggah.' });
        return;
      }
    }

    const thresholds = getThresholdsFromConfig();
    const capaian = calculateCapaianBulanan(
      computedValue,
      targetRow ? Number(targetRow.target_value) : null,
      ind.direction as DirectionType
    );
    const statusCapaian = getStatusCapaian(capaian, thresholds);
    const workflowStatus = action === 'SUBMIT' ? 'DIAJUKAN' : 'DRAF';

    let realId = existing ? String(existing.id) : uuid();
    if (existing) {
      db.prepare(`
        UPDATE realizations
        SET numerator = ?, denominator = ?, realization_value = ?, capaian_percent = ?,
            status_capaian = ?, workflow_status = ?, evaluation = ?, constraints = ?,
            additional_notes = ?, submitted_by = ?,
            submitted_at = CASE WHEN ? = 'DIAJUKAN' THEN datetime('now') ELSE submitted_at END,
            is_demo_data = 0, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        numerator,
        denominator,
        computedValue,
        capaian,
        statusCapaian,
        workflowStatus,
        evaluation,
        constraints,
        additionalNotes,
        user.id,
        workflowStatus,
        realId
      );
    } else {
      db.prepare(`
        INSERT INTO realizations (
          id, indicator_id, period_id, year, month, numerator, denominator, realization_value,
          capaian_percent, status_capaian, workflow_status, evaluation, constraints,
          additional_notes, submitted_by, submitted_at, is_demo_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CASE WHEN ? = 'DIAJUKAN' THEN datetime('now') ELSE NULL END, 0)
      `).run(
        realId,
        indicatorId,
        periodId,
        year,
        month,
        numerator,
        denominator,
        computedValue,
        capaian,
        statusCapaian,
        workflowStatus,
        evaluation,
        constraints,
        additionalNotes,
        user.id,
        workflowStatus
      );
    }

    db.prepare(`DELETE FROM realization_evidences WHERE realization_id = ?`).run(realId);
    for (const docId of evidenceDocIds) {
      db.prepare(`INSERT OR IGNORE INTO realization_evidences (id, realization_id, required_document_id) VALUES (?, ?, ?)`).run(
        uuid(),
        realId,
        docId
      );
    }

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: action === 'SUBMIT' ? 'SUBMIT_REALIZATION' : 'SAVE_REALIZATION_DRAFT',
      objectType: 'realizations',
      objectId: realId,
      oldValue: existing ? { value: existing.realization_value, status: existing.workflow_status } : null,
      newValue: { value: computedValue, capaian, statusCapaian, workflowStatus },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, id: realId, capaian, statusCapaian, workflowStatus });
  });

  // ========================
  // MODUL 6: VERIFIKASI
  // ========================
  router.get('/verifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (user.role !== 'VERIFIKATOR' && user.role !== 'PIMPINAN' && user.role !== 'ADMIN_SISTEM') {
      // PIC sees only own subdit verification statuses
    }

    const year = Number(req.query.year ?? 2027);
    const month = Number(req.query.month ?? 3);
    const slaDaysCfg = Number(
      (db.prepare(`SELECT value FROM system_configurations WHERE key = 'verify_sla_days'`).get() as { value: string } | undefined)?.value ?? 2
    );
    const nowIso = new Date().toISOString();

    let realWhere = `WHERE r.year = ? AND r.month = ? AND r.workflow_status IN ('DIAJUKAN', 'DISETUJUI', 'DIKEMBALIKAN')`;
    const realParams: Array<string | number> = [year, month];
    if (user.role === 'PIC_SUBDIT' && user.subditId) {
      realWhere += ` AND i.subdit_id = ?`;
      realParams.push(user.subditId);
    }

    const realizations = (
      db
        .prepare(`
          SELECT r.*, i.code, i.name as indicator_name, i.unit, i.subdit_id,
                 sub.name as subdit_name, sub.short_name as subdit_short_name,
                 mt.target_value, u.name as pic_name
          FROM realizations r
          JOIN indicators i ON i.id = r.indicator_id
          JOIN subdit sub ON sub.id = i.subdit_id
          LEFT JOIN monthly_targets mt ON mt.indicator_id = i.id AND mt.year = r.year AND mt.month = r.month
          LEFT JOIN users u ON u.id = r.submitted_by
          ${realWhere}
          ORDER BY CASE r.workflow_status WHEN 'DIAJUKAN' THEN 1 WHEN 'DIKEMBALIKAN' THEN 2 ELSE 3 END, r.submitted_at ASC
        `)
        .all(...realParams) as Array<Record<string, unknown>>
    ).map((r) => {
      const ageDays = r.submitted_at ? addWorkingDaysCount(String(r.submitted_at), nowIso) : 0;
      return {
        ...r,
        queueAgeDays: ageDays,
        isSlaBreached: r.workflow_status === 'DIAJUKAN' && ageDays > slaDaysCfg,
      };
    });

    let docWhere = `WHERE rd.year = ? AND rd.month = ? AND rd.status IN ('MENUNGGU_VERIFIKASI', 'SESUAI', 'KURANG_DITOLAK')`;
    const docParams: Array<string | number> = [year, month];
    if (user.role === 'PIC_SUBDIT' && user.subditId) {
      docWhere += ` AND rd.subdit_id = ?`;
      docParams.push(user.subditId);
    }

    const documents = (
      db
        .prepare(`
          SELECT rd.*, sub.name as subdit_name, sub.short_name as subdit_short_name,
                 sd.id as current_file_id, sd.original_filename, sd.uploaded_at, sd.uploaded_by,
                 u.name as pic_name
          FROM required_documents rd
          JOIN subdit sub ON sub.id = rd.subdit_id
          LEFT JOIN submitted_documents sd ON sd.required_document_id = rd.id AND sd.is_current = 1
          LEFT JOIN users u ON u.id = sd.uploaded_by
          ${docWhere}
          ORDER BY CASE rd.status WHEN 'MENUNGGU_VERIFIKASI' THEN 1 WHEN 'KURANG_DITOLAK' THEN 2 ELSE 3 END, sd.uploaded_at ASC
        `)
        .all(...docParams) as Array<Record<string, unknown>>
    ).map((d) => {
      const ageDays = d.uploaded_at ? addWorkingDaysCount(String(d.uploaded_at), nowIso) : 0;
      return {
        ...d,
        queueAgeDays: ageDays,
        isSlaBreached: d.status === 'MENUNGGU_VERIFIKASI' && ageDays > slaDaysCfg,
      };
    });

    res.json({ year, month, slaDays: slaDaysCfg, realizations, documents });
  });

  router.post('/verifications/realization/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const id = String(req.params.id);
    const decision = String(req.body?.decision ?? ''); // DISETUJUI | DIKEMBALIKAN
    const notes = String(req.body?.notes ?? '').trim();

    const real = db.prepare(`SELECT * FROM realizations WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!real) {
      res.status(404).json({ error: 'Pengajuan realisasi tidak ditemukan.' });
      return;
    }

    const guard = canVerifySubmission(user, real.submitted_by ? String(real.submitted_by) : null);
    if (!guard.allowed) {
      res.status(403).json({ error: guard.reason });
      return;
    }

    if (decision !== 'DISETUJUI' && decision !== 'DIKEMBALIKAN') {
      res.status(400).json({ error: 'Keputusan verifikasi tidak valid.' });
      return;
    }

    if (decision === 'DIKEMBALIKAN' && !notes) {
      res.status(400).json({ error: 'Catatan wajib diisi ketika mengembalikan pengajuan realisasi.' });
      return;
    }

    db.prepare(`
      UPDATE realizations
      SET workflow_status = ?, verification_notes = ?, verified_by = ?, verified_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(decision, notes, user.id, id);

    db.prepare(`
      INSERT INTO verification_history (id, entity_type, entity_id, action, actor_id, actor_role, notes)
      VALUES (?, 'REALIZATION', ?, ?, ?, ?, ?)
    `).run(uuid(), id, decision, user.id, user.role, notes);

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: decision === 'DISETUJUI' ? 'APPROVE_REALIZATION' : 'RETURN_REALIZATION',
      objectType: 'realizations',
      objectId: id,
      oldValue: { workflowStatus: real.workflow_status },
      newValue: { workflowStatus: decision, notes },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, workflowStatus: decision });
  });

  router.post('/verifications/document/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const id = String(req.params.id);
    const decision = String(req.body?.decision ?? ''); // SESUAI | KURANG_DITOLAK
    const notes = String(req.body?.notes ?? '').trim();
    const signatureVerified = Boolean(req.body?.signatureVerified);

    const doc = db
      .prepare(`
        SELECT rd.*, sd.uploaded_by
        FROM required_documents rd
        LEFT JOIN submitted_documents sd ON sd.required_document_id = rd.id AND sd.is_current = 1
        WHERE rd.id = ?
      `)
      .get(id) as Record<string, unknown> | undefined;

    if (!doc) {
      res.status(404).json({ error: 'Dokumen tidak ditemukan.' });
      return;
    }

    const guard = canVerifySubmission(user, doc.uploaded_by ? String(doc.uploaded_by) : null);
    if (!guard.allowed) {
      res.status(403).json({ error: guard.reason });
      return;
    }

    if (decision !== 'SESUAI' && decision !== 'KURANG_DITOLAK') {
      res.status(400).json({ error: 'Status verifikasi dokumen tidak valid.' });
      return;
    }

    if (decision === 'SESUAI' && Number(doc.requires_signature) === 1 && !signatureVerified) {
      res.status(400).json({
        error: 'Dokumen ini memerlukan tanda tangan pejabat berwenang. Centang verifikasi tanda tangan terlebih dahulu.',
      });
      return;
    }

    if (decision === 'KURANG_DITOLAK' && !notes) {
      res.status(400).json({ error: 'Catatan kekurangan wajib diisi saat menolak dokumen.' });
      return;
    }

    db.prepare(`
      UPDATE required_documents
      SET status = ?, signature_verified = ?, rejection_notes = ?, verified_by = ?, verified_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(decision, signatureVerified ? 1 : 0, notes, user.id, id);

    db.prepare(`
      INSERT INTO verification_history (id, entity_type, entity_id, action, actor_id, actor_role, notes)
      VALUES (?, 'DOCUMENT', ?, ?, ?, ?, ?)
    `).run(uuid(), id, decision, user.id, user.role, notes);

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: decision === 'SESUAI' ? 'VERIFY_DOCUMENT_OK' : 'REJECT_DOCUMENT',
      objectType: 'required_documents',
      objectId: id,
      oldValue: { status: doc.status },
      newValue: { status: decision, signatureVerified, notes },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, status: decision });
  });

  // ========================
  // MODUL 8: TINDAK LANJUT
  // ========================
  router.get('/follow-ups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const year = Number(req.query.year ?? 2027);
    const month = req.query.month ? Number(req.query.month) : null;

    let where = `WHERE f.year = ?`;
    const params: Array<string | number> = [year];
    if (month) {
      where += ` AND f.month = ?`;
      params.push(month);
    }
    if (user.role === 'PIC_SUBDIT' && user.subditId) {
      where += ` AND i.subdit_id = ?`;
      params.push(user.subditId);
    }

    const items = (
      db
        .prepare(`
          SELECT f.*, i.code as indicator_code, i.name as indicator_name, i.subdit_id,
                 sub.name as subdit_name, sub.short_name as subdit_short_name
          FROM follow_ups f
          JOIN indicators i ON i.id = f.indicator_id
          JOIN subdit sub ON sub.id = i.subdit_id
          ${where}
          ORDER BY f.year DESC, f.month DESC, f.created_at DESC
        `)
        .all(...params) as Array<Record<string, unknown>>
    ).map((f) => {
      // Auto lookup next month capaian for before/after comparison
      const nextMonth = Number(f.month) < 12 ? Number(f.month) + 1 : null;
      let computedAfter = f.after_capaian !== null ? Number(f.after_capaian) : null;
      if (computedAfter === null && nextMonth) {
        const nextReal = db
          .prepare(`SELECT capaian_percent FROM realizations WHERE indicator_id = ? AND year = ? AND month = ?`)
          .get(String(f.indicator_id), Number(f.year), nextMonth) as { capaian_percent: number | null } | undefined;
        if (nextReal?.capaian_percent !== null && nextReal?.capaian_percent !== undefined) {
          computedAfter = Number(nextReal.capaian_percent);
        }
      }
      const reviews = db
        .prepare(`
          SELECT r.*, u.name as reviewer_name
          FROM follow_up_reviews r
          JOIN users u ON u.id = r.reviewer_id
          WHERE r.follow_up_id = ?
          ORDER BY r.created_at DESC
        `)
        .all(String(f.id));
      return {
        ...f,
        after_capaian: computedAfter,
        reviews,
      };
    });

    res.json({ items });
  });

  router.post('/follow-ups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!canModifyData(user.role)) {
      res.status(403).json({ error: 'Peran Pimpinan hanya memiliki akses baca.' });
      return;
    }

    const indicatorId = String(req.body?.indicatorId ?? '');
    const year = Number(req.body?.year ?? 2027);
    const month = Number(req.body?.month ?? 3);
    const causeCategory = String(req.body?.causeCategory ?? '').trim();
    const causeDescription = String(req.body?.causeDescription ?? '').trim();
    const specificAction = String(req.body?.specificAction ?? '').trim();
    const picName = String(req.body?.picName ?? '').trim();
    const dueDate = String(req.body?.dueDate ?? '').trim();
    const expectedImpact = String(req.body?.expectedImpact ?? '').trim();
    const excessExplanation = String(req.body?.excessExplanation ?? '').trim();

    const ind = db.prepare(`SELECT * FROM indicators WHERE id = ?`).get(indicatorId) as Record<string, unknown> | undefined;
    if (!ind) {
      res.status(404).json({ error: 'Indikator tidak ditemukan.' });
      return;
    }
    if (!canAccessSubditData(user, String(ind.subdit_id))) {
      res.status(403).json({ error: 'Anda tidak diperbolehkan membuat tindak lanjut untuk subdit lain.' });
      return;
    }

    if (!causeCategory || !causeDescription || !picName || !dueDate || !expectedImpact) {
      res.status(400).json({ error: 'Seluruh field wajib tindak lanjut harus diisi lengkap.' });
      return;
    }

    const actionCheck = validateFollowUpAction(specificAction);
    if (!actionCheck.valid) {
      res.status(400).json({ error: actionCheck.reason });
      return;
    }

    const real = db
      .prepare(`SELECT id, capaian_percent, status_capaian FROM realizations WHERE indicator_id = ? AND year = ? AND month = ?`)
      .get(indicatorId, year, month) as { id: string; capaian_percent: number | null; status_capaian: string } | undefined;

    if (real?.status_capaian === 'MELEBIHI' && !excessExplanation) {
      res.status(400).json({
        error: 'Untuk capaian di atas 110%, wajib mengisi penjelasan penyebab (target terlalu rendah, percepatan kegiatan, atau kesalahan input).',
      });
      return;
    }

    const fuId = uuid();
    db.prepare(`
      INSERT INTO follow_ups (
        id, indicator_id, realization_id, year, month, cause_category, cause_description,
        specific_action, pic_name, due_date, expected_impact, excess_explanation,
        status, before_capaian, created_by, is_demo_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BELUM_DIMULAI', ?, ?, 0)
    `).run(
      fuId,
      indicatorId,
      real?.id ?? null,
      year,
      month,
      causeCategory,
      causeDescription,
      specificAction,
      picName,
      dueDate,
      expectedImpact,
      excessExplanation,
      real?.capaian_percent ?? null,
      user.id
    );

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'CREATE_FOLLOW_UP',
      objectType: 'follow_ups',
      objectId: fuId,
      newValue: { indicatorId, year, month, causeCategory, specificAction, dueDate },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, id: fuId });
  });

  router.patch('/follow-ups/:id/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    if (!canModifyData(user.role)) {
      res.status(403).json({ error: 'Peran Pimpinan hanya memiliki akses baca.' });
      return;
    }

    const id = String(req.params.id);
    const status = String(req.body?.status ?? '');
    if (!['BELUM_DIMULAI', 'BERJALAN', 'SELESAI', 'GAGAL'].includes(status)) {
      res.status(400).json({ error: 'Status tindak lanjut tidak valid.' });
      return;
    }

    const fu = db
      .prepare(`
        SELECT f.*, i.subdit_id FROM follow_ups f JOIN indicators i ON i.id = f.indicator_id WHERE f.id = ?
      `)
      .get(id) as Record<string, unknown> | undefined;
    if (!fu) {
      res.status(404).json({ error: 'Tindak lanjut tidak ditemukan.' });
      return;
    }
    if (!canAccessSubditData(user, String(fu.subdit_id))) {
      res.status(403).json({ error: 'Akses ditolak.' });
      return;
    }

    db.prepare(`UPDATE follow_ups SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'UPDATE_FOLLOW_UP_STATUS',
      objectType: 'follow_ups',
      objectId: id,
      oldValue: { status: fu.status },
      newValue: { status },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, status });
  });

  router.post('/follow-ups/:id/review', requireAuth, requireRoles('VERIFIKATOR'), (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const id = String(req.params.id);
    const isEffective = Boolean(req.body?.isEffective);
    const reviewNotes = String(req.body?.reviewNotes ?? '').trim();

    if (!reviewNotes) {
      res.status(400).json({ error: 'Catatan evaluasi efektivitas tindak lanjut wajib diisi.' });
      return;
    }

    const revId = uuid();
    db.prepare(`
      INSERT INTO follow_up_reviews (id, follow_up_id, reviewer_id, is_effective, review_notes)
      VALUES (?, ?, ?, ?, ?)
    `).run(revId, id, user.id, isEffective ? 1 : 0, reviewNotes);

    writeAuditLog({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      activityType: 'REVIEW_FOLLOW_UP',
      objectType: 'follow_up_reviews',
      objectId: revId,
      newValue: { followUpId: id, isEffective, reviewNotes },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, id: revId });
  });

  // ========================
  // MODUL 9: NOTIFIKASI & PENGINGAT
  // ========================
  router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const items = db
      .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`)
      .all(user.id);
    const logs =
      user.role === 'ADMIN_SISTEM' || user.role === 'VERIFIKATOR'
        ? db
            .prepare(`
              SELECT nl.*, u.name as recipient_name, u.email as recipient_email
              FROM notification_logs nl
              JOIN users u ON u.id = nl.recipient_user_id
              ORDER BY nl.sent_at DESC LIMIT 50
            `)
            .all()
        : [];

    const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    const whatsappStatus =
      (db.prepare(`SELECT value FROM system_configurations WHERE key = 'whatsapp_release2_status'`).get() as { value: string } | undefined)?.value ??
      'DISIAPKAN_UNTUK_RILIS_2';

    res.json({
      items,
      logs,
      channelStatus: {
        inAppActive: true,
        emailConfigured,
        emailStatusLabel: emailConfigured
          ? `Terkonfigurasi (${process.env.SMTP_HOST})`
          : 'Layanan SMTP email belum dikonfigurasi pada environment variables (SMTP_HOST/SMTP_USER). Notifikasi berjalan melalui kanal In-App.',
        whatsappStatus,
      },
    });
  });

  router.patch('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const id = String(req.params.id);
    db.prepare(`UPDATE notifications SET is_read = 1, updated_at = datetime('now') WHERE id = ? AND user_id = ?`).run(id, user.id);
    res.json({ ok: true });
  });

  router.post(
    '/notifications/run-scheduler',
    requireAuth,
    requireRoles('VERIFIKATOR', 'ADMIN_SISTEM'),
    (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const year = Number(req.body?.year ?? 2027);
      const month = Number(req.body?.month ?? 3);
      const stage = String(req.body?.stage ?? 'H5'); // H1 | H3 | H5 | H6 | H8

      ensurePeriodAndDocuments(year, month);
      const todayPrefix = new Date().toISOString().slice(0, 10);

      // Find all PICs who have incomplete documents or unsubmitted realizations for this period
      const pics = db
        .prepare(`
          SELECT u.id, u.name, u.email, u.subdit_id, s.name as subdit_name
          FROM users u
          JOIN subdit s ON s.id = u.subdit_id
          WHERE u.role_code = 'PIC_SUBDIT' AND u.is_active = 1
        `)
        .all() as Array<Record<string, unknown>>;

      let sentCount = 0;
      const emailConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);

      for (const pic of pics) {
        const incompleteDocs = db
          .prepare(`
            SELECT document_name, due_date FROM required_documents
            WHERE subdit_id = ? AND year = ? AND month = ? AND status IN ('BELUM_ADA', 'KURANG_DITOLAK', 'TERLAMBAT')
          `)
          .all(String(pic.subdit_id), year, month) as Array<{ document_name: string; due_date: string }>;

        if (incompleteDocs.length === 0) continue;

        // Rule: 1 PIC receives 1 daily summary notification per day
        const existingToday = db
          .prepare(`
            SELECT id FROM notifications
            WHERE user_id = ? AND substr(created_at, 1, 10) = ? AND reminder_stage = ?
          `)
          .get(String(pic.id), todayPrefix, stage) as { id: string } | undefined;

        if (existingToday) continue;

        const nid = uuid();
        const docList = incompleteDocs.map((d) => d.document_name).join(', ');
        const dueDate = incompleteDocs[0].due_date;
        const periodLabel = `${MONTHS_ID[month - 1]} ${year}`;
        const message = `${pic.subdit_name}: ${incompleteDocs.length} dokumen/IKK belum lengkap untuk periode ${periodLabel} (${docList}). Tenggat: ${dueDate}.`;

        db.prepare(`
          INSERT INTO notifications (
            id, user_id, subdit_id, title, message, reminder_stage, target_route, period_label, due_date, is_read, channel
          ) VALUES (?, ?, ?, ?, ?, ?, '/data-dukung', ?, ?, 0, 'IN_APP')
        `).run(nid, String(pic.id), String(pic.subdit_id), `Pengingat ${stage} — ${periodLabel}`, message, stage, periodLabel, dueDate);

        db.prepare(`
          INSERT INTO notification_logs (id, notification_id, recipient_user_id, channel, delivery_status, detail)
          VALUES (?, ?, ?, 'IN_APP', 'TERKIRIM', ?)
        `).run(uuid(), nid, String(pic.id), `Ringkasan harian ${stage} dikirim ke in-app.`);

        if (!emailConfigured) {
          db.prepare(`
            INSERT INTO notification_logs (id, notification_id, recipient_user_id, channel, delivery_status, detail)
            VALUES (?, ?, ?, 'EMAIL', 'GAGAL', 'SMTP belum dikonfigurasi pada server.')
          `).run(uuid(), nid, String(pic.id));
        }

        sentCount++;
      }

      // Escalation H6 -> Verifikator, H8 -> Direktur (Pimpinan)
      if (stage === 'H6' || stage === 'H8') {
        const targetRole = stage === 'H6' ? 'VERIFIKATOR' : 'PIMPINAN';
        const recipients = db
          .prepare(`SELECT id FROM users WHERE role_code = ? AND is_active = 1`)
          .all(targetRole) as Array<{ id: string }>;
        for (const rec of recipients) {
          const nid = uuid();
          db.prepare(`
            INSERT INTO notifications (
              id, user_id, title, message, reminder_stage, target_route, period_label, due_date, is_read, channel
            ) VALUES (?, ?, ?, ?, ?, '/berisiko', ?, ?, 0, 'IN_APP')
          `).run(
            nid,
            rec.id,
            `Eskalasi ${stage} Kepatuhan Periode ${MONTHS_ID[month - 1]} ${year}`,
            `Terdapat unit kerja dengan kelengkapan data dukung/realisasi yang melewati batas waktu ${stage}.`,
            stage,
            `${MONTHS_ID[month - 1]} ${year}`,
            todayPrefix
          );
          sentCount++;
        }
      }

      writeAuditLog({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        activityType: 'RUN_REMINDER_SCHEDULER',
        objectType: 'notifications',
        objectId: `${year}-${month}-${stage}`,
        newValue: { sentCount, stage },
        ipAddress: getClientIp(req),
      });

      res.json({ ok: true, sentCount, emailConfigured });
    }
  );

  // ========================
  // MODUL 10: LAPORAN (APPROVED ONLY FOR FINAL)
  // ========================
  router.get('/reports/data', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const reportType = String(req.query.reportType ?? 'BULANAN');
    const year = Number(req.query.year ?? 2027);
    const month = Number(req.query.month ?? 3);
    const subditFilter = typeof req.query.subditId === 'string' ? req.query.subditId : 'ALL';

    // Final performance reports ONLY use DISETUJUI realizations
    const approvedRows = getCapaianRows({
      user,
      year,
      month,
      subditFilter,
      approvedOnly: true,
    });

    const docs = db
      .prepare(`
        SELECT rd.*, sub.name as subdit_name, sd.version, sd.uploaded_at
        FROM required_documents rd
        JOIN subdit sub ON sub.id = rd.subdit_id
        LEFT JOIN submitted_documents sd ON sd.required_document_id = rd.id AND sd.is_current = 1
        WHERE rd.year = ? AND rd.month = ?
        ${user.role === 'PIC_SUBDIT' && user.subditId ? 'AND rd.subdit_id = ?' : subditFilter !== 'ALL' ? 'AND rd.subdit_id = ?' : ''}
        ORDER BY sub.sort_order ASC
      `)
      .all(
        ...(user.role === 'PIC_SUBDIT' && user.subditId
          ? [year, month, user.subditId]
          : subditFilter !== 'ALL'
          ? [year, month, subditFilter]
          : [year, month])
      );

    const followUps = db
      .prepare(`
        SELECT f.*, i.code as indicator_code, i.name as indicator_name, sub.name as subdit_name
        FROM follow_ups f
        JOIN indicators i ON i.id = f.indicator_id
        JOIN subdit sub ON sub.id = i.subdit_id
        WHERE f.year = ? AND f.month = ?
        ${user.role === 'PIC_SUBDIT' && user.subditId ? 'AND i.subdit_id = ?' : subditFilter !== 'ALL' ? 'AND i.subdit_id = ?' : ''}
      `)
      .all(
        ...(user.role === 'PIC_SUBDIT' && user.subditId
          ? [year, month, user.subditId]
          : subditFilter !== 'ALL'
          ? [year, month, subditFilter]
          : [year, month])
      );

    const verifications = db
      .prepare(`
        SELECT vh.*, u.name as actor_name
        FROM verification_history vh
        JOIN users u ON u.id = vh.actor_id
        ORDER BY vh.created_at DESC LIMIT 100
      `)
      .all();

    res.json({
      reportType,
      year,
      month,
      monthLabel: MONTHS_ID[month - 1],
      generatedAt: new Date().toISOString(),
      onlyApprovedPolicy: true,
      approvedRows,
      documents: docs,
      followUps,
      verifications,
    });
  });

  // ========================
  // MODUL 11 & 12: PENGATURAN & AUDIT LOG
  // ========================
  router.get('/admin/users', requireAuth, requireRoles('ADMIN_SISTEM'), (_req: AuthenticatedRequest, res: Response) => {
    const users = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.nip, u.jabatan, u.role_code, u.subdit_id,
               u.is_active, u.is_demo, u.created_at, s.name as subdit_name
        FROM users u
        LEFT JOIN subdit s ON s.id = u.subdit_id
        ORDER BY u.created_at DESC
      `)
      .all();
    res.json({ users });
  });

  router.post('/admin/users', requireAuth, requireRoles('ADMIN_SISTEM'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const nip = String(req.body?.nip ?? '').trim();
    const jabatan = String(req.body?.jabatan ?? '').trim();
    const roleCode = String(req.body?.roleCode ?? 'PIC_SUBDIT') as RoleCode;
    const subditId = req.body?.subditId ? String(req.body.subditId) : null;
    const password = String(req.body?.password ?? '');

    if (!name || !email || !password || password.length < 8) {
      res.status(400).json({ error: 'Nama, email, dan kata sandi (min. 8 karakter) wajib diisi.' });
      return;
    }

    if (roleCode === 'PIC_SUBDIT' && !subditId) {
      res.status(400).json({ error: 'PIC Subdit / Unit wajib ditetapkan ke salah satu unit kerja.' });
      return;
    }

    const exists = db.prepare(`SELECT id FROM users WHERE LOWER(email) = ?`).get(email);
    if (exists) {
      res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
      return;
    }

    const newId = uuid();
    db.prepare(`
      INSERT INTO users (id, name, email, nip, jabatan, password_hash, role_code, subdit_id, is_active, is_demo)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
    `).run(newId, name, email, nip, jabatan, hashPassword(password), roleCode, roleCode === 'PIC_SUBDIT' ? subditId : null);

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'CREATE_USER',
      objectType: 'users',
      objectId: newId,
      newValue: { name, email, roleCode, subditId },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, id: newId });
  });

  router.patch('/admin/users/:id', requireAuth, requireRoles('ADMIN_SISTEM'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }

    const name = String(req.body?.name ?? existing.name).trim();
    const roleCode = String(req.body?.roleCode ?? existing.role_code) as RoleCode;
    const subditId = req.body?.subditId !== undefined ? (req.body.subditId ? String(req.body.subditId) : null) : (existing.subdit_id as string | null);
    const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : Number(existing.is_active);
    const jabatan = String(req.body?.jabatan ?? existing.jabatan);

    db.prepare(`
      UPDATE users SET name = ?, jabatan = ?, role_code = ?, subdit_id = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(name, jabatan, roleCode, roleCode === 'PIC_SUBDIT' ? subditId : null, isActive, id);

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'UPDATE_USER',
      objectType: 'users',
      objectId: id,
      oldValue: { roleCode: existing.role_code, subditId: existing.subdit_id, isActive: existing.is_active },
      newValue: { roleCode, subditId, isActive },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  // Master Subdit
  router.get('/admin/subdits', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (_req: AuthenticatedRequest, res: Response) => {
    const items = db.prepare(`SELECT * FROM subdit ORDER BY sort_order ASC`).all();
    res.json({ items });
  });

  router.post('/admin/subdits', requireAuth, requireRoles('ADMIN_SISTEM'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const shortName = String(req.body?.shortName ?? '').trim();
    const isTu = Boolean(req.body?.isTu);
    if (!code || !name || !shortName) {
      res.status(400).json({ error: 'Kode, nama lengkap, dan nama singkat subdit wajib diisi.' });
      return;
    }
    const id = uuid();
    const maxOrder = (db.prepare(`SELECT COALESCE(MAX(sort_order), 0) as m FROM subdit`).get() as { m: number }).m;
    db.prepare(`
      INSERT INTO subdit (id, code, name, short_name, is_tu, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(id, code, name, shortName, isTu ? 1 : 0, maxOrder + 1);

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'CREATE_SUBDIT',
      objectType: 'subdit',
      objectId: id,
      newValue: { code, name, shortName },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, id });
  });

  router.patch('/admin/subdits/:id', requireAuth, requireRoles('ADMIN_SISTEM'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const existing = db.prepare(`SELECT * FROM subdit WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Subdit tidak ditemukan.' });
      return;
    }
    const name = String(req.body?.name ?? existing.name).trim();
    const shortName = String(req.body?.shortName ?? existing.short_name).trim();
    const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : Number(existing.is_active);
    db.prepare(`UPDATE subdit SET name = ?, short_name = ?, is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(
      name,
      shortName,
      isActive,
      id
    );
    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'UPDATE_SUBDIT',
      objectType: 'subdit',
      objectId: id,
      oldValue: existing,
      newValue: { name, shortName, isActive },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  // Master Sasaran & IKK
  router.get('/admin/indicators', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (req: AuthenticatedRequest, res: Response) => {
    const year = Number(req.query.year ?? 2027);
    const sasarans = db
      .prepare(`
        SELECT s.* FROM sasaran s
        JOIN performance_years py ON py.id = s.performance_year_id
        WHERE py.year = ?
        ORDER BY s.code ASC
      `)
      .all(year);
    const indicators = db
      .prepare(`
        SELECT i.*, s.code as sasaran_code, s.name as sasaran_name, sub.name as subdit_name
        FROM indicators i
        JOIN sasaran s ON s.id = i.sasaran_id
        JOIN performance_years py ON py.id = s.performance_year_id
        JOIN subdit sub ON sub.id = i.subdit_id
        WHERE py.year = ?
        ORDER BY sub.sort_order ASC, i.code ASC
      `)
      .all(year);
    res.json({ sasarans, indicators });
  });

  router.post('/admin/indicators', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const {
      sasaranId,
      subditId,
      code,
      name,
      unit,
      calculationType,
      direction,
      formulaDescription,
      annualMethod,
      frequencyCode,
      dataSource,
      annualTarget,
    } = req.body ?? {};

    if (!sasaranId || !subditId || !code || !name || !unit) {
      res.status(400).json({ error: 'Sasaran, Unit Kerja, Kode IKK, Nama IKK, dan Satuan wajib diisi.' });
      return;
    }

    const id = uuid();
    db.prepare(`
      INSERT INTO indicators (
        id, sasaran_id, subdit_id, code, name, unit, calculation_type, direction,
        formula_description, annual_method, frequency_code, data_source, annual_target, is_active, is_demo_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
    `).run(
      id,
      String(sasaranId),
      String(subditId),
      String(code).trim(),
      String(name).trim(),
      String(unit).trim(),
      String(calculationType ?? 'PERSENTASE'),
      String(direction ?? 'MAKIN_TINGGI_MAKIN_BAIK'),
      String(formulaDescription ?? '(Realisasi / Target) × 100%'),
      String(annualMethod ?? 'RATA_RATA_BULANAN'),
      String(frequencyCode ?? 'BULANAN'),
      String(dataSource ?? ''),
      Number(annualTarget ?? 0)
    );

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'CREATE_INDICATOR',
      objectType: 'indicators',
      objectId: id,
      newValue: { code, name, subditId, annualTarget },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true, id });
  });

  router.patch('/admin/indicators/:id', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const existing = db.prepare(`SELECT * FROM indicators WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'IKK tidak ditemukan.' });
      return;
    }
    const annualMethod = String(req.body?.annualMethod ?? existing.annual_method);
    const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : Number(existing.is_active);
    const name = String(req.body?.name ?? existing.name);
    const annualTarget = req.body?.annualTarget !== undefined ? Number(req.body.annualTarget) : Number(existing.annual_target);

    db.prepare(`
      UPDATE indicators SET name = ?, annual_method = ?, annual_target = ?, is_active = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(name, annualMethod, annualTarget, isActive, id);

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'UPDATE_INDICATOR',
      objectType: 'indicators',
      objectId: id,
      oldValue: { name: existing.name, annualMethod: existing.annual_method, annualTarget: existing.annual_target },
      newValue: { name, annualMethod, annualTarget, isActive },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  // Document Templates
  router.get('/admin/templates', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (_req: AuthenticatedRequest, res: Response) => {
    const items = db
      .prepare(`
        SELECT t.*, s.name as subdit_name, i.code as indicator_code
        FROM supporting_document_templates t
        JOIN subdit s ON s.id = t.subdit_id
        LEFT JOIN indicators i ON i.id = t.indicator_id
        ORDER BY s.sort_order ASC, t.name ASC
      `)
      .all();
    res.json({ items });
  });

  router.post('/admin/templates', requireAuth, requireRoles('ADMIN_SISTEM'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const { subditId, indicatorId, name, allowedFormats, requiresSignature, deadlineDay } = req.body ?? {};
    if (!subditId || !name) {
      res.status(400).json({ error: 'Unit pemilik dan nama dokumen wajib diisi.' });
      return;
    }
    const id = uuid();
    db.prepare(`
      INSERT INTO supporting_document_templates (
        id, subdit_id, indicator_id, name, allowed_formats, requires_signature, deadline_day, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      id,
      String(subditId),
      indicatorId ? String(indicatorId) : null,
      String(name).trim(),
      String(allowedFormats ?? 'PDF,XLSX'),
      requiresSignature ? 1 : 0,
      Number(deadlineDay ?? 5)
    );
    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'CREATE_DOC_TEMPLATE',
      objectType: 'supporting_document_templates',
      objectId: id,
      newValue: { subditId, name, allowedFormats, requiresSignature, deadlineDay },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true, id });
  });

  router.patch('/admin/templates/:id', requireAuth, requireRoles('ADMIN_SISTEM'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const id = String(req.params.id);
    const existing = db.prepare(`SELECT * FROM supporting_document_templates WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Template tidak ditemukan.' });
      return;
    }
    const isActive = req.body?.isActive !== undefined ? (req.body.isActive ? 1 : 0) : Number(existing.is_active);
    const requiresSignature =
      req.body?.requiresSignature !== undefined ? (req.body.requiresSignature ? 1 : 0) : Number(existing.requires_signature);
    const deadlineDay = req.body?.deadlineDay !== undefined ? Number(req.body.deadlineDay) : Number(existing.deadline_day);

    db.prepare(`
      UPDATE supporting_document_templates
      SET is_active = ?, requires_signature = ?, deadline_day = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(isActive, requiresSignature, deadlineDay, id);

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'UPDATE_DOC_TEMPLATE',
      objectType: 'supporting_document_templates',
      objectId: id,
      newValue: { isActive, requiresSignature, deadlineDay },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  // System Configuration
  router.get('/admin/configs', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (_req: AuthenticatedRequest, res: Response) => {
    const configs = db.prepare(`SELECT * FROM system_configurations ORDER BY key ASC`).all();
    res.json({ configs });
  });

  router.put('/admin/configs', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    const updates = req.body?.updates as Record<string, string>;
    if (!updates || typeof updates !== 'object') {
      res.status(400).json({ error: 'Format pembaruan konfigurasi tidak valid.' });
      return;
    }

    for (const [key, value] of Object.entries(updates)) {
      if (!canManageAdminSettings(actor.role) && key !== 'min_on_track' && key !== 'max_on_track' && key !== 'verify_sla_days') {
        continue;
      }
      db.prepare(`
        UPDATE system_configurations SET value = ?, updated_by = ?, updated_at = datetime('now') WHERE key = ?
      `).run(String(value), actor.id, key);
    }

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: 'UPDATE_SYSTEM_CONFIG',
      objectType: 'system_configurations',
      objectId: 'global',
      newValue: updates,
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  // Periods Management
  router.get('/admin/periods', requireAuth, requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'), (req: AuthenticatedRequest, res: Response) => {
    const year = Number(req.query.year ?? 2027);
    for (let m = 1; m <= 12; m++) {
      ensurePeriodAndDocuments(year, m);
    }
    const periods = db
      .prepare(`
        SELECT p.*, u.name as reopened_by_name
        FROM periods p
        LEFT JOIN users u ON u.id = p.reopened_by
        WHERE p.year = ?
        ORDER BY p.month ASC
      `)
      .all(year);
    res.json({ year, periods });
  });

  router.post('/admin/periods/:id/transition', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const actor = req.authUser!;
    if (!canReopenPeriod(actor.role)) {
      res.status(403).json({ error: 'Hanya Verifikator yang berwenang membuka/menutup periode kinerja.' });
      return;
    }

    const id = String(req.params.id);
    const action = String(req.body?.action ?? ''); // CLOSE | REOPEN
    const reason = String(req.body?.reason ?? '').trim();

    const period = db.prepare(`SELECT * FROM periods WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
    if (!period) {
      res.status(404).json({ error: 'Periode tidak ditemukan.' });
      return;
    }

    if (action === 'REOPEN') {
      if (!reason) {
        res.status(400).json({ error: 'Alasan pembukaan kembali periode tertutup wajib diisi.' });
        return;
      }
      db.prepare(`
        UPDATE periods SET status = 'TERBUKA', reopen_reason = ?, reopened_by = ?, reopened_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(reason, actor.id, id);
    } else if (action === 'CLOSE') {
      db.prepare(`
        UPDATE periods SET status = 'DITUTUP', closed_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ?
      `).run(id);
    } else {
      res.status(400).json({ error: 'Aksi periode tidak valid.' });
      return;
    }

    writeAuditLog({
      userId: actor.id,
      userName: actor.name,
      userRole: actor.role,
      activityType: action === 'REOPEN' ? 'REOPEN_PERIOD' : 'CLOSE_PERIOD',
      objectType: 'periods',
      objectId: id,
      oldValue: { status: period.status },
      newValue: { status: action === 'REOPEN' ? 'TERBUKA' : 'DITUTUP', reason },
      ipAddress: getClientIp(req),
    });

    res.json({ ok: true });
  });

  // Audit Logs (Append-Only, paginated)
  router.get(
    '/audit-logs',
    requireAuth,
    requireRoles('ADMIN_SISTEM', 'VERIFIKATOR'),
    (req: AuthenticatedRequest, res: Response) => {
      const page = Math.max(1, Number(req.query.page ?? 1));
      const limit = Math.min(100, Math.max(10, Number(req.query.limit ?? 25)));
      const offset = (page - 1) * limit;
      const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

      let where = '';
      const params: Array<string | number> = [];
      if (search) {
        where = `WHERE LOWER(user_name) LIKE ? OR LOWER(activity_type) LIKE ? OR LOWER(object_type) LIKE ?`;
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }

      const total = (
        db.prepare(`SELECT COUNT(*) as c FROM audit_logs ${where}`).get(...params) as { c: number }
      ).c;

      const logs = db
        .prepare(`SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...params, limit, offset);

      res.json({ logs, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
    }
  );

  return router;
}
