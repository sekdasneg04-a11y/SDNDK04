export type SubjectMeetingStatus =
  | 'Hadir'
  | 'Sakit'
  | 'Izin'
  | 'Alpa'
  | 'Dinas/Tugas'
  | 'Digantikan Guru Lain';

export const SUBJECT_MEETING_STATUSES: SubjectMeetingStatus[] = [
  'Hadir',
  'Sakit',
  'Izin',
  'Alpa',
  'Dinas/Tugas',
  'Digantikan Guru Lain',
];

const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export function getTodayJakartaISO(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export function getNowJakartaISO(): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
    .formatToParts(new Date())
    .reduce<Record<string, string>>((acc, p) => {
      acc[p.type] = p.value;
      return acc;
    }, {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}+07:00`;
}

export function isValidISODate(dateISO: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateISO || '').trim());
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function getJakartaDayName(dateISO: string): string {
  if (!isValidISODate(dateISO)) return '';
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return INDONESIAN_DAYS[dt.getUTCDay()] ?? '';
}

export function formatIndonesianDateDDMMYYYY(dateISO: string): string {
  if (!isValidISODate(dateISO)) return dateISO;
  const [y, m, d] = dateISO.split('-');
  return `${d}-${m}-${y}`;
}

export function formatIndonesianLongDate(dateISO: string): string {
  if (!isValidISODate(dateISO)) return dateISO;
  const [y, m, d] = dateISO.split('-').map(Number);
  return `${d} ${INDONESIAN_MONTHS[m - 1] || ''} ${y}`;
}

export interface SubjectTeacherMeetingRecord {
  id: number;
  teacherId: number;
  teacherName: string;
  teacherNip: string | null;
  subjectId: number;
  subjectName: string;
  classId: number;
  className: string;
  academicYearId: number;
  semester: 'Ganjil' | 'Genap';
  sessionDate: string; // YYYY-MM-DD (Asia/Jakarta)
  month: number; // 1..12
  year: number;
  dayName: string;
  teachingHour: string; // e.g., "1", "1-2", "3"
  jpCount: number; // e.g., 2
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  status: SubjectMeetingStatus;
  substituteTeacherName?: string | null;
  substituteTeacherNip?: string | null;
  isPlannedOnly?: number; // 0 = terlaksana, 1 = rencana
  notes?: string | null;
  editHistory?: Array<{
    editedAt: string;
    editedByName: string;
    action: string;
    summary: string;
  }>;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateSubjectMeetingRow(row: {
  teacherId?: number | null;
  subjectId?: number | null;
  classId?: number | null;
  sessionDate?: string | null;
  dayName?: string | null;
  teachingHour?: string | null;
  jpCount?: number | null;
  startTime?: string | null;
  endTime?: string | null;
  status?: string | null;
  substituteTeacherName?: string | null;
  notes?: string | null;
}): MeetingValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!row.teacherId || Number(row.teacherId) <= 0) {
    errors.push('Guru mata pelajaran wajib dipilih.');
  }
  if (!row.subjectId || Number(row.subjectId) <= 0) {
    errors.push('Mata pelajaran wajib dipilih.');
  }
  if (!row.classId || Number(row.classId) <= 0) {
    errors.push('Kelas yang diajar wajib dipilih.');
  }
  const dateStr = String(row.sessionDate || '').trim();
  if (!isValidISODate(dateStr)) {
    errors.push('Tanggal mengajar tidak valid (gunakan format YYYY-MM-DD).');
  } else {
    const expectedDay = getJakartaDayName(dateStr);
    if (row.dayName && row.dayName.trim() !== expectedDay) {
      errors.push(`Hari (${row.dayName}) tidak sesuai tanggal (${expectedDay}).`);
    }
  }
  const hourStr = String(row.teachingHour || '').trim();
  if (!hourStr) {
    errors.push('Jam pelajaran ke berapa wajib diisi.');
  }
  const jp = Number(row.jpCount ?? 0);
  if (!Number.isFinite(jp) || jp < 1 || jp > 24) {
    errors.push('Jumlah JP harus antara 1 sampai 24.');
  } else if (jp > 10) {
    warnings.push(`Jumlah JP (${jp} JP) cukup besar untuk satu pertemuan, pastikan sudah sesuai.`);
  }
  if (row.startTime && row.endTime && row.startTime > row.endTime) {
    errors.push('Jam mulai tidak boleh lebih besar dari jam selesai.');
  }
  if (!row.status || !SUBJECT_MEETING_STATUSES.includes(row.status as SubjectMeetingStatus)) {
    errors.push('Status kehadiran tidak valid.');
  }
  if (row.status === 'Digantikan Guru Lain' && !String(row.substituteTeacherName || '').trim()) {
    errors.push('Nama guru pengganti wajib diisi jika status "Digantikan Guru Lain".');
  }
  if (row.status && row.status !== 'Hadir' && !String(row.notes || '').trim() && row.status !== 'Digantikan Guru Lain') {
    warnings.push(`Status ${row.status} sebaiknya disertai keterangan tambahan.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export interface DuplicateWarningItem {
  rowIndex: number;
  existingId?: number;
  message: string;
}

export function detectDuplicateMeetings(
  candidates: Array<{
    id?: number;
    teacherId: number;
    subjectId: number;
    classId: number;
    className?: string;
    sessionDate: string;
    teachingHour: string;
  }>,
  existingMeetings: SubjectTeacherMeetingRecord[],
): DuplicateWarningItem[] {
  const warnings: DuplicateWarningItem[] = [];
  const normalizeHour = (h: string) => h.trim().toLowerCase();

  candidates.forEach((cand, idx) => {
    const matchExisting = existingMeetings.find(
      (m) =>
        m.id !== cand.id &&
        m.teacherId === cand.teacherId &&
        m.subjectId === cand.subjectId &&
        m.classId === cand.classId &&
        m.sessionDate === cand.sessionDate &&
        normalizeHour(m.teachingHour) === normalizeHour(cand.teachingHour),
    );
    if (matchExisting) {
      warnings.push({
        rowIndex: idx,
        existingId: matchExisting.id,
        message: `Kemungkinan pertemuan ganda pada ${formatIndonesianDateDDMMYYYY(cand.sessionDate)} kelas ${matchExisting.className} jam ke-${cand.teachingHour}.`,
      });
    }
    const dupWithinBatch = candidates.findIndex(
      (other, j) =>
        j < idx &&
        other.teacherId === cand.teacherId &&
        other.subjectId === cand.subjectId &&
        other.classId === cand.classId &&
        other.sessionDate === cand.sessionDate &&
        normalizeHour(other.teachingHour) === normalizeHour(cand.teachingHour),
    );
    if (dupWithinBatch >= 0) {
      warnings.push({
        rowIndex: idx,
        message: `Baris #${idx + 1} memiliki tanggal, kelas, mapel, dan jam ke yang sama dengan baris #${dupWithinBatch + 1}.`,
      });
    }
  });

  return warnings;
}

export interface SubjectRecapFilter {
  teacherId?: number | null;
  subjectId?: number | null;
  classId?: number | null;
  month?: number | null;
  year?: number | null;
  academicYearId?: number | null;
  dateFrom?: string | null;
  dateTo?: string | null;
  dayName?: string | null;
  status?: SubjectMeetingStatus | '' | null;
}

export interface ClassMeetingSummary {
  classId: number;
  className: string;
  meetingCount: number;
  meetingsCount: number;
  totalJp: number;
  hadirCount: number;
  sakitCount: number;
  izinCount: number;
  alpaCount: number;
  dinasCount: number;
  substitutedCount: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpa: number;
  dinas: number;
  digantikan: number;
}

export interface SubjectTeacherRecapResult {
  items: SubjectTeacherMeetingRecord[];
  summary: {
    totalMeetings: number;
    plannedMeetings: number;
    executedMeetings: number;
    hadirCount: number;
    sakitCount: number;
    izinCount: number;
    alpaCount: number;
    dinasCount: number;
    substitutedCount: number;
    hadirMeetings: number;
    hadirJp: number;
    sakitMeetings: number;
    izinMeetings: number;
    alpaMeetings: number;
    dinasMeetings: number;
    digantikanMeetings: number;
    totalJp: number;
    executedJp: number;
    uniqueClassCount: number;
    uniqueClassesCount: number;
  };
  byClass: ClassMeetingSummary[];
}

export type SubjectRecapResult = SubjectTeacherRecapResult;

export function computeSubjectTeacherRecap(
  meetings: SubjectTeacherMeetingRecord[],
  filter: SubjectRecapFilter = {},
): SubjectTeacherRecapResult {
  const filtered = meetings
    .filter((m) => {
      if (filter.teacherId && m.teacherId !== filter.teacherId) return false;
      if (filter.subjectId && m.subjectId !== filter.subjectId) return false;
      if (filter.classId && m.classId !== filter.classId) return false;
      if (filter.month && m.month !== filter.month) return false;
      if (filter.year && m.year !== filter.year) return false;
      if (filter.academicYearId && m.academicYearId !== filter.academicYearId) return false;
      if (filter.dateFrom && m.sessionDate < filter.dateFrom) return false;
      if (filter.dateTo && m.sessionDate > filter.dateTo) return false;
      if (filter.dayName && m.dayName !== filter.dayName) return false;
      if (filter.status && m.status !== filter.status) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.sessionDate !== b.sessionDate) return a.sessionDate.localeCompare(b.sessionDate);
      return a.teachingHour.localeCompare(b.teachingHour, undefined, { numeric: true });
    });

  let plannedMeetings = 0;
  let executedMeetings = 0;
  let hadirCount = 0;
  let hadirJp = 0;
  let sakitCount = 0;
  let izinCount = 0;
  let alpaCount = 0;
  let dinasCount = 0;
  let substitutedCount = 0;
  let totalJp = 0;
  let executedJp = 0;

  const classMap = new Map<number, ClassMeetingSummary>();

  for (const m of filtered) {
    const jp = Number(m.jpCount || 0);
    totalJp += jp;

    if (m.isPlannedOnly === 1) {
      plannedMeetings++;
    } else {
      plannedMeetings++;
      if (m.status === 'Hadir' || m.status === 'Digantikan Guru Lain' || m.status === 'Dinas/Tugas') {
        executedMeetings++;
        executedJp += jp;
      }
    }

    if (m.status === 'Hadir') {
      hadirCount++;
      hadirJp += jp;
    } else if (m.status === 'Sakit') sakitCount++;
    else if (m.status === 'Izin') izinCount++;
    else if (m.status === 'Alpa') alpaCount++;
    else if (m.status === 'Dinas/Tugas') dinasCount++;
    else if (m.status === 'Digantikan Guru Lain') substitutedCount++;

    const clsEntry = classMap.get(m.classId) ?? {
      classId: m.classId,
      className: m.className,
      meetingCount: 0,
      meetingsCount: 0,
      totalJp: 0,
      hadirCount: 0,
      sakitCount: 0,
      izinCount: 0,
      alpaCount: 0,
      dinasCount: 0,
      substitutedCount: 0,
      hadir: 0,
      sakit: 0,
      izin: 0,
      alpa: 0,
      dinas: 0,
      digantikan: 0,
    };
    clsEntry.meetingCount += 1;
    clsEntry.meetingsCount += 1;
    clsEntry.totalJp += jp;
    if (m.status === 'Hadir') {
      clsEntry.hadirCount += 1;
      clsEntry.hadir += 1;
    } else if (m.status === 'Sakit') {
      clsEntry.sakitCount += 1;
      clsEntry.sakit += 1;
    } else if (m.status === 'Izin') {
      clsEntry.izinCount += 1;
      clsEntry.izin += 1;
    } else if (m.status === 'Alpa') {
      clsEntry.alpaCount += 1;
      clsEntry.alpa += 1;
    } else if (m.status === 'Dinas/Tugas') {
      clsEntry.dinasCount += 1;
      clsEntry.dinas += 1;
    } else if (m.status === 'Digantikan Guru Lain') {
      clsEntry.substitutedCount += 1;
      clsEntry.digantikan += 1;
    }
    classMap.set(m.classId, clsEntry);
  }

  const byClass = Array.from(classMap.values()).sort((a, b) =>
    a.className.localeCompare(b.className, undefined, { numeric: true }),
  );

  return {
    items: filtered,
    summary: {
      totalMeetings: filtered.length,
      plannedMeetings,
      executedMeetings,
      hadirCount,
      sakitCount,
      izinCount,
      alpaCount,
      dinasCount,
      substitutedCount,
      hadirMeetings: hadirCount,
      hadirJp,
      sakitMeetings: sakitCount,
      izinMeetings: izinCount,
      alpaMeetings: alpaCount,
      dinasMeetings: dinasCount,
      digantikanMeetings: substitutedCount,
      totalJp,
      executedJp,
      uniqueClassCount: byClass.length,
      uniqueClassesCount: byClass.length,
    },
    byClass,
  };
}
