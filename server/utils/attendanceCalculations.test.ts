import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateIndividualStudentRecap,
  calculateSubjectStudentRecap,
  computeF4LandscapeLayoutScale,
  computeMonthlyEffectiveMetrics,
  F4_LANDSCAPE_PT,
  findHolidayForDate,
  isWeekendISO,
} from './attendanceCalculations.ts';

test('holiday calendar matches school-wide and class-specific scopes accurately', () => {
  const holidays = [
    {
      id: 1,
      title: 'Tahun Baru Islam',
      startDate: '2026-07-17',
      endDate: '2026-07-17',
      holidayType: 'Libur Nasional',
      scope: 'all',
      classIds: [],
    },
    {
      id: 2,
      title: 'Kunjungan Edukasi Kelas 5',
      startDate: '2026-08-10',
      endDate: '2026-08-11',
      holidayType: 'Libur Kegiatan Sekolah',
      scope: 'classes',
      classIds: [9, 10],
    },
  ];

  assert.equal(findHolidayForDate('2026-07-17', 1, holidays)?.title, 'Tahun Baru Islam');
  assert.equal(findHolidayForDate('2026-08-10', 9, holidays)?.title, 'Kunjungan Edukasi Kelas 5');
  assert.equal(findHolidayForDate('2026-08-11', 1, holidays), null);
  assert.equal(isWeekendISO('2026-08-08'), true); // Saturday
  assert.equal(isWeekendISO('2026-08-10'), false); // Monday
});

test('monthly effective metrics never treat holidays or unfilled dates as alpha', () => {
  const metrics = computeMonthlyEffectiveMetrics([
    { day: 1, dateISO: '2026-08-03', sessionExists: true, sessionIsHoliday: false, calendarHoliday: null },
    { day: 2, dateISO: '2026-08-04', sessionExists: false, sessionIsHoliday: false, calendarHoliday: null },
    {
      day: 3,
      dateISO: '2026-08-05',
      sessionExists: false,
      sessionIsHoliday: false,
      calendarHoliday: {
        id: 1,
        title: 'Libur',
        startDate: '2026-08-05',
        endDate: '2026-08-05',
        holidayType: 'Libur Khusus Sekolah',
        scope: 'all',
        classIds: [],
      },
    },
    { day: 4, dateISO: '2026-08-08', sessionExists: false, sessionIsHoliday: false, calendarHoliday: null },
  ]);

  assert.equal(metrics.schoolWeekdays, 3);
  assert.equal(metrics.holidayDaysCount, 1);
  assert.equal(metrics.recordedActiveDaysCount, 1);
  assert.equal(metrics.unfilledDaysCount, 1);
});

test('subject attendance recap divides only by subject meeting count', () => {
  const recap = calculateSubjectStudentRecap(4, ['H', 'H', 'S', null]);
  assert.equal(recap.totalMeetings, 4);
  assert.equal(recap.hadir, 2);
  assert.equal(recap.sakit, 1);
  assert.equal(recap.alpha, 0);
  assert.equal(recap.unrecorded, 1);
  assert.equal(recap.attendanceRate, 50);
});

test('individual student recap computes totals and monthly breakdown excluding LIBUR and unfilled', () => {
  const res = calculateIndividualStudentRecap({
    entries: [
      { dateISO: '2026-08-03', status: 'H' },
      { dateISO: '2026-08-04', status: 'S' },
      { dateISO: '2026-08-05', status: 'LIBUR' },
      { dateISO: '2026-08-06', status: null },
      { dateISO: '2026-09-01', status: 'H' },
      { dateISO: '2026-09-02', status: 'H' },
    ],
  });

  assert.equal(res.effectiveRecordedDays, 4);
  assert.equal(res.holidayDays, 1);
  assert.equal(res.unfilledDays, 1);
  assert.equal(res.hadir, 3);
  assert.equal(res.sakit, 1);
  assert.equal(res.alpha, 0);
  assert.equal(res.attendanceRate, 75);
  assert.equal(res.monthlyBreakdown.length, 2);
  assert.equal(res.monthlyBreakdown[0].ym, '2026-08');
  assert.equal(res.monthlyBreakdown[0].attendanceRate, 50);
  assert.equal(res.monthlyBreakdown[1].ym, '2026-09');
  assert.equal(res.monthlyBreakdown[1].attendanceRate, 100);
});

test('F4 Landscape layout fits up to 36 students cleanly on one page and warns on extreme counts', () => {
  const fit35 = computeF4LandscapeLayoutScale({ rowCount: 35 });
  assert.equal(fit35.pageWidthPt, F4_LANDSCAPE_PT.widthPt);
  assert.equal(fit35.pageHeightPt, F4_LANDSCAPE_PT.heightPt);
  assert.equal(fit35.fitsOnOnePage, true);
  assert.equal(fit35.overflowWarning, null);

  const overflow55 = computeF4LandscapeLayoutScale({ rowCount: 55 });
  assert.equal(overflow55.fitsOnOnePage, false);
  assert.ok(overflow55.overflowWarning);
});
