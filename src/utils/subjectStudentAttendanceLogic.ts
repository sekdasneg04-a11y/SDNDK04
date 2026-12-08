export type AttendanceMark = 'H' | 'S' | 'I' | 'A';
export type DateConfigMode = 'auto' | 'manual' | 'custom';
export type SubjectPaperSize = 'A4' | 'F4' | 'Custom';
export type SubjectOrientationMode = 'portrait' | 'landscape' | 'auto';

export interface SubjectAttendanceDateColumn {
  id: string;
  date: string; // YYYY-MM-DD
  label: string; // display header label (e.g. "1", "15", or "15/12")
  topic?: string;
}

export interface SubjectAttendancePaperConfig {
  paperSize: SubjectPaperSize;
  customWidthMm: number;
  customHeightMm: number;
  orientation: SubjectOrientationMode;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  scalePercent: number;
  fontFamily: 'times' | 'sans';
}

export interface SubjectAttendanceDocRecord {
  id: number;
  ownerUid: string;
  teacherId: number | null;
  teacherName: string;
  teacherNip: string | null;
  subjectId: number | null;
  subjectCode: string | null;
  subjectName: string;
  classId: number;
  className: string;
  academicYearId: number;
  academicYearName: string;
  semester: 'Ganjil' | 'Genap';
  month: number;
  year: number;
  title: string;
  dateMode: DateConfigMode;
  datesConfig: SubjectAttendanceDateColumn[];
  attendanceRecords: Record<string, Record<string, AttendanceMark>>;
  paperConfig: SubjectAttendancePaperConfig;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export const INDONESIAN_MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;

export const INDONESIAN_WEEKDAY_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 1, label: 'Senin' },
  { value: 2, label: 'Selasa' },
  { value: 3, label: 'Rabu' },
  { value: 4, label: 'Kamis' },
  { value: 5, label: 'Jumat' },
  { value: 6, label: 'Sabtu' },
];

export function createDefaultSubjectPaperConfig(): SubjectAttendancePaperConfig {
  return {
    paperSize: 'F4',
    customWidthMm: 215,
    customHeightMm: 330,
    orientation: 'auto',
    marginTopMm: 10,
    marginBottomMm: 10,
    marginLeftMm: 10,
    marginRightMm: 10,
    scalePercent: 100,
    fontFamily: 'times',
  };
}

export function getDaysInCalendarMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function formatShortColumnLabel(dateISO: string, showMonthIfMixed: boolean): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  if (!m) return dateISO;
  const day = Number(m[3]);
  const mon = Number(m[2]);
  return showMonthIfMixed ? `${day}/${mon}` : String(day);
}

export function generateAutoMonthDates(
  year: number,
  month: number,
  options?: { excludeWeekends?: boolean },
): SubjectAttendanceDateColumn[] {
  const days = getDaysInCalendarMonth(year, month);
  const cols: SubjectAttendanceDateColumn[] = [];
  const mm = String(month).padStart(2, '0');
  for (let d = 1; d <= days; d++) {
    const dt = new Date(Date.UTC(year, month - 1, d));
    const dow = dt.getUTCDay();
    if (options?.excludeWeekends && (dow === 0 || dow === 6)) {
      continue;
    }
    const dd = String(d).padStart(2, '0');
    const dateISO = `${year}-${mm}-${dd}`;
    cols.push({
      id: dateISO,
      date: dateISO,
      label: String(d),
    });
  }
  return cols;
}

