import type { AttendanceStatus } from './domain.ts';

export const F4_LANDSCAPE_PT = {
  widthPt: 935.43, // 33 cm
  heightPt: 609.45, // 21.5 cm
} as const;

export const LEGER_F4_LANDSCAPE_PT = {
  widthPt: 936.0, // 330.2 mm (13 in)
  heightPt: 612.0, // 215.9 mm (8.5 in)
} as const;

export interface HolidayRuleInput {
  id: number;
  title: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  holidayType: string;
  scope: 'all' | 'classes' | string;
  classIds: number[];
}

export function isWeekendISO(dateISO: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dow = d.getUTCDay();
  return dow === 0 || dow === 6;
}

export function findHolidayForDate(
  dateISO: string,
  classId: number | null,
  holidays: HolidayRuleInput[],
): HolidayRuleInput | null {
  for (const h of holidays) {
    if (dateISO >= h.startDate && dateISO <= h.endDate) {
      if (h.scope === 'all' || !classId || h.classIds.includes(classId)) {
        return h;
      }
    }
  }
  return null;
}

export interface MonthlyDayStatusInput {
  day: number;
  dateISO: string;
  sessionExists: boolean;
  sessionIsHoliday: boolean;
  calendarHoliday: HolidayRuleInput | null;
}

export interface EffectiveMonthMetrics {
  totalCalendarDays: number;
  schoolWeekdays: number;
  holidayDaysCount: number;
  recordedActiveDaysCount: number;
  unfilledDaysCount: number;
}

export function computeMonthlyEffectiveMetrics(
  days: MonthlyDayStatusInput[],
  includeWeekendsInUnfilled = false,
): EffectiveMonthMetrics {
  let schoolWeekdays = 0;
  let holidayDaysCount = 0;
  let recordedActiveDaysCount = 0;
  let unfilledDaysCount = 0;

  for (const d of days) {
    const weekend = isWeekendISO(d.dateISO);
    if (!weekend) schoolWeekdays++;

    const isHol = d.sessionIsHoliday || Boolean(d.calendarHoliday);
    if (isHol) {
      if (!weekend || d.sessionIsHoliday || d.calendarHoliday) {
        holidayDaysCount++;
      }
      continue;
    }

    if (d.sessionExists) {
      recordedActiveDaysCount++;
    } else if (!weekend || includeWeekendsInUnfilled) {
      unfilledDaysCount++;
    }
  }

  return {
    totalCalendarDays: days.length,
    schoolWeekdays,
    holidayDaysCount,
    recordedActiveDaysCount,
    unfilledDaysCount,
  };
}

export interface SubjectMeetingRecord {
  sessionId: number;
  sessionDate: string;
  status: AttendanceStatus | null;
}

export interface SubjectStudentRecap {
  totalMeetings: number;
  recordedMeetingsForStudent: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  unrecorded: number;
  attendanceRate: number;
}

/**
 * Aturan Absensi Guru Mapel:
 * - Pembagi persentase kehadiran adalah jumlah pertemuan (tatap muka) yang benar-benar tercatat pada mata pelajaran tsb.
 * - Tidak memakai total hari kerja kalender sekolah sebagai penyebut.
 */
export function calculateSubjectStudentRecap(
  totalClassMeetings: number,
  studentMarks: Array<AttendanceStatus | null | undefined>,
): SubjectStudentRecap {
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpha = 0;

  for (const st of studentMarks) {
    if (st === 'H') hadir++;
    else if (st === 'S') sakit++;
    else if (st === 'I') izin++;
    else if (st === 'A') alpha++;
  }

  const recorded = hadir + sakit + izin + alpha;
  const denom = Math.max(totalClassMeetings, recorded);
  const unrecorded = Math.max(0, totalClassMeetings - recorded);
  const attendanceRate = denom > 0 ? Math.round((hadir / denom) * 1000) / 10 : 0;

  return {
    totalMeetings: totalClassMeetings,
    recordedMeetingsForStudent: recorded,
    hadir,
    sakit,
    izin,
    alpha,
    unrecorded,
    attendanceRate,
  };
}

export interface IndividualStudentRecapInput {
  entries: Array<{
    dateISO: string;
    status: AttendanceStatus | 'LIBUR' | null;
  }>;
}

