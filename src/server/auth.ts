import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { RoleCode, UserSession } from '../shared/types';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) {
    return false;
  }
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) {
    return false;
  }
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derived = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derived.length) {
      return false;
    }
    return crypto.timingSafeEqual(keyBuf, derived);
  } catch {
    return false;
  }
}

interface TokenPayload {
  uid: string;
  role: RoleCode;
  subditId: string | null;
  exp: number;
}

export function signSessionToken(user: UserSession, ttlMs = 1000 * 60 * 60 * 12): string {
  const payload: TokenPayload = {
    uid: user.id,
    role: user.role,
    subditId: user.subditId,
    exp: Date.now() + ttlMs,
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  if (!token || !token.includes('.')) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Pure RBAC policy predicates (tested by rbac.test.ts)
export function canAccessSubditData(user: Pick<UserSession, 'role' | 'subditId'>, targetSubditId: string): boolean {
  if (user.role === 'VERIFIKATOR' || user.role === 'PIMPINAN' || user.role === 'ADMIN_SISTEM') {
    return true;
  }
  return user.role === 'PIC_SUBDIT' && Boolean(user.subditId) && user.subditId === targetSubditId;
}

export function canVerifySubmission(
  user: Pick<UserSession, 'id' | 'role'>,
  submittedByUserId: string | null | undefined
): { allowed: boolean; reason?: string } {
  if (user.role !== 'VERIFIKATOR') {
    return {
      allowed: false,
      reason: 'Hanya peran Verifikator yang berwenang menyetujui atau mengembalikan pengajuan.',
    };
  }
  if (submittedByUserId && submittedByUserId === user.id) {
    return {
      allowed: false,
      reason: 'Pengguna yang mengajukan realisasi atau dokumen tidak diperbolehkan memverifikasi pengajuannya sendiri.',
    };
  }
  return { allowed: true };
}

export function canManageAdminSettings(role: RoleCode): boolean {
  return role === 'ADMIN_SISTEM';
}

export function canEditTargets(role: RoleCode): boolean {
  return role === 'PIC_SUBDIT' || role === 'VERIFIKATOR';
}

export function canApproveTargets(role: RoleCode): boolean {
  return role === 'VERIFIKATOR';
}

export function canReopenPeriod(role: RoleCode): boolean {
  return role === 'VERIFIKATOR';
}

export function canModifyData(role: RoleCode): boolean {
  return role !== 'PIMPINAN';
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserSession;
}

export function createAuthMiddleware(getUserById: (id: string) => UserSession | null) {
  return function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : typeof req.query.token === 'string'
        ? req.query.token
        : '';

    if (!token) {
      res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
      return;
    }

    const payload = verifySessionToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Token sesi tidak valid atau telah kedaluwarsa.' });
      return;
    }

    const user = getUserById(payload.uid);
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Akun pengguna tidak aktif atau tidak ditemukan.' });
      return;
    }

    req.authUser = user;
    next();
  };
}

export function requireRoles(...roles: RoleCode[]) {
  return function roleGuard(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
    if (!req.authUser) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Akses ditolak. Diperlukan peran: ${roles.join(', ')}.`,
      });
      return;
    }
    next();
  };
}
