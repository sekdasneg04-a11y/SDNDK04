import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubjectTeacherRecap,
  detectDuplicateMeetings,
  getJakartaDayName,
  isValidISODate,
  validateSubjectMeetingRow,
  type SubjectTeacherMeetingRecord,
} from './subjectTeacherLogic';

test('getJakartaDayName computes accurate Indonesian weekday without timezone shift', () => {
  assert.equal(getJakartaDayName('2026-12-02'), 'Rabu');
  assert.equal(getJakartaDayName('2026-12-03'), 'Kamis');
  assert.equal(getJakartaDayName('2026-12-04'), 'Jumat');
  assert.equal(getJakartaDayName('2026-12-07'), 'Senin');
  assert.equal(isValidISODate('2026-02-30'), false);
  assert.equal(getJakartaDayName('2026-02-30'), '');
});

test('validateSubjectMeetingRow enforces valid date, day match, JP range, and substitute info', () => {
  const ok = validateSubjectMeetingRow({
    teacherId: 1,
    subjectId: 2,
    classId: 3,
    sessionDate: '2026-12-02',
    dayName: 'Rabu',
    teachingHour: '1',
    jpCount: 2,
    startTime: '07:00',
    endTime: '08:10',
    status: 'Hadir',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.errors.length, 0);

  const badDay = validateSubjectMeetingRow({
    teacherId: 1,
    subjectId: 2,
    classId: 3,
    sessionDate: '2026-12-02',
    dayName: 'Senin',
    teachingHour: '1',
    jpCount: 2,
    status: 'Hadir',
  });
  assert.equal(badDay.valid, false);
  assert.ok(badDay.errors.some((e) => e.includes('tidak sesuai tanggal')));

  const missingSub = validateSubjectMeetingRow({
    teacherId: 1,
    subjectId: 2,
    classId: 3,
    sessionDate: '2026-12-02',
    dayName: 'Rabu',
    teachingHour: '1',
    jpCount: 2,
    status: 'Digantikan Guru Lain',
  });
  assert.equal(missingSub.valid, false);
});

test('computeSubjectTeacherRecap separates meeting count from JP count and aggregates by class', () => {
  const baseMeta = {
    teacherId: 10,
    teacherName: 'Ahmad Fauzi, S.Pd.I',
    teacherNip: '198705122019031004',
    subjectId: 1,
    subjectName: 'Pendidikan Agama Islam',
    academicYearId: 1,
    semester: 'Ganjil' as const,
    month: 12,
    year: 2026,
    startTime: '07:00',
    endTime: '08:10',
    createdByUid: 'u1',
    createdByName: 'Admin',
    updatedByUid: 'u1',
    updatedByName: 'Admin',
    createdAt: '2026-12-02T08:00:00+07:00',
    updatedAt: '2026-12-02T08:00:00+07:00',
  };

  const meetings: SubjectTeacherMeetingRecord[] = [
    { ...baseMeta, id: 1, classId: 1, className: '1A', sessionDate: '2026-12-02', dayName: 'Rabu', teachingHour: '1', jpCount: 2, status: 'Hadir' },
    { ...baseMeta, id: 2, classId: 2, className: '1B', sessionDate: '2026-12-02', dayName: 'Rabu', teachingHour: '2', jpCount: 2, status: 'Hadir' },
    { ...baseMeta, id: 3, classId: 3, className: '2A', sessionDate: '2026-12-03', dayName: 'Kamis', teachingHour: '3', jpCount: 2, status: 'Hadir' },
    { ...baseMeta, id: 4, classId: 4, className: '3C', sessionDate: '2026-12-04', dayName: 'Jumat', teachingHour: '1', jpCount: 2, status: 'Izin', notes: 'Rapat KKG' },
    { ...baseMeta, id: 5, classId: 1, className: '1A', sessionDate: '2026-12-07', dayName: 'Senin', teachingHour: '4', jpCount: 3, status: 'Digantikan Guru Lain', substituteTeacherName: 'Siti Aminah, S.Pd' },
  ];

  const recap = computeSubjectTeacherRecap(meetings, { teacherId: 10, month: 12, year: 2026 });
  assert.equal(recap.summary.totalMeetings, 5);
  assert.equal(recap.summary.totalJp, 11);
  assert.equal(recap.summary.hadirCount, 3);
  assert.equal(recap.summary.izinCount, 1);
  assert.equal(recap.summary.substitutedCount, 1);
  assert.equal(recap.summary.executedMeetings, 4);
  assert.equal(recap.summary.uniqueClassCount, 4);

  const class1A = recap.byClass.find((c) => c.className === '1A');
  assert.ok(class1A);
  assert.equal(class1A.meetingCount, 2);
  assert.equal(class1A.totalJp, 5);
});

test('detectDuplicateMeetings flags potential duplicates without blocking save', () => {
  const existing: SubjectTeacherMeetingRecord[] = [
    {
      id: 1,
      teacherId: 10,
      teacherName: 'Guru PAI',
      teacherNip: null,
      subjectId: 1,
      subjectName: 'PAI',
      classId: 1,
      className: '1A',
      academicYearId: 1,
      semester: 'Ganjil',
      sessionDate: '2026-12-02',
      month: 12,
      year: 2026,
      dayName: 'Rabu',
      teachingHour: '1',
      jpCount: 2,
      startTime: '07:00',
      endTime: '08:10',
      status: 'Hadir',
      createdByUid: 'u1',
      createdByName: 'Admin',
      updatedByUid: 'u1',
      updatedByName: 'Admin',
      createdAt: '2026-12-02T08:00:00+07:00',
      updatedAt: '2026-12-02T08:00:00+07:00',
    },
  ];
  const warns = detectDuplicateMeetings(
    [{ teacherId: 10, subjectId: 1, classId: 1, sessionDate: '2026-12-02', teachingHour: '1' }],
    existing,
  );
  assert.equal(warns.length, 1);
});