export interface IndividualStudentRecapResult {
  effectiveRecordedDays: number;
  holidayDays: number;
  unfilledDays: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  attendanceRate: number;
  monthlyBreakdown: Array<{
    ym: string;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    effectiveDays: number;
    attendanceRate: number;
  }>;
}

export function calculateIndividualStudentRecap(input: IndividualStudentRecapInput): IndividualStudentRecapResult {
  let hadir = 0;
  let sakit = 0;
  let izin = 0;
  let alpha = 0;
  let holidayDays = 0;
  let unfilledDays = 0;

  const byMonth = new Map<string, { hadir: number; sakit: number; izin: number; alpha: number }>();

  for (const e of input.entries) {
    const ym = e.dateISO.slice(0, 7);
    if (!byMonth.has(ym)) {
      byMonth.set(ym, { hadir: 0, sakit: 0, izin: 0, alpha: 0 });
    }
    const mStat = byMonth.get(ym)!;
    if (e.status === 'LIBUR') {
      holidayDays++;
    } else if (e.status === 'H') {
      hadir++;
      mStat.hadir++;
    } else if (e.status === 'S') {
      sakit++;
      mStat.sakit++;
    } else if (e.status === 'I') {
      izin++;
      mStat.izin++;
    } else if (e.status === 'A') {
      alpha++;
      mStat.alpha++;
    } else {
      unfilledDays++;
    }
  }

  const effectiveRecordedDays = hadir + sakit + izin + alpha;
  const attendanceRate = effectiveRecordedDays > 0 ? Math.round((hadir / effectiveRecordedDays) * 1000) / 10 : 0;

  const monthlyBreakdown = Array.from(byMonth.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, s]) => {
      const eff = s.hadir + s.sakit + s.izin + s.alpha;
      return {
        ym,
        ...s,
        effectiveDays: eff,
        attendanceRate: eff > 0 ? Math.round((s.hadir / eff) * 1000) / 10 : 0,
      };
    });

  return {
    effectiveRecordedDays,
    holidayDays,
    unfilledDays,
    hadir,
    sakit,
    izin,
    alpha,
    attendanceRate,
    monthlyBreakdown,
  };
}

export interface F4LayoutPlan {
  pageWidthPt: number;
  pageHeightPt: number;
  rowHeightPt: number;
  fontSizePt: number;
  fitsOnOnePage: boolean;
  overflowWarning: string | null;
}

export function computeF4LandscapeLayoutScale(params: {
  rowCount: number;
  marginTopMm?: number;
  marginBottomMm?: number;
  titleBlockPt?: number;
  headerRowPt?: number;
  signatureBlockPt?: number;
  shrinkPercent?: number;
}): F4LayoutPlan {
  const mmToPt = (mm: number) => (mm * 72) / 25.4;
  const topPt = mmToPt(params.marginTopMm ?? 8);
  const bottomPt = mmToPt(params.marginBottomMm ?? 8);
  const titlePt = params.titleBlockPt ?? 54;
  const headerPt = params.headerRowPt ?? 26;
  const sigPt = params.signatureBlockPt ?? 66;
  const shrink = Math.max(60, Math.min(115, params.shrinkPercent ?? 100)) / 100;

  const usableHeight = Math.max(120, F4_LANDSCAPE_PT.heightPt - topPt - bottomPt - titlePt - headerPt - sigPt);
  const safeRows = Math.max(1, params.rowCount);
  const rawRowH = usableHeight / safeRows;
  const minReadableRowPt = 9.2;
  const maxComfortableRowPt = 14.5;

  const targetRowH = Math.min(maxComfortableRowPt, Math.max(minReadableRowPt, Math.floor(rawRowH * shrink * 10) / 10));
  const fitsOnOnePage = safeRows * targetRowH <= usableHeight + 1;

  const fontSizePt =
    targetRowH >= 12.5 ? 7.8 : targetRowH >= 10.8 ? 7.2 : 6.6;

  return {
    pageWidthPt: F4_LANDSCAPE_PT.widthPt,
    pageHeightPt: F4_LANDSCAPE_PT.heightPt,
    rowHeightPt: targetRowH,
    fontSizePt,
    fitsOnOnePage,
    overflowWarning: fitsOnOnePage
      ? null
      : `Jumlah peserta (${safeRows} baris) melebihi kapasitas ideal 1 halaman F4 Landscape; baris akan dialirkan ke halaman lanjutan atau aktifkan perkecil skala (Shrink).`,
  };
}
