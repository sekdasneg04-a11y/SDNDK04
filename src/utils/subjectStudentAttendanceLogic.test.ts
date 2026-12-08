import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addDateColumnPreservingRecords,
  clearAttendanceForDate,
  computeStudentAttendanceRecap,
  createDefaultSubjectPaperConfig,
  findDuplicateSubjectDoc,
  formatMonthsSpanLabel,
  formatRomanClassLabel,
  generateAutoMonthDates,
  generateMonthlyMeetingDates,
  markAllPresentForActiveDates,
  markAllPresentForDate,
  mergeMonthDatesIntoConfig,
  moveDateColumn,
  removeDateColumnPreservingRecords,
  resolveSubjectStudentLayout,
  setStudentAttendanceMark,
  type SubjectAttendanceDocRecord,
} from './subjectStudentAttendanceLogic.ts';

describe('Subject-Teacher Student Attendance Logic', () => {
  it('generates calendar dates for Otomatis mode and keeps attendance empty by default', () => {
    const colsFeb2026 = generateAutoMonthDates(2026, 2);
    assert.equal(colsFeb2026.length, 28);
    assert.equal(colsFeb2026[0].date, '2026-02-01');
    assert.equal(colsFeb2026[27].date, '2026-02-28');

    const emptyRecap = computeStudentAttendanceRecap(undefined, colsFeb2026);
    assert.equal(emptyRecap.hadir, 0);
    assert.equal(emptyRecap.sakit, 0);
    assert.equal(emptyRecap.izin, 0);
    assert.equal(emptyRecap.alpha, 0);
    assert.equal(emptyRecap.filledCount, 0);
  });

  it('preserves existing student attendance marks when Custom dates are added, removed, or reordered', () => {
    let cols = generateAutoMonthDates(2026, 12).slice(0, 3); // Dec 1, 2, 3
    let records: Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>> = {};
    records = setStudentAttendanceMark(records, 101, '2026-12-01', 'H');
    records = setStudentAttendanceMark(records, 101, '2026-12-02', 'S');
    records = setStudentAttendanceMark(records, 101, '2026-12-03', 'A');

    // Remove Dec 2 from active columns -> underlying record for Dec 2 MUST remain intact
    cols = removeDateColumnPreservingRecords(cols, '2026-12-02');
    assert.equal(cols.length, 2);
    assert.equal(records['101']['2026-12-02'], 'S');

    // Recap reflects only active columns
    const activeRecap = computeStudentAttendanceRecap(records['101'], cols);
    assert.equal(activeRecap.hadir, 1);
    assert.equal(activeRecap.sakit, 0);
    assert.equal(activeRecap.alpha, 1);

    // Re-add Dec 2 -> saved status S is immediately restored!
    cols = addDateColumnPreservingRecords(cols, '2026-12-02', { sortChronological: true });
    assert.equal(cols.length, 3);
    const restoredRecap = computeStudentAttendanceRecap(records['101'], cols);
    assert.equal(restoredRecap.hadir, 1);
    assert.equal(restoredRecap.sakit, 1);
    assert.equal(restoredRecap.alpha, 1);

    // Reorder columns
    const moved = moveDateColumn(cols, 0, 1);
    assert.equal(moved[0].date, '2026-12-02');
    assert.equal(moved[1].date, '2026-12-01');
  });

  it('allows clearing a status back to blank without pre-filling H', () => {
    let records: Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>> = {};
    records = setStudentAttendanceMark(records, 5, '2026-12-05', 'I');
    assert.equal(records['5']['2026-12-05'], 'I');
    records = setStudentAttendanceMark(records, 5, '2026-12-05', null);
    assert.equal(records['5']['2026-12-05'], undefined);
  });

  it('auto-selects Portrait for few dates and Landscape for many dates, keeping table inside paper bounds', () => {
    const cfg = createDefaultSubjectPaperConfig(); // paperSize: F4, orientation: auto
    const fewLayout = resolveSubjectStudentLayout(cfg, 6, 28);
    assert.equal(fewLayout.effectiveOrientation, 'portrait');
    const fewTotalWidth =
      fewLayout.colNoPt +
      fewLayout.colNisPt +
      fewLayout.colNamePt +
      fewLayout.dateColPt * 6 +
      fewLayout.sumColPt * 4;
    assert.ok(Math.abs(fewTotalWidth - fewLayout.contentWidthPt) < 1);

    const manyLayout = resolveSubjectStudentLayout(cfg, 31, 30);
    assert.equal(manyLayout.effectiveOrientation, 'landscape');
    const manyTotalWidth =
      manyLayout.colNoPt +
      manyLayout.colNisPt +
      manyLayout.colNamePt +
      manyLayout.dateColPt * 31 +
      manyLayout.sumColPt * 4;
    assert.ok(Math.abs(manyTotalWidth - manyLayout.contentWidthPt) < 1);
    assert.ok(manyLayout.colNamePt >= 110);
  });

  it('detects duplicate subject attendance documents accurately and formats Roman class labels', () => {
    assert.equal(formatRomanClassLabel('6D'), 'VI D');
    assert.equal(formatRomanClassLabel('1A'), 'I A');

    const docs: SubjectAttendanceDocRecord[] = [
      {
        id: 10,
        ownerUid: 'u1',
        teacherId: 2,
        teacherName: 'Ahmad Fauzi',
        teacherNip: '1987',
        subjectId: 1,
        subjectCode: 'PAI',
        subjectName: 'PAI',
        classId: 24,
        className: '6D',
        academicYearId: 1,
        academicYearName: '2026/2027',
        semester: 'Ganjil',
        month: 12,
        year: 2026,
        title: 'PAI 6D Des 2026',
        dateMode: 'auto',
        datesConfig: [],
        attendanceRecords: {},
        paperConfig: createDefaultSubjectPaperConfig(),
        notes: null,
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    ];
    assert.ok(
      findDuplicateSubjectDoc(
        { teacherId: 2, subjectId: 1, classId: 24, month: 12, year: 2026, academicYearId: 1 },
        docs,
      ),
    );
    assert.equal(
      findDuplicateSubjectDoc(
        { id: 10, teacherId: 2, subjectId: 1, classId: 24, month: 12, year: 2026, academicYearId: 1 },
        docs,
      ),
      undefined,
    );
  });

  it('marks all students present (H) automatically for a single date or all active dates while preserving existing S/I/A', () => {
    const cols = generateAutoMonthDates(2026, 12).slice(0, 3); // Dec 1, 2, 3
    const studentIds = [101, 102, 103];
    let records: Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>> = {};
    // Student 102 has S on Dec 1; Student 103 has A on Dec 2
    records = setStudentAttendanceMark(records, 102, '2026-12-01', 'S');
    records = setStudentAttendanceMark(records, 103, '2026-12-02', 'A');

    // Single date fill on Dec 1 -> 101 and 103 become H, 102 stays S, Dec 2 & Dec 3 untouched
    const singleRes = markAllPresentForDate(records, studentIds, '2026-12-01', { onlyEmpty: true });
    assert.equal(singleRes.filledCount, 2);
    assert.equal(singleRes.records['101']['2026-12-01'], 'H');
    assert.equal(singleRes.records['102']['2026-12-01'], 'S');
    assert.equal(singleRes.records['103']['2026-12-01'], 'H');
    assert.equal(singleRes.records['101']['2026-12-02'], undefined);

    // Bulk fill across all active dates -> fills remaining 5 empty cells, preserves S & A
    const allRes = markAllPresentForActiveDates(singleRes.records, studentIds, cols, { onlyEmpty: true });
    assert.equal(allRes.filledCount, 5);
    assert.equal(allRes.records['102']['2026-12-01'], 'S');
    assert.equal(allRes.records['103']['2026-12-02'], 'A');
    assert.equal(allRes.records['101']['2026-12-03'], 'H');
    assert.equal(allRes.records['102']['2026-12-03'], 'H');
    assert.equal(allRes.records['103']['2026-12-03'], 'H');

    // Re-running when full returns 0 changes
    const noopRes = markAllPresentForActiveDates(allRes.records, studentIds, cols, { onlyEmpty: true });
    assert.equal(noopRes.filledCount, 0);
  });

  it('generates 4 meetings per month or custom counts and merges additional months cleanly', () => {
    // December 2026 Mondays: Dec 7, 14, 21, 28
    const dec4 = generateMonthlyMeetingDates(2026, 12, { weekday: 1, count: 4 });
    assert.equal(dec4.length, 4);
    assert.deepEqual(
      dec4.map((c) => c.date),
      ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'],
    );
    assert.equal(formatMonthsSpanLabel(dec4, 12, 2026), 'DESEMBER 2026');

    // Custom 6 meetings in January 2027
    const jan6 = generateMonthlyMeetingDates(2027, 1, { weekday: 1, count: 6 });
    assert.equal(jan6.length, 6);

    // Append January meetings onto December meetings -> mixed month/year labels & header span
    const merged = mergeMonthDatesIntoConfig(dec4, jan6, 'append', 2027, 1);
    assert.equal(merged.length, 10);
    assert.equal(merged[0].label, '7/12');
    assert.equal(merged[4].label.endsWith('/1'), true);
    assert.equal(formatMonthsSpanLabel(merged, 12, 2026), 'DESEMBER 2026 - JANUARI 2027');
  });

  it('sets all students Hadir on a specific date and resets/clears only that specific date cleanly', () => {
    const studentIds = [101, 102, 103];
    let records: Record<string, Record<string, 'H' | 'S' | 'I' | 'A'>> = {};
    records = setStudentAttendanceMark(records, 102, '2026-12-07', 'S');
    records = setStudentAttendanceMark(records, 101, '2026-12-14', 'H');

    // Mark ALL students Hadir on 2026-12-07 (including overwriting empty/existing for that date)
    const filled = markAllPresentForDate(records, studentIds, '2026-12-07', { onlyEmpty: false });
    assert.equal(filled.filledCount, 3);
    assert.equal(filled.records['101']['2026-12-07'], 'H');
    assert.equal(filled.records['102']['2026-12-07'], 'H');
    assert.equal(filled.records['103']['2026-12-07'], 'H');
    assert.equal(filled.records['101']['2026-12-14'], 'H');

    // Clear/Reset ONLY 2026-12-07 -> 2026-12-07 becomes empty, 2026-12-14 stays H
    const cleared = clearAttendanceForDate(filled.records, studentIds, '2026-12-07');
    assert.equal(cleared.clearedCount, 3);
    assert.equal(cleared.records['101']['2026-12-07'], undefined);
    assert.equal(cleared.records['102']['2026-12-07'], undefined);
    assert.equal(cleared.records['103']['2026-12-07'], undefined);
    assert.equal(cleared.records['101']['2026-12-14'], 'H');
  });
});
