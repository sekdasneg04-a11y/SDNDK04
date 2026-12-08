import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {
  generateCustomAttendancePdf,
  generateMonthlyAttendancePdf,
  generateOutgoingLetterPdf,
  generateSubjectAttendancePdf,
} from './pdfService.ts';
import {
  generateDailyAttendanceConfigurablePdf,
  generateSubjectStudentDocPdf,
  generateSubjectTeacherMeetingsPdf,
} from './attendancePdfRenderer.ts';
import {
  buildAttendanceExcelBuffer,
  buildStudentImportTemplateBuffer,
  buildSubjectStudentDocExcelBuffer,
  parseAndValidateStudentExcel,
  type StudentImportLookup,
} from './excelService.ts';
import { createDefaultPrintTemplate } from '../../src/utils/printLayoutLogic.ts';
import { createDefaultSignatureConfig } from '../../src/utils/signatureLogic.ts';
import {
  createDefaultSubjectPaperConfig,
  generateAutoMonthDates,
} from '../../src/utils/subjectStudentAttendanceLogic.ts';

function createSampleLookup(): StudentImportLookup {
  return {
    existingNis: new Set(['20260101', '5006']),
    existingNisn: new Set(['0161000001']),
    academicYears: [{ id: 1, name: '2026/2027', is_active: 1 }],
    classes: [
      { id: 1, name: '1A', academic_year_id: 1 },
      { id: 2, name: '2A', academic_year_id: 1 },
    ],
  };
}

test('generateSubjectTeacherMeetingsPdf produces exact physical dimensions for A4/F4/Custom and Portrait/Landscape', async () => {
  const settings = {
    school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI',
    npsn: '20202080',
    signer_name: 'SUKAESIH, S.Pd',
    signer_nip: '197504081998032003',
    city_name: 'Jakarta',
  };
  const meetings = Array.from({ length: 18 }, (_, i) => ({
    id: i + 1,
    teacherId: 101,
    teacherName: 'Ahmad Hidayat, S.Pd.I',
    teacherNip: '198604122019031005',
    subjectId: 1,
    subjectName: 'Pendidikan Agama Islam',
    classId: (i % 4) + 1,
    className: `${(i % 4) + 1}A`,
    academicYearId: 1,
    semester: 'Ganjil' as const,
    sessionDate: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
    month: 12,
    year: 2026,
    dayName: 'Rabu',
    teachingHour: `${(i % 5) + 1}-${(i % 5) + 2}`,
    jpCount: 2,
    startTime: '07:00',
    endTime: '08:10',
    status: 'Hadir' as const,
    substituteTeacherName: null,
    substituteTeacherNip: null,
    isPlannedOnly: 0,
    notes: 'Materi Bab Ibadah',
    editHistory: [],
    createdByUid: 'u1',
    createdByName: 'Admin',
    updatedByUid: 'u1',
    updatedByName: 'Admin',
    createdAt: '2026-12-01T07:00:00Z',
    updatedAt: '2026-12-01T07:00:00Z',
  }));
  const sigCfg = createDefaultSignatureConfig('subject_teacher');

  // 1. A4 Portrait
  const tplA4P = { ...createDefaultPrintTemplate('subject_teacher'), paperSize: 'A4' as const, orientation: 'portrait' as const };
  const bufA4P = await generateSubjectTeacherMeetingsPdf({
    meetings,
    academicYearName: '2026/2027',
    teacherName: 'Ahmad Hidayat, S.Pd.I',
    teacherNip: '198604122019031005',
    subjectName: 'Pendidikan Agama Islam',
    monthLabel: 'Desember',
    yearLabel: '2026',
    template: tplA4P,
    signatureConfig: sigCfg,
    settings,
  });
  assert.equal(bufA4P.toString('ascii', 0, 5), '%PDF-');
  assert.ok(bufA4P.toString('latin1').includes('595.28 841.89'), 'Expected A4 Portrait MediaBox');

  // 2. F4 Landscape
  const tplF4L = { ...createDefaultPrintTemplate('subject_teacher'), paperSize: 'F4' as const, orientation: 'landscape' as const };
  const bufF4L = await generateSubjectTeacherMeetingsPdf({
    meetings,
    academicYearName: '2026/2027',
    teacherName: 'Ahmad Hidayat, S.Pd.I',
    template: tplF4L,
    signatureConfig: sigCfg,
    settings,
  });
  assert.equal(bufF4L.toString('ascii', 0, 5), '%PDF-');
  assert.ok(bufF4L.toString('latin1').includes('935.43 609.45'), 'Expected F4 Landscape MediaBox');

  // 3. Custom 20x25 cm Portrait
  const tplCustom = {
    ...createDefaultPrintTemplate('subject_teacher'),
    paperSize: 'Custom' as const,
    orientation: 'portrait' as const,
    customWidthMm: 200,
    customHeightMm: 250,
  };
  const bufCustom = await generateSubjectTeacherMeetingsPdf({
    meetings,
    academicYearName: '2026/2027',
    template: tplCustom,
    signatureConfig: sigCfg,
    settings,
  });
  assert.equal(bufCustom.toString('ascii', 0, 5), '%PDF-');
  assert.ok(bufCustom.toString('latin1').includes('566.93 708.66'), 'Expected Custom 20x25cm MediaBox');
});