export function generateMonthlyMeetingDates(
  year: number,
  month: number,
  options?: { weekday?: number; count?: number },
): SubjectAttendanceDateColumn[] {
  const days = getDaysInCalendarMonth(year, month);
  const mm = String(month).padStart(2, '0');
  const targetWeekday = Number.isInteger(options?.weekday) ? Number(options?.weekday) : 1; // default Senin
  const targetCount = Math.max(1, Math.min(days, Number(options?.count ?? 4) || 4));

  const pickedDays: number[] = [];
  for (let d = 1; d <= days; d++) {
    const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
    if (dow === targetWeekday) {
      pickedDays.push(d);
      if (pickedDays.length >= targetCount) break;
    }
  }

  // If custom count > number of matching weekdays in that month, fill with school days (Mon-Fri), then any days
  if (pickedDays.length < targetCount) {
    for (let d = 1; d <= days && pickedDays.length < targetCount; d++) {
      if (pickedDays.includes(d)) continue;
      const dow = new Date(Date.UTC(year, month - 1, d)).getUTCDay();
      if (dow >= 1 && dow <= 5) {
        pickedDays.push(d);
      }
    }
  }
  if (pickedDays.length < targetCount) {
    for (let d = 1; d <= days && pickedDays.length < targetCount; d++) {
      if (!pickedDays.includes(d)) {
        pickedDays.push(d);
      }
    }
  }

  pickedDays.sort((a, b) => a - b);
  return pickedDays.map((d) => {
    const dd = String(d).padStart(2, '0');
    const dateISO = `${year}-${mm}-${dd}`;
    return {
      id: dateISO,
      date: dateISO,
      label: String(d),
    };
  });
}

export function mergeMonthDatesIntoConfig(
  currentCols: SubjectAttendanceDateColumn[],
  newCols: SubjectAttendanceDateColumn[],
  mode: 'append' | 'replace_month',
  targetYear: number,
  targetMonth: number,
): SubjectAttendanceDateColumn[] {
  const targetPrefix = `${targetYear}-${String(targetMonth).padStart(2, '0')}-`;
  const base =
    mode === 'replace_month'
      ? currentCols.filter((c) => !c.date.startsWith(targetPrefix))
      : [...currentCols];

  const byDate = new Map<string, SubjectAttendanceDateColumn>();
  for (const col of base) {
    if (col.date) byDate.set(col.date, col);
  }
  for (const col of newCols) {
    if (col.date && !byDate.has(col.date)) {
      byDate.set(col.date, col);
    }
  }

  const merged = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  return normalizeDateColumnLabels(merged);
}

export function formatMonthsSpanLabel(
  datesConfig: SubjectAttendanceDateColumn[],
  fallbackMonth: number,
  fallbackYear: number,
): string {
  const seen: Array<{ year: number; month: number }> = [];
  const keys = new Set<string>();
  for (const col of datesConfig) {
    const m = /^(\d{4})-(\d{2})-\d{2}$/.exec((col.date || '').trim());
    if (!m) continue;
    const key = `${m[1]}-${m[2]}`;
    if (!keys.has(key)) {
      keys.add(key);
      seen.push({ year: Number(m[1]), month: Number(m[2]) });
    }
  }
  if (seen.length === 0) {
    return `${(INDONESIAN_MONTH_NAMES[fallbackMonth - 1] || '').toUpperCase()} ${fallbackYear}`;
  }
  if (seen.length === 1) {
    const only = seen[0];
    return `${(INDONESIAN_MONTH_NAMES[only.month - 1] || '').toUpperCase()} ${only.year}`;
  }
  seen.sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));
  const first = seen[0];
  const last = seen[seen.length - 1];
  const firstName = (INDONESIAN_MONTH_NAMES[first.month - 1] || '').toUpperCase();
  const lastName = (INDONESIAN_MONTH_NAMES[last.month - 1] || '').toUpperCase();
  if (first.year === last.year) {
    return `${firstName} - ${lastName} ${first.year}`;
  }
  return `${firstName} ${first.year} - ${lastName} ${last.year}`;
}

export function addDateColumnPreservingRecords(
  currentCols: SubjectAttendanceDateColumn[],
  dateISO: string,
  options?: { label?: string; sortChronological?: boolean },
): SubjectAttendanceDateColumn[] {
  const cleanDate = dateISO.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) return currentCols;
  if (currentCols.some((c) => c.date === cleanDate)) return currentCols;
  const customLabel = options?.label?.trim() || String(Number(cleanDate.slice(8, 10)));
  const next = [
    ...currentCols,
    {
      id: cleanDate,
      date: cleanDate,
      label: customLabel,
    },
  ];
  if (options?.sortChronological) {
    next.sort((a, b) => a.date.localeCompare(b.date));
  }
  return normalizeDateColumnLabels(next);
}

