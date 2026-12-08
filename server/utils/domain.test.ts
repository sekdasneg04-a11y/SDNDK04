import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  calculateAttendanceSummary,
  canAccessClass,
  createSignedSessionToken,
  formatIndonesianMonthYear,
  formatLetterNumber,
  formatRomanClassName,
  formatTanggalIndonesia,
  getBulanRomawi,
  hashPassword,
  isAllowedUploadExtension,
  resolveAllowedClassScope,
  resolveSafeStoragePath,
  validateGoogleLoginPolicy,
  validateNisNisn,
  verifyPassword,
  verifySignedSessionToken,
} from './domain';

test('getBulanRomawi returns correct Roman numerals and throws on invalid months', () => {
  assert.equal(getBulanRomawi(1), 'I');
  assert.equal(getBulanRomawi(2), 'II');
  assert.equal(getBulanRomawi(10), 'X');
  assert.equal(getBulanRomawi(12), 'XII');
  assert.throws(() => getBulanRomawi(0));
  assert.throws(() => getBulanRomawi(13));
});

test('formatTanggalIndonesia and formatRomanClassName format Indonesian dates and Roman classes cleanly', () => {
  assert.equal(formatTanggalIndonesia('2026-10-07'), '7 Oktober 2026');
  assert.equal(formatTanggalIndonesia('2026-02-01'), '1 Februari 2026');
  assert.equal(formatTanggalIndonesia(null), '-');
  assert.equal(formatIndonesianMonthYear(2026, 12), 'Desember 2026');
  assert.equal(formatRomanClassName('2A'), 'II A');
  assert.equal(formatRomanClassName('6D'), 'VI D');
  assert.equal(formatRomanClassName('1C'), 'I C');
});

test('formatLetterNumber builds configurable letter numbers with Roman months', () => {
  assert.equal(
    formatLetterNumber({
      sequenceNumber: 1,
      pattern: '[NOMOR]/[KODE]/[BULAN]/[TAHUN]',
      code: 'SDDK04',
      dateISO: '2026-02-14',
    }),
    '001/SDDK04/II/2026',
  );
  assert.equal(
    formatLetterNumber({
      sequenceNumber: 203,
      pattern: '[NOMOR]/[KODE]',
      code: 'PK.01.01',
      dateISO: '2026-10-07',
    }),
    '203/PK.01.01',
  );
});

test('calculateAttendanceSummary ignores unrecorded dates and computes rate accurately', () => {
  const summary = calculateAttendanceSummary(['H', 'H', 'H', 'S', 'I', 'A', null, undefined]);
  assert.equal(summary.hadir, 3);
  assert.equal(summary.sakit, 1);
  assert.equal(summary.izin, 1);
  assert.equal(summary.alpha, 1);
  assert.equal(summary.totalRecorded, 6);
  assert.equal(summary.attendanceRate, 50);

  const empty = calculateAttendanceSummary([null, undefined]);
  assert.equal(empty.totalRecorded, 0);
  assert.equal(empty.attendanceRate, 0);
});

test('hashPassword and verifyPassword securely hash with scrypt and verify', () => {
  const hash = hashPassword('RahasiaSekolah2026');
  assert.ok(hash.startsWith('scrypt:'));
  assert.equal(verifyPassword('RahasiaSekolah2026', hash), true);
  assert.equal(verifyPassword('SalahPassword', hash), false);
  assert.throws(() => hashPassword('123'));
});

test('resolveSafeStoragePath blocks directory traversal', () => {
  const base = path.resolve('/tmp/school-storage');
  assert.equal(
    resolveSafeStoragePath(base, 'archives/doc.pdf'),
    path.join(base, 'archives', 'doc.pdf'),
  );
  assert.throws(() => resolveSafeStoragePath(base, '../../etc/passwd'));
});

test('isAllowedUploadExtension and validateNisNisn enforce rules', () => {
  assert.equal(isAllowedUploadExtension('sk-guru.pdf'), true);
  assert.equal(isAllowedUploadExtension('script.exe'), false);
  assert.equal(isAllowedUploadExtension('shell.php'), false);
  assert.equal(validateNisNisn('2026001', '0123456789').valid, true);
  assert.equal(validateNisNisn('2026001', '12345').valid, false);
});

test('createSignedSessionToken and verifySignedSessionToken issue and validate HMAC session tokens', () => {
  const secret = 'test-signing-key-2026-abcdef';
  const token = createSignedSessionToken({ userId: 12, username: 'rury.guru' }, secret, 600);
  assert.ok(token.startsWith('sddk1.'));

  const verified = verifySignedSessionToken(token, secret);
  assert.deepEqual(verified, { userId: 12, username: 'rury.guru' });

  // Wrong secret or tampered signature must fail
  assert.equal(verifySignedSessionToken(token, 'wrong-secret'), null);
  assert.equal(verifySignedSessionToken(`${token.slice(0, -3)}xxx`, secret), null);

  // Expired token must fail
  const expiredToken = createSignedSessionToken({ userId: 12, username: 'rury.guru' }, secret, -5);
  assert.equal(verifySignedSessionToken(expiredToken, secret), null);
});

test('validateGoogleLoginPolicy enforces toggle, domain whitelist, and email whitelist', () => {
  assert.equal(
    validateGoogleLoginPolicy({ email: 'guru@sekolah.sch.id', googleLoginEnabled: '0' }).allowed,
    false,
  );
  assert.equal(
    validateGoogleLoginPolicy({
      email: 'guru@gmail.com',
      googleLoginEnabled: '1',
      allowedDomains: '@belajar.id, sekolah.sch.id',
    }).allowed,
    false,
  );
  assert.equal(
    validateGoogleLoginPolicy({
      email: 'guru@belajar.id',
      googleLoginEnabled: '1',
      allowedDomains: 'belajar.id, sekolah.sch.id',
    }).allowed,
    true,
  );
  assert.equal(
    validateGoogleLoginPolicy({
      email: 'rury@belajar.id',
      googleLoginEnabled: '1',
      allowedEmails: 'admin@belajar.id, budi@belajar.id',
    }).allowed,
    false,
  );
  assert.equal(
    validateGoogleLoginPolicy({
      email: 'rury@belajar.id',
      googleLoginEnabled: '1',
      allowedEmails: 'admin@belajar.id; rury@belajar.id',
    }).allowed,
    true,
  );
});

test('resolveAllowedClassScope and canAccessClass lock Guru accounts strictly to assigned classes', () => {
  const guruRury = { roleCode: 'guru', assignedClassIds: [9] };
  assert.deepEqual(resolveAllowedClassScope(guruRury), { restricted: true, allowedClassIds: [9] });
  assert.equal(canAccessClass(guruRury, 9), true);
  assert.equal(canAccessClass(guruRury, 10), false);

  const guruUnassigned = { roleCode: 'guru', assignedClassIds: [] };
  assert.deepEqual(resolveAllowedClassScope(guruUnassigned), { restricted: true, allowedClassIds: [] });
  assert.equal(canAccessClass(guruUnassigned, 1), false);
  assert.equal(canAccessClass(guruUnassigned, 9), false);

  const admin = { roleCode: 'admin', assignedClassIds: [] };
  assert.deepEqual(resolveAllowedClassScope(admin), { restricted: false, allowedClassIds: [] });
  assert.equal(canAccessClass(admin, 1), true);
  assert.equal(canAccessClass(admin, 99), true);
});

