import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateSuspensionSummary,
  formatIndonesianDateWithDay,
  getIndonesianWeekdayName,
} from './suspensionCalculations.ts';

test('getIndonesianWeekdayName and date formatting', () => {
  assert.equal(getIndonesianWeekdayName('2026-11-30'), 'Senin');
  assert.equal(getIndonesianWeekdayName('2026-12-04'), 'Jumat');
  assert.equal(formatIndonesianDateWithDay('2026-11-30'), 'Senin, 30 November 2026');
});

test('calculateSuspensionSummary counts calendar vs effective school days excluding weekends & holidays', () => {
  // Thu 2026-12-03 .. Mon 2026-12-07 => 5 calendar days (Thu, Fri, Sat, Sun, Mon)
  // With Fri 2026-12-04 marked as school holiday -> Thu & Mon = 2 effective school days
  const res = calculateSuspensionSummary({
    startDate: '2026-12-03',
    endDate: '2026-12-07',
    holidays: [
      {
        id: 1,
        title: 'Libur Khusus',
        startDate: '2026-12-04',
        endDate: '2026-12-04',
        holidayType: 'Libur Nasional',
        scope: 'all',
        classIds: [],
      },
    ],
  });
  assert.equal(res.valid, true);
  assert.equal(res.calendarDays, 5);
  assert.equal(res.effectiveSchoolDays, 2);
  assert.equal(res.suggestedReturnDate, '2026-12-08');
  assert.equal(res.warnings.length, 0);
});

test('calculateSuspensionSummary rejects invalid ranges and warns on weekend return date', () => {
  const invalidRange = calculateSuspensionSummary({
    startDate: '2026-12-10',
    endDate: '2026-12-05',
  });
  assert.equal(invalidRange.valid, false);

  const weekendWarn = calculateSuspensionSummary({
    startDate: '2026-12-03',
    endDate: '2026-12-04',
    returnDate: '2026-12-05', // Saturday
  });
  assert.equal(weekendWarn.valid, true);
  assert.ok(weekendWarn.warnings.some((w) => w.includes('akhir pekan')));
});