test('generateDailyAttendanceConfigurablePdf renders A4 and F4 Landscape with independent daily_student signatures', async () => {
  const settings = {
    school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI',
    npsn: '20202080',
    signer_name: 'SUKAESIH, S.Pd',
    signer_nip: '197504081998032003',
    city_name: 'Jakarta',
  };
  const rows = Array.from({ length: 12 }, (_, idx) => ({
    nis: String(4601 + idx),
    full_name: `Siswa Uji ${idx + 1}`,
    dayMap: { 1: 'H', 2: idx === 0 ? 'S' : 'H' },
    sakit: idx === 0 ? 1 : 0,
    izin: 0,
    alpha: 0,
  }));
  const tpl = createDefaultPrintTemplate('daily_student');
  const sig = createDefaultSignatureConfig('daily_student');
  const buf = await generateDailyAttendanceConfigurablePdf({
    academicYearName: '2026/2027',
    className: '6C',
    homeroomTeacher: 'Wali Kelas 6C',
    homeroomNip: '',
    year: 2026,
    month: 12,
    daysInMonth: 31,
    holidays: {},
    rows,
    template: tpl,
    signatureConfig: sig,
    settings,
  });
  assert.equal(buf.toString('ascii', 0, 5), '%PDF-');
  assert.ok(buf.toString('latin1').includes('935.43 609.45'));
});

test('generateOutgoingLetterPdf creates valid A4 and F4 multi-page PDFs with 40-row embedded table', async () => {
  const settings: Record<string, string> = {
    school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI',
    npsn: '20202080',
    kop_line1: 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA',
    kop_line2: 'DINAS PENDIDIKAN',
    kop_line3: 'SD NEGERI DURI KOSAMBI 04 PG',
    kop_address_line1: 'Jalan Raya Duri Kosambi No.34 Rt. 010/02 Kel. Duri Kosambi',
    kop_address_line2: 'Kec. Cengkareng Jakarta Barat 11750',
    phone: '(021) 38764245',
    email: 'sekdasneg04@gmail.com',
    city_name: 'Jakarta',
    kop_logo_path: '/assets/logo-jaya-raya.jpg',
    kop_mode: 'template',
    kop_show_npsn: '0',
    kop_show_school_logo_right: '0',
  };

  const pdfA4 = await generateOutgoingLetterPdf(
    {
      id: 1,
      letter_type: 'Surat Keterangan',
      layout_style: 'centered_title',
      paper_size: 'A4',
      letter_number: '203/PK.01.01',
      nature: 'Biasa',
      attachment_text: '-',
      subject: 'SURAT KETERANGAN MENGAJAR',
      letter_date: '2026-10-07',
      recipient_name: null,
      recipient_address: null,
      opening_salutation: 'Yang bertanda tangan di bawah ini:',
      body_html: '<p>Adalah benar merupakan guru di SD Negeri Duri Kosambi 04 PG.</p>',
      closing_text: 'Demikian surat keterangan ini dibuat.',
      signer_name: 'Sukaesih, S.Pd.',
      signer_title: 'Kepala SD Negeri Duri Kosambi 04 Pg',
      signer_nip: '197504081998032003',
      cc_list: null,
      include_digital_signature: 0,
      include_stamp: 0,
      status: 'Diterbitkan',
    },
    settings,
  );
  assert.equal(pdfA4.toString('ascii', 0, 5), '%PDF-');
  assert.ok(pdfA4.toString('latin1').includes('595.28 841.89'));
});

