import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultSignatureConfig, resolveSignatureBlocks } from './signatureLogic';

test('resolveSignatureBlocks supports auto, manual, custom modes and left/right swapping without mutating master data', () => {
  const master = {
    schoolHeadmasterName: 'SUKAESIH, S.Pd',
    schoolHeadmasterNip: '197504081998032003',
    teacherName: 'Ahmad Fauzi, S.Pd.I',
    teacherNip: '',
    cityName: 'Jakarta',
    dateLabel: '31 Desember 2026',
  };

  const autoCfg = createDefaultSignatureConfig('subject_teacher');
  const autoRes = resolveSignatureBlocks(autoCfg, master);
  assert.equal(autoRes.leftBlock.role, 'headmaster');
  assert.equal(autoRes.leftBlock.name, 'SUKAESIH, S.Pd');
  assert.equal(autoRes.rightBlock.role, 'teacher');
  assert.equal(autoRes.rightBlock.name, 'Ahmad Fauzi, S.Pd.I');
  // Never fabricates a fake NIP when missing
  assert.equal(autoRes.rightBlock.nipLine, 'NIP. ............................');

  const manualSwapped = resolveSignatureBlocks(
    {
      ...autoCfg,
      mode: 'manual',
      headmasterPosition: 'right',
      teacherPosition: 'left',
      headmasterName: 'Kepala Sekolah Plt',
      teacherName: 'Guru Mapel Manual',
      teacherNip: '198801012020121001',
    },
    master,
  );
  assert.equal(manualSwapped.leftBlock.role, 'teacher');
  assert.equal(manualSwapped.leftBlock.name, 'Guru Mapel Manual');
  assert.equal(manualSwapped.rightBlock.role, 'headmaster');
  assert.equal(manualSwapped.rightBlock.name, 'Kepala Sekolah Plt');
  // Master data remains untouched
  assert.equal(master.schoolHeadmasterName, 'SUKAESIH, S.Pd');

  const customHidden = resolveSignatureBlocks(
    {
      ...autoCfg,
      mode: 'custom',
      showHeadmasterNip: false,
      showSchoolStamp: false,
      showTeacherSignature: false,
    },
    master,
  );
  assert.equal(customHidden.leftBlock.showNip, false);
  assert.equal(customHidden.leftBlock.showStampImg, false);
  assert.equal(customHidden.rightBlock.showSignatureImg, false);
});
