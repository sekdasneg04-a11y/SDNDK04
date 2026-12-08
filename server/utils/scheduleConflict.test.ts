import assert from 'node:assert/strict';
import test from 'node:test';
import { findScheduleConflicts, resolveSessionStudentIds } from './scheduleConflict.ts';

test('findScheduleConflicts detects overlapping periods and times for teacher & class', () => {
  const existing = [
    {
      id: 10,
      teacherId: 1,
      classId: 2,
      subjectId: 3,
      academicYearId: 1,
      semester: 'Ganjil',
      dayOfWeek: 'Senin',
      startPeriod: 1,
      endPeriod: 2,
      startTime: '07:00',
      endTime: '08:10',
      teacherName: 'Pak Budi',
      className: '1A',
      subjectName: 'PJOK',
    },
  ];

  // Same teacher, different class, overlapping time -> teacher_conflict
  const c1 = findScheduleConflicts(
    {
      teacherId: 1,
      classId: 3,
      subjectId: 3,
      academicYearId: 1,
      semester: 'Ganjil',
      dayOfWeek: 'Senin',
      startPeriod: 2,
      endPeriod: 3,
      startTime: '07:35',
      endTime: '08:45',
    },
    existing,
  );
  assert.equal(c1.length, 1);
  assert.equal(c1[0].type, 'teacher_conflict');

  // Different teacher, same class, overlapping time -> class_conflict
  const c2 = findScheduleConflicts(
    {
      teacherId: 9,
      classId: 2,
      subjectId: 4,
      academicYearId: 1,
      semester: 'Ganjil',
      dayOfWeek: 'Senin',
      startPeriod: 1,
      endPeriod: 2,
      startTime: '07:00',
      endTime: '08:10',
    },
    existing,
  );
  assert.equal(c2.length, 1);
  assert.equal(c2[0].type, 'class_conflict');

  // Non-overlapping time -> no conflict
  const c3 = findScheduleConflicts(
    {
      teacherId: 1,
      classId: 3,
      subjectId: 3,
      academicYearId: 1,
      semester: 'Ganjil',
      dayOfWeek: 'Senin',
      startPeriod: 3,
      endPeriod: 4,
      startTime: '08:30',
      endTime: '09:40',
    },
    existing,
  );
  assert.equal(c3.length, 0);
});

test('resolveSessionStudentIds keeps saved snapshot roster intact after student class change', () => {
  // Unsaved session uses live active class students + recorded
  const unsaved = resolveSessionStudentIds({
    savedSnapshotIds: null,
    activeClassStudentIds: [101, 102, 104],
    recordedStudentIds: [],
  });
  assert.deepEqual(unsaved, [101, 102, 104]);

  // Saved session retains snapshot [101, 102, 103] even though student 103 transferred out and 104 transferred in
  const saved = resolveSessionStudentIds({
    savedSnapshotIds: [101, 102, 103],
    activeClassStudentIds: [101, 102, 104],
    recordedStudentIds: [103],
  });
  assert.deepEqual(saved, [101, 102, 103]);
});