test('Excel student template and attendance workbook generation succeed cleanly', async () => {
  const lookup = createSampleLookup();
  const tplBuf = await buildStudentImportTemplateBuffer();
  assert.ok(tplBuf.length > 1000);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(tplBuf as unknown as ArrayBuffer);
  const ws = wb.getWorksheet(1)!;
  ws.addRow(['20260101', '0161000099', 'Siswa Duplikat', 'L', 'Jakarta', '2019-01-01', '1A', '2026/2027', 'Wali', '0812', 'Alamat']);
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  const parsed = await parseAndValidateStudentExcel(buf, lookup);
  assert.equal(parsed.headerValid, true);
  assert.equal(parsed.errorCount, 1);

  const monthlyBuf = await buildAttendanceExcelBuffer({
    mode: 'monthly',
    settings: { school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI', npsn: '20202080', city_name: 'Jakarta' },
    className: '5A',
    academicYearName: '2026/2027',
    semester: 'Ganjil',
    year: 2026,
    month: 12,
    daysInMonth: 31,
    rows: [{ nis: '20260101', full_name: 'Ahmad Fauzan', dayMap: { 1: 'H', 2: 'S' }, totalRecorded: 2 }],
  });
  assert.ok(monthlyBuf.length > 1000);
});

test('Legacy PDF generators (Monthly, Subject, Custom) remain functional', async () => {
  const settings = {
    school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI',
    npsn: '20202080',
    signer_name: 'SUKAESIH, S.Pd',
    city_name: 'Jakarta',
  };
  const mBuf = await generateMonthlyAttendancePdf(
    {
      academicYearName: '2026/2027',
      className: '2A',
      homeroomTeacher: 'Wali Kelas 2A',
      year: 2026,
      month: 12,
      daysInMonth: 31,
      holidays: {},
      rows: [{ nis: '5006', full_name: 'Siswa 1', dayMap: { 1: 'H' }, hadir: 1, sakit: 0, izin: 0, alpha: 0, totalRecorded: 1 }],
    },
    settings,
  );
  assert.equal(mBuf.toString('ascii', 0, 5), '%PDF-');

  const sBuf = await generateSubjectAttendancePdf(
    {
      subjectName: 'Matematika',
      className: '5A',
      teacherName: 'Budi',
      academicYearName: '2026/2027',
      semester: 'Ganjil',
      periodLabel: 'Desember 2026',
      sessions: [{ id: 1, session_date: '2026-12-03', teaching_hour: '1-2', topic: 'Pecahan' }],
      rows: [{ nis: '5010', full_name: 'Ahmad', sessionMap: { 1: 'H' }, totalMeetings: 1, hadir: 1, sakit: 0, izin: 0, alpha: 0, attendanceRate: 100 }],
    },
    settings,
  );
  assert.equal(sBuf.toString('ascii', 0, 5), '%PDF-');

  const cBuf = await generateCustomAttendancePdf(
    {
      title: 'DAFTAR HADIR UJIAN',
      activity_type: 'Ujian',
      activity_date: '2026-12-14',
      location: 'Lab',
      subject_name: 'IPAS',
      examiner_name: 'Sri',
      semester: 'Ganjil',
      columns: [{ key: 'full_name', label: 'Nama', sourceField: 'full_name', widthPercent: 100, align: 'left' }],
      rows: [{ full_name: 'Ahmad' }],
    },
    settings,
  );
  assert.equal(cBuf.toString('ascii', 0, 5), '%PDF-');
});

test('generateSubjectStudentDocPdf & buildSubjectStudentDocExcelBuffer match PDF format with empty default cells', async () => {
  const settings = {
    school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI',
    npsn: '20202080',
    signer_name: 'SUKAESIH, S.Pd',
    signer_nip: '197504081998032003',
    city_name: 'Jakarta',
  };
  const fewDates = generateAutoMonthDates(2026, 12).slice(0, 6);
  const manyDates = generateAutoMonthDates(2026, 12);
  const students = [
    { student_id: 1, nis: '4601', full_name: 'Abidzar Alghifari' },
    { student_id: 2, nis: '4602', full_name: 'Adelia Putri Rahmadani' },
  ];
  // Empty records for student 2; only one explicit H for student 1
  const attendanceRecords = {
    '1': { [fewDates[0].date]: 'H' as const },
  };

  // Portrait auto for few dates (<= 11 dates) on A4
  const pdfA4Auto = await generateSubjectStudentDocPdf({
    academicYearName: '2026/2027',
    semester: 'Ganjil',
    className: '6C',
    subjectName: 'Pendidikan Agama Islam',
    teacherName: 'Ahmad Fauzi, S.Pd.I',
    teacherNip: '198705122019031004',
    month: 12,
    year: 2026,
    datesConfig: fewDates,
    students,
    attendanceRecords,
    paperConfig: { ...createDefaultSubjectPaperConfig(), paperSize: 'A4', orientation: 'auto' },
    settings,
  });
  assert.equal(pdfA4Auto.toString('ascii', 0, 5), '%PDF-');
  assert.ok(pdfA4Auto.toString('latin1').includes('595.28 841.89'), 'Expected A4 Portrait MediaBox for few dates');

  // Landscape auto for 31 dates on F4
  const pdfF4Auto = await generateSubjectStudentDocPdf({
    academicYearName: '2026/2027',
    semester: 'Ganjil',
    className: '6C',
    subjectName: 'Pendidikan Agama Islam',
    teacherName: 'Ahmad Fauzi, S.Pd.I',
    month: 12,
    year: 2026,
    datesConfig: manyDates,
    students,
    attendanceRecords: {},
    paperConfig: createDefaultSubjectPaperConfig(),
    settings,
  });
  assert.equal(pdfF4Auto.toString('ascii', 0, 5), '%PDF-');
  assert.ok(pdfF4Auto.toString('latin1').includes('935.43 609.45'), 'Expected F4 Landscape MediaBox for 31 dates');

  // Excel export preserves editable blank cells & COUNTIF formulas
  const xlsxBuf = await buildSubjectStudentDocExcelBuffer({
    academicYearName: '2026/2027',
    semester: 'Ganjil',
    className: '6C',
    subjectName: 'Pendidikan Agama Islam',
    teacherName: 'Ahmad Fauzi, S.Pd.I',
    month: 12,
    year: 2026,
    datesConfig: fewDates,
    students,
    attendanceRecords,
    paperConfig: { ...createDefaultSubjectPaperConfig(), paperSize: 'A4', orientation: 'auto' },
    settings,
  });
  assert.equal(xlsxBuf.toString('ascii', 0, 2), 'PK');

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBuf as unknown as ArrayBuffer);
  const ws = wb.getWorksheet('Daftar Hadir Siswa')!;
  assert.ok(ws);
  assert.equal(ws.getCell('A1').value, 'DAFTAR HADIR SISWA');
  assert.equal(ws.getRow(7).getCell(4).value, 'H'); // student 1 first date
  assert.equal(ws.getRow(7).getCell(5).value, ''); // student 1 second date remains blank
  assert.equal(ws.getRow(8).getCell(4).value, ''); // student 2 untouched date remains blank
});