export function removeDateColumnPreservingRecords(
  currentCols: SubjectAttendanceDateColumn[],
  dateISO: string,
): SubjectAttendanceDateColumn[] {
  return normalizeDateColumnLabels(currentCols.filter((c) => c.date !== dateISO));
}

export function moveDateColumn(
  currentCols: SubjectAttendanceDateColumn[],
  index: number,
  direction: -1 | 1,
): SubjectAttendanceDateColumn[] {
  const targetIdx = index + direction;
  if (index < 0 || index >= currentCols.length || targetIdx < 0 || targetIdx >= currentCols.length) {
    return currentCols;
  }
  const copy = [...currentCols];
  const [moved] = copy.splice(index, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}

export function normalizeDateColumnLabels(cols: SubjectAttendanceDateColumn[]): SubjectAttendanceDateColumn[] {
  const monthsSet = new Set(cols.map((c) => c.date.slice(0, 7)));
  const mixedMonths = monthsSet.size > 1;
  return cols.map((c) => ({
    ...c,
    id: c.id || c.date,
    label: formatShortColumnLabel(c.date, mixedMonths),
  }));
}

export function setStudentAttendanceMark(
  records: Record<string, Record<string, AttendanceMark>>,
  studentId: number | string,
  dateISO: string,
  mark: AttendanceMark | null | '',
): Record<string, Record<string, AttendanceMark>> {
  const sKey = String(studentId);
  const existingForStudent = { ...(records[sKey] || {}) };
  if (!mark) {
    delete existingForStudent[dateISO];
  } else {
    existingForStudent[dateISO] = mark;
  }
  return {
    ...records,
    [sKey]: existingForStudent,
  };
}

export function markAllPresentForDate(
  records: Record<string, Record<string, AttendanceMark>>,
  studentIds: Array<number | string>,
  dateISO: string,
  options?: { onlyEmpty?: boolean },
): { records: Record<string, Record<string, AttendanceMark>>; filledCount: number } {
  if (!dateISO || studentIds.length === 0) {
    return { records, filledCount: 0 };
  }
  const onlyEmpty = options?.onlyEmpty ?? true;
  const next: Record<string, Record<string, AttendanceMark>> = { ...records };
  let filledCount = 0;

  for (const sid of studentIds) {
    const sKey = String(sid);
    const existingForStudent = { ...(next[sKey] || {}) };
    const current = existingForStudent[dateISO];
    if (!onlyEmpty || !current) {
      if (current !== 'H') {
        existingForStudent[dateISO] = 'H';
        next[sKey] = existingForStudent;
        filledCount++;
      }
    }
  }

  return { records: filledCount > 0 ? next : records, filledCount };
}

export function clearAttendanceForDate(
  records: Record<string, Record<string, AttendanceMark>>,
  studentIds: Array<number | string>,
  dateISO: string,
): { records: Record<string, Record<string, AttendanceMark>>; clearedCount: number } {
  if (!dateISO) {
    return { records, clearedCount: 0 };
  }
  const allKeys = new Set<string>([
    ...studentIds.map((id) => String(id)),
    ...Object.keys(records || {}),
  ]);
  const next: Record<string, Record<string, AttendanceMark>> = { ...records };
  let clearedCount = 0;

  for (const sKey of allKeys) {
    const existing = next[sKey];
    if (existing && existing[dateISO]) {
      const copy = { ...existing };
      delete copy[dateISO];
      next[sKey] = copy;
      clearedCount++;
    }
  }

  return { records: clearedCount > 0 ? next : records, clearedCount };
}

export function markAllPresentForActiveDates(
  records: Record<string, Record<string, AttendanceMark>>,
  studentIds: Array<number | string>,
  activeDateColumns: SubjectAttendanceDateColumn[],
  options?: { onlyEmpty?: boolean },
): { records: Record<string, Record<string, AttendanceMark>>; filledCount: number } {
  if (studentIds.length === 0 || activeDateColumns.length === 0) {
    return { records, filledCount: 0 };
  }
  const onlyEmpty = options?.onlyEmpty ?? true;
  const next: Record<string, Record<string, AttendanceMark>> = { ...records };
  let filledCount = 0;

  for (const sid of studentIds) {
    const sKey = String(sid);
    let studentMap: Record<string, AttendanceMark> | null = null;
    for (const col of activeDateColumns) {
      if (!col.date) continue;
      const current = (studentMap ?? next[sKey])?.[col.date];
      if (!onlyEmpty || !current) {
        if (current !== 'H') {
          if (!studentMap) {
            studentMap = { ...(next[sKey] || {}) };
          }
          studentMap[col.date] = 'H';
          filledCount++;
        }
      }
    }
    if (studentMap) {
      next[sKey] = studentMap;
    }
  }

  return { records: filledCount > 0 ? next : records, filledCount };
}

export interface StudentAttendanceRecap {
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  filledCount: number;
}

export function computeStudentAttendanceRecap(
  studentMarks: Record<string, AttendanceMark> | undefined,
  activeDateColumns: SubjectAttendanceDateColumn[],
): StudentAttendanceRecap {
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpha = 0;
  if (studentMarks) {
    for (const col of activeDateColumns) {
      const m = studentMarks[col.date];
      if (m === 'H') hadir++;
      else if (m === 'S') sakit++;
      else if (m === 'I') izin++;
      else if (m === 'A') alpha++;
    }
  }
  return {
    hadir,
    sakit,
    izin,
    alpha,
    filledCount: hadir + sakit + izin + alpha,
  };
}

export interface ResolvedSubjectLayout {
  paperSize: SubjectPaperSize;
  effectiveOrientation: 'portrait' | 'landscape';
  suggestedOrientation: 'portrait' | 'landscape';
  paperWidthMm: number;
  paperHeightMm: number;
  paperWidthPt: number;
  paperHeightPt: number;
  contentWidthPt: number;
  contentHeightPt: number;
  colNoPt: number;
  colNisPt: number;
  colNamePt: number;
  dateColPt: number;
  sumColPt: number;
  bodyFontSizePt: number;
  headerFontSizePt: number;
  rowHeightPt: number;
  label: string;
}

const MM_TO_PT = 72 / 25.4;

export function resolveSubjectStudentLayout(
  paperConfig: SubjectAttendancePaperConfig,
  dateColumnCount: number,
  longestNameLength = 26,
): ResolvedSubjectLayout {
  const safeCount = Math.max(1, dateColumnCount);
  const suggestedOrientation: 'portrait' | 'landscape' = safeCount >= 12 ? 'landscape' : 'portrait';
  const effectiveOrientation: 'portrait' | 'landscape' =
    paperConfig.orientation === 'auto' ? suggestedOrientation : paperConfig.orientation;

  let baseW = 215;
  let baseH = 330;
  if (paperConfig.paperSize === 'A4') {
    baseW = 210;
    baseH = 297;
  } else if (paperConfig.paperSize === 'F4') {
    baseW = 215;
    baseH = 330;
  } else {
    baseW = Math.max(120, Math.min(800, Number(paperConfig.customWidthMm) || 215));
    baseH = Math.max(120, Math.min(800, Number(paperConfig.customHeightMm) || 330));
  }

  const shortSide = Math.min(baseW, baseH);
  const longSide = Math.max(baseW, baseH);
  const paperWidthMm = effectiveOrientation === 'landscape' ? longSide : shortSide;
  const paperHeightMm = effectiveOrientation === 'landscape' ? shortSide : longSide;

  const paperWidthPt = Math.round(paperWidthMm * MM_TO_PT * 100) / 100;
  const paperHeightPt = Math.round(paperHeightMm * MM_TO_PT * 100) / 100;

  const mL = Math.max(4, Math.min(35, Number(paperConfig.marginLeftMm) || 10)) * MM_TO_PT;
  const mR = Math.max(4, Math.min(35, Number(paperConfig.marginRightMm) || 10)) * MM_TO_PT;
  const mT = Math.max(4, Math.min(35, Number(paperConfig.marginTopMm) || 10)) * MM_TO_PT;
  const mB = Math.max(4, Math.min(35, Number(paperConfig.marginBottomMm) || 10)) * MM_TO_PT;

  const contentWidthPt = Math.max(180, paperWidthPt - mL - mR);
  const contentHeightPt = Math.max(180, paperHeightPt - mT - mB);
  const scaleFactor = Math.max(0.6, Math.min(1.3, (Number(paperConfig.scalePercent) || 100) / 100));

  // Allocate columns proportionally so student names NEVER truncate and table NEVER overflows paper width
  const colNoPt = Math.max(18, Math.min(26, contentWidthPt * 0.032));
  const colNisPt = Math.max(32, Math.min(46, contentWidthPt * 0.058));
  const sumColPt = safeCount > 24 ? 14.5 : 17;
  const totalSumPt = sumColPt * 4;

  // Ensure name column has generous width for long Indonesian names (minimum 115pt on portrait, 155pt on landscape)
  const desiredNamePt = Math.min(
    contentWidthPt * 0.36,
    Math.max(effectiveOrientation === 'landscape' ? 155 : 120, Math.min(32, longestNameLength) * 5.2 + 16),
  );
  const remainingForDates = contentWidthPt - colNoPt - colNisPt - desiredNamePt - totalSumPt;
  const minReadableDatePt = 10.5;
  let colNamePt = desiredNamePt;
  let dateColPt = remainingForDates / safeCount;

  if (dateColPt < minReadableDatePt) {
    const needed = minReadableDatePt * safeCount;
    const spareFromName = Math.max(0, colNamePt - 110);
    const take = Math.min(spareFromName, needed - remainingForDates);
    colNamePt -= take;
    dateColPt = Math.max(8.5, (contentWidthPt - colNoPt - colNisPt - colNamePt - totalSumPt) / safeCount);
  }

  // Adaptive readable typography when there are many date columns
  let rawBodyFont = 8.5;
  if (safeCount > 26 || dateColPt < 14) rawBodyFont = 7.2;
  else if (safeCount > 18 || dateColPt < 18) rawBodyFont = 7.8;
  else if (safeCount <= 10) rawBodyFont = 9.0;

  const bodyFontSizePt = Math.max(6.2, Math.min(11, Math.round(rawBodyFont * scaleFactor * 10) / 10));
  const headerFontSizePt = Math.max(6.0, Math.min(10.5, Math.round((bodyFontSizePt - 0.3) * 10) / 10));
  const rowHeightPt = Math.max(13.5, Math.min(24, Math.round(bodyFontSizePt * 1.95 * 10) / 10));

  return {
    paperSize: paperConfig.paperSize,
    effectiveOrientation,
    suggestedOrientation,
    paperWidthMm,
    paperHeightMm,
    paperWidthPt,
    paperHeightPt,
    contentWidthPt,
    contentHeightPt,
    colNoPt,
    colNisPt,
    colNamePt,
    dateColPt,
    sumColPt,
    bodyFontSizePt,
    headerFontSizePt,
    rowHeightPt,
    label: `${paperConfig.paperSize} ${effectiveOrientation === 'landscape' ? 'Landscape' : 'Portrait'} (${(paperWidthMm / 10).toFixed(1)} × ${(paperHeightMm / 10).toFixed(1)} cm)`,
  };
}

export function findDuplicateSubjectDoc(
  candidate: {
    id?: number | null;
    teacherId?: number | null;
    subjectId?: number | null;
    classId: number;
    month: number;
    year: number;
    academicYearId: number;
  },
  existingDocs: SubjectAttendanceDocRecord[],
): SubjectAttendanceDocRecord | undefined {
  return existingDocs.find(
    (doc) =>
      doc.id !== candidate.id &&
      (doc.teacherId ?? null) === (candidate.teacherId ?? null) &&
      (doc.subjectId ?? null) === (candidate.subjectId ?? null) &&
      doc.classId === candidate.classId &&
      doc.month === candidate.month &&
      doc.year === candidate.year &&
      doc.academicYearId === candidate.academicYearId,
  );
}

export function formatRomanClassLabel(className: string): string {
  const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const m = /^(\d+)\s*(.*)$/.exec((className || '').trim());
  if (!m) return className || '-';
  const g = Number(m[1]);
  const sec = m[2].trim().toUpperCase();
  if (g >= 1 && g <= romans.length) {
    return sec ? `${romans[g - 1]} ${sec}` : romans[g - 1];
  }
  return className;
}
