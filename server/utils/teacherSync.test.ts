import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapUserRoleToTeacherCategory,
  mergeUniqueNumbers,
  normalizePersonName,
  shouldSyncUserToTeacherStaff,
} from './teacherSync';

test('mapUserRoleToTeacherCategory maps user roles and positions to Data Guru categories', () => {
  assert.equal(mapUserRoleToTeacherCategory('guru', 'WALI KELAS 6A', [11], []), 'guru_kelas');
  assert.equal(mapUserRoleToTeacherCategory('guru_mapel', 'Guru PJOK', [], [2]), 'guru_mapel');
  assert.equal(mapUserRoleToTeacherCategory('kepala_sekolah', 'Kepala Sekolah', [], []), 'kepala_sekolah');
  assert.equal(mapUserRoleToTeacherCategory('staf', 'Tenaga Administrasi', [], []), 'tendik');
  assert.equal(mapUserRoleToTeacherCategory('admin', 'Operator Sekolah', [], []), null);
  assert.equal(mapUserRoleToTeacherCategory('admin', 'Wali Kelas 1A', [1], []), 'guru_kelas');
});

test('shouldSyncUserToTeacherStaff identifies teacher and staff accounts accurately', () => {
  assert.equal(
    shouldSyncUserToTeacherStaff({
      roleCode: 'guru',
      position: 'WALI KELAS 1A',
      assignedClassIds: [1],
      assignedSubjectIds: [],
    }),
    true,
  );
  assert.equal(
    shouldSyncUserToTeacherStaff({
      roleCode: 'admin',
      position: 'Operator Sekolah',
      assignedClassIds: [],
      assignedSubjectIds: [],
    }),
    false,
  );
});

test('mergeUniqueNumbers deduplicates class IDs for multi-class teachers like Tuti Handayani', () => {
  assert.deepEqual(mergeUniqueNumbers([3], [4, 3]), [3, 4]);
  assert.equal(normalizePersonName('  Tuti   Handayani  '), 'tuti handayani');
});
