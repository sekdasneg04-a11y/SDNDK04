import crypto from 'node:crypto';
import path from 'node:path';

export const JAKARTA_TZ = 'Asia/Jakarta';

const ROMAN_MONTHS = [
  'I', 'II', 'III', 'IV', 'V', 'VI',
  'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
] as const;

const INDONESIAN_MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;

export function getJakartaDateParts(date: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: JAKARTA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour') === 24 ? 0 : get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

export function getJakartaDateISO(date: Date = new Date()): string {
  const { year, month, day } = getJakartaDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getJakartaNowISO(date: Date = new Date()): string {
  const { year, month, day, hour, minute, second } = getJakartaDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`;
}

export function getBulanRomawi(month1To12: number): string {
  if (month1To12 < 1 || month1To12 > 12 || !Number.isInteger(month1To12)) {
    throw new Error(`Bulan tidak valid: ${month1To12}`);
  }
  return ROMAN_MONTHS[month1To12 - 1];
}

export function formatTanggalIndonesia(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return isoDate;
  return `${day} ${INDONESIAN_MONTHS[month - 1]} ${year}`;
}

export function formatIndonesianMonthYear(year: number, month1To12: number): string {
  if (month1To12 < 1 || month1To12 > 12) return `${month1To12}/${year}`;
  return `${INDONESIAN_MONTHS[month1To12 - 1]} ${year}`;
}

export function formatRomanClassName(className: string): string {
  const clean = (className || '').trim();
  const match = /^(\d+)\s*(.*)$/.exec(clean);
  if (!match) return clean;
  const grade = Number(match[1]);
  const section = match[2].trim();
  if (grade >= 1 && grade <= 12 && Number.isInteger(grade)) {
    const roman = ROMAN_MONTHS[grade - 1];
    return section ? `${roman} ${section.toUpperCase()}` : roman;
  }
  return clean;
}

export interface LetterNumberOptions {
  sequenceNumber: number;
  pattern: string;
  code: string;
  dateISO: string;
  padding?: number;
}

export function formatLetterNumber({
  sequenceNumber,
  pattern,
  code,
  dateISO,
  padding = 3,
}: LetterNumberOptions): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateISO.trim());
  const now = getJakartaDateParts();
  const year = match ? Number(match[1]) : now.year;
  const month = match ? Number(match[2]) : now.month;

  const paddedSeq = String(sequenceNumber).padStart(padding, '0');
  const romanMonth = getBulanRomawi(month);
  const numericMonth = String(month).padStart(2, '0');

  return pattern
    .replace(/\[NOMOR\]/g, paddedSeq)
    .replace(/\[KODE\]/g, code.trim() || 'SDDK04')
    .replace(/\[BULAN\]/g, romanMonth)
    .replace(/\[BULAN_ANGKA\]/g, numericMonth)
    .replace(/\[TAHUN\]/g, String(year));
}

export type AttendanceStatus = 'H' | 'S' | 'I' | 'A';

export interface AttendanceSummary {
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  totalRecorded: number;
  attendanceRate: number;
}

/**
 * Aturan Perhitungan Absensi Resmi:
 * - Hanya hari belajar yang tercatat (status H, S, I, A) yang masuk penyebut total hari efektif.
 * - Tanggal kosong / belum diinput / hari libur tidak dihitung sebagai Alpha.
 * - Persentase kehadiran = (Total Hadir / Total Hari Tercatat) * 100, dibulatkan 1 desimal.
 */
export function calculateAttendanceSummary(statuses: Array<AttendanceStatus | null | undefined>): AttendanceSummary {
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpha = 0;

  for (const st of statuses) {
    if (st === 'H') hadir++;
    else if (st === 'S') sakit++;
    else if (st === 'I') izin++;
    else if (st === 'A') alpha++;
  }

  const totalRecorded = hadir + sakit + izin + alpha;
  const attendanceRate = totalRecorded > 0 ? Math.round((hadir / totalRecorded) * 1000) / 10 : 0;

  return {
    hadir,
    sakit,
    izin,
    alpha,
    totalRecorded,
    attendanceRate,
  };
}

export function hashPassword(password: string): string {
  if (!password || password.length < 8) {
    throw new Error('Kata sandi minimal 8 karakter.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash || !storedHash.startsWith('scrypt:')) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  const expectedBuf = Buffer.from(hexHash, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export const ALLOWED_ARCHIVE_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.jpg', '.jpeg', '.png',
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);

export function isAllowedUploadExtension(filename: string, allowedSet: Set<string> = ALLOWED_ARCHIVE_EXTENSIONS): boolean {
  const ext = path.extname(filename).toLowerCase();
  return allowedSet.has(ext);
}

export function sanitizeOriginalFilename(filename: string): string {
  const base = path.basename(filename).replace(/[^\w.\- ]+/g, '_').trim();
  return base || 'dokumen';
}

export function resolveSafeStoragePath(baseDir: string, relativePath: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativePath);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Akses jalur berkas ditolak.');
  }
  return resolvedTarget;
}

export function validateNisNisn(nis: string, nisn: string): { valid: boolean; error?: string } {
  const cleanNis = nis.trim();
  const cleanNisn = nisn.trim();
  if (!cleanNis || !/^[A-Za-z0-9\-]{4,20}$/.test(cleanNis)) {
    return { valid: false, error: 'NIS wajib diisi (4-20 karakter alfanumerik).' };
  }
  if (cleanNisn && !/^\d{10}$/.test(cleanNisn)) {
    return { valid: false, error: 'NISN harus terdiri dari 10 digit angka.' };
  }
  return { valid: true };
}

export const SESSION_TOKEN_PREFIX = 'sddk1.';

export interface SignedSessionPayload {
  userId: number;
  username: string;
  exp: number;
}

export function createSignedSessionToken(
  payload: { userId: number; username: string },
  secret: string,
  ttlSeconds: number = 60 * 60 * 12,
): string {
  if (!secret) {
    throw new Error('Kunci sesi tidak tersedia.');
  }
  const fullPayload: SignedSessionPayload = {
    userId: payload.userId,
    username: payload.username,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${SESSION_TOKEN_PREFIX}${encodedPayload}.${sig}`;
}

export function verifySignedSessionToken(
  token: string,
  secret: string,
): { userId: number; username: string } | null {
  if (!token || !secret || !token.startsWith(SESSION_TOKEN_PREFIX)) {
    return null;
  }
  const rest = token.slice(SESSION_TOKEN_PREFIX.length);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0) return null;
  const encodedPayload = rest.slice(0, dotIdx);
  const providedSig = rest.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (
      !parsed ||
      !Number.isInteger(parsed.userId) ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return { userId: parsed.userId, username: parsed.username };
  } catch {
    return null;
  }
}

export function parseDelimitedList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\n,;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function validateGoogleLoginPolicy(opts: {
  email: string;
  googleLoginEnabled?: string | null;
  allowedDomains?: string | null;
  allowedEmails?: string | null;
}): { allowed: boolean; error?: string } {
  if (opts.googleLoginEnabled === '0') {
    return {
      allowed: false,
      error: 'Login menggunakan akun Google dinonaktifkan oleh Administrator. Silakan masuk menggunakan Username & Kata Sandi.',
    };
  }

  const cleanEmail = (opts.email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return {
      allowed: false,
      error: 'Akun Google tidak memiliki alamat email yang valid.',
    };
  }

  const emailDomain = cleanEmail.split('@')[1] || '';
  const domains = parseDelimitedList(opts.allowedDomains).map((d) => d.replace(/^@+/, ''));
  if (domains.length > 0 && !domains.includes(emailDomain)) {
    return {
      allowed: false,
      error: `Domain email Google (@${emailDomain}) tidak termasuk dalam daftar domain yang diizinkan oleh sekolah.`,
    };
  }

  const emails = parseDelimitedList(opts.allowedEmails);
  if (emails.length > 0 && !emails.includes(cleanEmail)) {
    return {
      allowed: false,
      error: `Email Google (${cleanEmail}) tidak termasuk dalam daftar email Google yang diizinkan oleh Administrator.`,
    };
  }

  return { allowed: true };
}

export function resolveAllowedClassScope(user: {
  roleCode: string;
  assignedClassIds: number[];
}): { restricted: boolean; allowedClassIds: number[] } {
  if (user.roleCode === 'guru' || user.roleCode === 'guru_mapel') {
    const uniqueIds = Array.from(new Set(user.assignedClassIds.map(Number).filter(Number.isFinite)));
    return { restricted: true, allowedClassIds: uniqueIds };
  }
  return { restricted: false, allowedClassIds: [] };
}

export function canAccessClass(
  user: { roleCode: string; assignedClassIds: number[] },
  classId: number,
): boolean {
  const scope = resolveAllowedClassScope(user);
  if (!scope.restricted) return true;
  return scope.allowedClassIds.includes(Number(classId));
}

export function sanitizeRichHtmlServer(raw: string): string {
  return String(raw || '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .trim();
}


