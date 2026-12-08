import { findHolidayForDate, isWeekendISO, type HolidayRuleInput } from './attendanceCalculations.ts';
import { formatTanggalIndonesia } from './domain.ts';

const WEEKDAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const;

export function getIndonesianWeekdayName(dateISO: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateISO || '').trim());
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return WEEKDAY_NAMES_ID[d.getUTCDay()] || '';
}

export function formatIndonesianDateWithDay(dateISO: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test((dateISO || '').trim())) return dateISO || '-';
  const dayName = getIndonesianWeekdayName(dateISO);
  return `${dayName}, ${formatTanggalIndonesia(dateISO)}`;
}

export function addDaysISO(dateISO: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateISO || '').trim());
  if (!m) return dateISO;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface SuspensionSummary {
  valid: boolean;
  error?: string;
  warnings: string[];
  calendarDays: number;
  effectiveSchoolDays: number;
  suggestedReturnDate: string;
  startDateFormatted: string;
  endDateFormatted: string;
  returnDateFormatted: string;
}

export function calculateSuspensionSummary(params: {
  startDate: string;
  endDate: string;
  returnDate?: string | null;
  holidays?: HolidayRuleInput[];
  classId?: number | null;
}): SuspensionSummary {
  const start = (params.startDate || '').trim();
  const end = (params.endDate || '').trim();
  const ret = (params.returnDate || '').trim();
  const holidays = params.holidays || [];
  const classId = params.classId ?? null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    return {
      valid: false,
      error: 'Tanggal mulai dan tanggal selesai skorsing wajib berformat YYYY-MM-DD.',
      warnings: [],
      calendarDays: 0,
      effectiveSchoolDays: 0,
      suggestedReturnDate: '',
      startDateFormatted: '',
      endDateFormatted: '',
      returnDateFormatted: '',
    };
  }

  if (end < start) {
    return {
      valid: false,
      error: 'Tanggal selesai skorsing tidak boleh lebih awal dari tanggal mulai.',
      warnings: [],
      calendarDays: 0,
      effectiveSchoolDays: 0,
      suggestedReturnDate: '',
      startDateFormatted: formatIndonesianDateWithDay(start),
      endDateFormatted: formatIndonesianDateWithDay(end),
      returnDateFormatted: ret ? formatIndonesianDateWithDay(ret) : '',
    };
  }

  let calendarDays = 0;
  let effectiveSchoolDays = 0;
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 366) {
    calendarDays++;
    const weekend = isWeekendISO(cursor);
    const holiday = findHolidayForDate(cursor, classId, holidays);
    if (!weekend && !holiday) {
      effectiveSchoolDays++;
    }
    cursor = addDaysISO(cursor, 1);
    guard++;
  }

  // Suggest next school day after endDate
  let suggested = addDaysISO(end, 1);
  for (let i = 0; i < 60; i++) {
    if (!isWeekendISO(suggested) && !findHolidayForDate(suggested, classId, holidays)) {
      break;
    }
    suggested = addDaysISO(suggested, 1);
  }

  const finalReturn = ret || suggested;
  const warnings: string[] = [];

  if (ret && ret <= end) {
    return {
      valid: false,
      error: 'Tanggal masuk kembali harus setelah tanggal selesai skorsing.',
      warnings,
      calendarDays,
      effectiveSchoolDays,
      suggestedReturnDate: suggested,
      startDateFormatted: formatIndonesianDateWithDay(start),
      endDateFormatted: formatIndonesianDateWithDay(end),
      returnDateFormatted: formatIndonesianDateWithDay(ret),
    };
  }

  if (isWeekendISO(finalReturn)) {
    warnings.push(`Tanggal masuk kembali (${formatIndonesianDateWithDay(finalReturn)}) jatuh pada akhir pekan.`);
  }
  const retHoliday = findHolidayForDate(finalReturn, classId, holidays);
  if (retHoliday) {
    warnings.push(`Tanggal masuk kembali bertepatan dengan hari libur: ${retHoliday.title}.`);
  }
  if (effectiveSchoolDays === 0) {
    warnings.push('Rentang tanggal skorsing yang dipilih seluruhnya jatuh pada hari libur/akhir pekan (0 hari efektif).');
  }

  return {
    valid: true,
    warnings,
    calendarDays,
    effectiveSchoolDays,
    suggestedReturnDate: suggested,
    startDateFormatted: formatIndonesianDateWithDay(start),
    endDateFormatted: formatIndonesianDateWithDay(end),
    returnDateFormatted: formatIndonesianDateWithDay(finalReturn),
  };
}
