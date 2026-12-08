import test from 'node:test';
import assert from 'node:assert/strict';
import AdmZip from 'adm-zip';
import { parseBackupBuffer, parseNumberArrayField } from './backupImporter';

test('parseNumberArrayField parses JSON arrays, arrays, and comma strings safely', () => {
  assert.deepEqual(parseNumberArrayField('[11, 12]'), [11, 12]);
  assert.deepEqual(parseNumberArrayField([3, '4']), [3, 4]);
  assert.deepEqual(parseNumberArrayField('[]'), []);
  assert.deepEqual(parseNumberArrayField(null), []);
});

test('parseBackupBuffer parses cloudsql-json-v3 ZIP archives with uploads', () => {
  const zip = new AdmZip();
  zip.addFile(
    'manifest.json',
    Buffer.from(
      JSON.stringify({
        app: 'SD NEGERI DURI KOSAMBI 04 PAGI',
        npsn: '20102080',
        format: 'cloudsql-json-v3',
        created_at: '2026-12-07 23:09:51',
      }),
    ),
  );
  zip.addFile(
    'database/cloudsql_backup.json',
    Buffer.from(
      JSON.stringify({
        schoolSettings: [{ settingKey: 'school_name', settingValue: 'SD NEGERI DURI KOSAMBI 04 PAGI' }],
        users: [{ id: 1, username: 'admin', fullName: 'Admin', roleId: 1 }],
        students: [{ id: 1, nis: '5001', fullName: 'Siswa Uji' }],
      }),
    ),
  );
  zip.addFile('uploads/school/logo.png', Buffer.from('fakepngbytes'));

  const parsed = parseBackupBuffer(zip.toBuffer());
  assert.equal(parsed.format, 'cloudsql-json-v3');
  assert.equal(parsed.manifest.npsn, '20102080');
  assert.equal(parsed.v3Data?.users?.length, 1);
  assert.equal(parsed.uploadedFiles.has('uploads/school/logo.png'), true);
});
