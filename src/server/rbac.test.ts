import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessSubditData,
  canApproveTargets,
  canManageAdminSettings,
  canModifyData,
  canReopenPeriod,
  canVerifySubmission,
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './auth';

test('PIC_SUBDIT can only access their own subdit data', () => {
  const pic1 = { role: 'PIC_SUBDIT' as const, subditId: 'sub-1' };
  assert.equal(canAccessSubditData(pic1, 'sub-1'), true);
  assert.equal(canAccessSubditData(pic1, 'sub-2'), false);

  const verif = { role: 'VERIFIKATOR' as const, subditId: null };
  assert.equal(canAccessSubditData(verif, 'sub-2'), true);
});

test('canVerifySubmission blocks non-verifikator, admin, and self-approval', () => {
  // Admin does not automatically hold verifier rights
  assert.equal(canVerifySubmission({ id: 'u-admin', role: 'ADMIN_SISTEM' }, 'u-pic').allowed, false);
  assert.equal(canVerifySubmission({ id: 'u-pic', role: 'PIC_SUBDIT' }, 'u-pic2').allowed, false);
  assert.equal(canVerifySubmission({ id: 'u-pim', role: 'PIMPINAN' }, 'u-pic').allowed, false);

  // Verifier cannot approve own submission
  assert.equal(canVerifySubmission({ id: 'u-verif', role: 'VERIFIKATOR' }, 'u-verif').allowed, false);

  // Verifier can approve another user's submission
  assert.equal(canVerifySubmission({ id: 'u-verif', role: 'VERIFIKATOR' }, 'u-pic').allowed, true);
});

test('Role capabilities enforce PRD separation of duties', () => {
  assert.equal(canModifyData('PIMPINAN'), false);
  assert.equal(canModifyData('PIC_SUBDIT'), true);
  assert.equal(canManageAdminSettings('ADMIN_SISTEM'), true);
  assert.equal(canManageAdminSettings('VERIFIKATOR'), false);
  assert.equal(canApproveTargets('VERIFIKATOR'), true);
  assert.equal(canApproveTargets('ADMIN_SISTEM'), false);
  assert.equal(canReopenPeriod('VERIFIKATOR'), true);
  assert.equal(canReopenPeriod('PIC_SUBDIT'), false);
});

test('Password hashing and session token verification round-trip securely', () => {
  const hash = hashPassword('KemenhubRail#2027');
  assert.equal(verifyPassword('KemenhubRail#2027', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);

  const token = signSessionToken({
    id: 'user-1',
    name: 'Tester',
    email: 'tester@dephub.go.id',
    nip: '199001012020121001',
    jabatan: 'Verifikator',
    role: 'VERIFIKATOR',
    subditId: null,
    subditName: null,
    isActive: true,
  });

  const payload = verifySessionToken(token);
  assert.equal(payload?.uid, 'user-1');
  assert.equal(payload?.role, 'VERIFIKATOR');
  assert.equal(verifySessionToken(`${token}tampered`), null);
});
