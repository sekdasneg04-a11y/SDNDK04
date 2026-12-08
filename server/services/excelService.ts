import ExcelJS from 'exceljs';
import {
  calculateAttendanceSummary,
  formatIndonesianMonthYear,
  formatRomanClassName,
  formatTanggalIndonesia,
  validateNisNisn,
  type AttendanceStatus,
} from '../utils/domain.ts';
import {
  formatIndonesianDecimal,
  parseLegerScoreInput,
  type LegerSubjectConfig,
} from '../utils/legerCalculations.ts';
import {
  formatMonthsSpanLabel,
  formatRomanClassLabel,
  INDONESIAN_MONTH_NAMES,
  resolveSubjectStudentLayout,
  type AttendanceMark,
  type SubjectAttendanceDateColumn,
  type SubjectAttendancePaperConfig,
} from '../../src/utils/subjectStudentAttendanceLogic.ts';

export interface StudentImportLookup {
  existingNis: Set<string>;
  existingNisn: Set<string>;
  academicYears: Array<{ id: number; name: string; is_active: number }>;
  classes: Array<{ id: number; name: string; academic_year_id: number }>;
}

export async function buildStudentImportTemplateBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Template Data Siswa');

  ws.columns = [
    { header: 'NIS', key: 'nis', width: 16 },
    { header: 'NISN', key: 'nisn', width: 16 },
    { header: 'Nama Lengkap', key: 'full_name', width: 30 },
    { header: 'Jenis Kelamin (L/P)', key: 'gender', width: 20 },
    { header: 'Tempat Lahir', key: 'birth_place', width: 18 },
    { header: 'Tanggal Lahir (YYYY-MM-DD)', key: 'birth_date', width: 26 },
    { header: 'Kelas', key: 'class_name', width: 12 },
    { header: 'Tahun Ajaran', key: 'academic_year', width: 16 },
    { header: 'Nama Orang Tua/Wali', key: 'parent_name', width: 24 },
    { header: 'No HP Orang Tua/Wali', key: 'parent_phone', width: 20 },
    { header: 'Alamat', key: 'address', width: 32 },
  ];

  ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };

  ws.addRow({
    nis: '20269901',
    nisn: '0169990001',
    full_name: '[Contoh] Raka Pratama',
    gender: 'L',
    birth_place: 'Jakarta',
    birth_date: '2019-05-10',
    class_name: '1A',
    academic_year: '2026/2027',
    parent_name: 'Hendrik Pratama',
    parent_phone: '081234567890',
    address: 'Jl. Raya Duri Kosambi No. 10',
  });

  const info = wb.addWorksheet('Petunjuk Pengisian');
  info.addRow(['PETUNJUK IMPOR DATA SISWA - SD NEGERI DURI KOSAMBI 04 PAGI (NPSN: 20202080)']);
  info.addRow(['1. Jangan mengubah nama kolom pada baris pertama sheet Template Data Siswa.']);
  info.addRow(['2. NIS wajib diisi dan unik. NISN harus 10 digit angka jika diisi.']);
  info.addRow(['3. Jenis Kelamin wajib diisi L (Laki-laki) atau P (Perempuan).']);
  info.addRow(['4. Kelas diisi sesuai nama kelas yang terdaftar (contoh: 1A, 1B, 2A, dst.).']);
  info.addRow(['5. Hapus baris contoh sebelum mengimpor data siswa sebenarnya.']);

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export interface ParsedStudentRow {
  rowNumber: number;
  nis: string;
  nisn: string;
  full_name: string;
  gender: 'L' | 'P';
  birth_place: string;
  birth_date: string;
  class_name: string;
  class_id: number | null;
  will_create_class?: boolean;
  academic_year: string;
  academic_year_id: number | null;
  parent_name: string;
  parent_phone: string;
  address: string;
  valid: boolean;
  errors: string[];
}

function extractExcelCellValue(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray((val as { richText?: Array<{ text?: string }> }).richText)) {
      return (val as { richText: Array<{ text?: string }> }).richText.map((part) => part.text ?? '').join('').trim();
    }
    if ('result' in val) {
      return extractExcelCellValue((val as { result: ExcelJS.CellValue }).result);
    }
    if ('text' in val) {
      return String((val as { text: unknown }).text ?? '').trim();
    }
  }
  return String(val).trim();
}

function normalizeBirthDate(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${month}-${day}`;
  }
  return s;
}

export async function parseAndValidateStudentExcel(
  buffer: Buffer,
  lookup: StudentImportLookup,
): Promise<{
  headerValid: boolean;
  headerError?: string;
  rows: ParsedStudentRow[];
  validCount: number;
  errorCount: number;
}> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return {
      headerValid: false,
      headerError: 'File tidak dapat dibaca sebagai Excel (.xlsx). Jika Anda mengunduh template, pastikan menyimpannya dalam format .xlsx.',
      rows: [],
      validCount: 0,
      errorCount: 0,
    };
  }
  if (wb.worksheets.length === 0) {
    return { headerValid: false, headerError: 'File Excel tidak memiliki sheet.', rows: [], validCount: 0, errorCount: 0 };
  }

  let ws = wb.worksheets[0];
  for (const sheet of wb.worksheets) {
    const r1 = sheet.getRow(1);
    const labels: string[] = [];
    r1.eachCell((cell) => {
      labels.push(extractExcelCellValue(cell.value).toLowerCase());
    });
    if (labels.some((l) => l === 'nis' || l.includes('nis')) && labels.some((l) => l.includes('nama'))) {
      ws = sheet;
      break;
    }
  }

  const headerRow = ws.getRow(1);
  const headerMap = new Map<string, number>();
  headerRow.eachCell((cell, colNumber) => {
    const label = extractExcelCellValue(cell.value).toLowerCase();
    if (label) headerMap.set(label, colNumber);
  });

  const findCol = (candidates: string[]): number | undefined => {
    for (const c of candidates) {
      if (headerMap.has(c)) return headerMap.get(c);
    }
    for (const [k, v] of headerMap.entries()) {
      if (candidates.some((c) => k.includes(c))) return v;
    }
    return undefined;
  };

  const colNis = findCol(['nis']);
  const colNisn = findCol(['nisn']);
  const colName = findCol(['nama lengkap', 'nama siswa', 'nama']);
  const colGender = findCol(['jenis kelamin', 'jk', 'gender']);
  const colBirthPlace = findCol(['tempat lahir']);
  const colBirthDate = findCol(['tanggal lahir']);
  const colClass = findCol(['kelas']);
  const colAy = findCol(['tahun ajaran']);
  const colParent = findCol(['nama orang tua', 'wali', 'orang tua']);
  const colPhone = findCol(['no hp', 'telepon', 'hp']);
  const colAddress = findCol(['alamat']);

  if (!colNis || !colName || !colGender) {
    return {
      headerValid: false,
      headerError: 'Kolom wajib tidak lengkap. Pastikan kolom NIS, Nama Lengkap, dan Jenis Kelamin (L/P) tersedia pada baris pertama.',
      rows: [],
      validCount: 0,
      errorCount: 0,
    };
  }

  const { existingNis, existingNisn, academicYears, classes } = lookup;
  const activeAy = academicYears.find((a) => a.is_active === 1) ?? academicYears[0];

  const seenNisInFile = new Set<string>();
  const seenNisnInFile = new Set<string>();
  const parsedRows: ParsedStudentRow[] = [];

  const cellText = (row: ExcelJS.Row, col?: number): string => {
    if (!col) return '';
    return extractExcelCellValue(row.getCell(col).value);
  };

  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const nis = cellText(row, colNis);
    const rawNisnVal = colNisn ? row.getCell(colNisn).value : null;
    let nisn = cellText(row, colNisn);
    // Recover leading zero if Excel stored a 10-digit NISN starting with 0 as a 9-digit integer
    if (typeof rawNisnVal === 'number' && /^\d{9}$/.test(nisn)) {
      nisn = `0${nisn}`;
    }
    const fullName = cellText(row, colName);
    if (!nis && !nisn && !fullName) continue;

    const errors: string[] = [];
    const genderRaw = cellText(row, colGender).toUpperCase();
    const gender: 'L' | 'P' = genderRaw.startsWith('P') ? 'P' : 'L';
    if (!genderRaw || (!genderRaw.startsWith('L') && !genderRaw.startsWith('P'))) {
      errors.push('Jenis kelamin harus L atau P.');
    }

    const nisCheck = validateNisNisn(nis, nisn);
    if (!nisCheck.valid && nisCheck.error) errors.push(nisCheck.error);
    if (!fullName) errors.push('Nama lengkap wajib diisi.');

    if (nis && existingNis.has(nis.toLowerCase())) errors.push(`NIS ${nis} sudah terdaftar di database.`);
    if (nis && seenNisInFile.has(nis.toLowerCase())) errors.push(`NIS ${nis} duplikat di dalam file Excel.`);
    if (nisn && existingNisn.has(nisn)) errors.push(`NISN ${nisn} sudah terdaftar di database.`);
    if (nisn && seenNisnInFile.has(nisn)) errors.push(`NISN ${nisn} duplikat di dalam file Excel.`);

    if (nis) seenNisInFile.add(nis.toLowerCase());
    if (nisn) seenNisnInFile.add(nisn);

    const ayText = cellText(row, colAy);
    const matchedAy = ayText
      ? academicYears.find((a) => a.name.toLowerCase() === ayText.toLowerCase())
      : activeAy;
    if (ayText && !matchedAy) {
      errors.push(`Tahun ajaran "${ayText}" tidak ditemukan.`);
    }

    const classText = cellText(row, colClass);
    const matchedClass = classText
      ? classes.find(
          (c) =>
            c.name.toLowerCase() === classText.toLowerCase() &&
            (!matchedAy || c.academic_year_id === matchedAy.id),
        )
      : undefined;
    const willCreateClass = Boolean(classText && !matchedClass && matchedAy);

    parsedRows.push({
      rowNumber: r,
      nis,
      nisn,
      full_name: fullName,
      gender,
      birth_place: cellText(row, colBirthPlace),
      birth_date: normalizeBirthDate(cellText(row, colBirthDate)),
      class_name: matchedClass?.name ?? classText,
      class_id: matchedClass?.id ?? null,
      will_create_class: willCreateClass,
      academic_year: matchedAy?.name ?? ayText,
      academic_year_id: matchedAy?.id ?? null,
      parent_name: cellText(row, colParent),
      parent_phone: cellText(row, colPhone),
      address: cellText(row, colAddress),
      valid: errors.length === 0,
      errors,
    });
  }

  return {
    headerValid: true,
    rows: parsedRows,
    validCount: parsedRows.filter((r) => r.valid).length,
    errorCount: parsedRows.filter((r) => !r.valid).length,
  };
}

export async function buildStudentsExportBuffer(
  students: Array<{
    nis: string;
    nisn: string | null;
    full_name: string;
    gender: string;
    birth_place: string | null;
    birth_date: string | null;
    class_name: string | null;
    academic_year_name: string | null;
    parent_name: string | null;
    parent_phone: string | null;
    address: string | null;
    status: string;
  }>,
  settings: Record<string, string>,
  filterLabel: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Data Siswa');

  ws.mergeCells('A1:L1');
  ws.getCell('A1').value = `DATA SISWA - ${settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI'}`;
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells('A2:L2');
  ws.getCell('A2').value = `NPSN: ${settings.npsn || '20202080'} · Filter: ${filterLabel}`;
  ws.getCell('A2').font = { size: 10 };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  ws.addRow([]);
  const headers = [
    'No', 'NIS', 'NISN', 'Nama Lengkap', 'L/P', 'Tempat Lahir', 'Tanggal Lahir',
    'Kelas', 'Tahun Ajaran', 'Orang Tua/Wali', 'No. HP', 'Status',
  ];
  const headerRow = ws.addRow(headers);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    cell.border = {
      top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' },
    };
  });

  students.forEach((s, idx) => {
    const r = ws.addRow([
      idx + 1,
      s.nis,
      s.nisn || '-',
      s.full_name,
      s.gender,
      s.birth_place || '-',
      s.birth_date || '-',
      s.class_name || '-',
      s.academic_year_name || '-',
      s.parent_name || '-',
      s.parent_phone || '-',
      s.status,
    ]);
    r.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' },
      };
    });
  });

  ws.columns = [
    { width: 5 }, { width: 14 }, { width: 14 }, { width: 28 }, { width: 6 },
    { width: 16 }, { width: 14 }, { width: 10 }, { width: 14 }, { width: 22 }, { width: 16 }, { width: 12 },
  ];

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

function applyF4LandscapePrintSetup(
  ws: ExcelJS.Worksheet,
  opts: {
    printArea: string;
    printTitlesRow: string;
    schoolName: string;
  },
): void {
  ws.pageSetup = {
    // OOXML paperSize 14 = Folio / F4 (8.5 x 13 in / 21.5 x 33 cm)
    paperSize: 14 as unknown as ExcelJS.PaperSize,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.45,
      bottom: 0.5,
      header: 0.2,
      footer: 0.25,
    },
    printArea: opts.printArea,
    printTitlesRow: opts.printTitlesRow,
  };
  ws.headerFooter = {
    oddFooter: `&L${opts.schoolName} · F4 Landscape&RHalaman &P dari &N`,
  };
}

export async function buildAttendanceExcelBuffer(params: {
  mode: 'daily' | 'weekly' | 'monthly' | 'custom_range' | 'per_student' | 'per_class' | 'all_classes';
  settings: Record<string, string>;
  className: string;
  homeroomTeacher?: string | null;
  homeroomNip?: string | null;
  academicYearName: string;
  semester: string;
  dateISO?: string;
  startDateISO?: string;
  endDateISO?: string;
  dateColumns?: string[];
  year?: number;
  month?: number;
  daysInMonth?: number;
  rows: Array<{
    nis: string;
    full_name: string;
    class_name?: string;
    dailyStatus?: string;
    dailyNote?: string;
    dayMap?: Record<number, AttendanceStatus | 'LIBUR' | null>;
    dateMap?: Record<string, AttendanceStatus | 'LIBUR' | null>;
    hadir?: number;
    sakit?: number;
    izin?: number;
    alpha?: number;
    totalRecorded?: number;
    attendanceRate?: number;
  }>;
  classSummaries?: Array<{
    class_name: string;
    student_count: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    attendanceRate: number;
  }>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Daftar Hadir', {
    pageSetup: {
      paperSize: 14 as unknown as ExcelJS.PaperSize,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  const schoolName = params.settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI';
  const npsn = params.settings.npsn || '20202080';

  const applyBorder = (row: ExcelJS.Row) => {
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });
  };

  if (params.mode === 'monthly') {
    const days = params.daysInMonth || 31;
    const ayFormatted = (params.academicYearName || '2026/2027').replace('/', '/ ');
    const romanClass = formatRomanClassName(params.className);
    const monthLabel = formatIndonesianMonthYear(params.year || 2026, params.month || 1).toUpperCase();

    // 38 columns total: A(No Abs), B(No Induk), C(Nama), D..AH(1..31), AI(H), AJ(S), AK(I), AL(A)
    ws.mergeCells('A1:AL1');
    ws.getCell('A1').value = `DAFTAR HADIR SISWA - ${schoolName}`;
    ws.getCell('A1').font = { bold: true, size: 14 };
    ws.getCell('A1').alignment = { horizontal: 'center' };

    ws.mergeCells('A2:AL2');
    ws.getCell('A2').value = `TAHUN PELAJARAN ${ayFormatted} · SEMESTER ${params.semester.toUpperCase()} · NPSN ${npsn}`;
    ws.getCell('A2').font = { bold: true, size: 11 };
    ws.getCell('A2').alignment = { horizontal: 'center' };

    ws.mergeCells('A3:AL3');
    ws.getCell('A3').value = `KELAS : ${params.className} (${romanClass}) · BULAN : ${monthLabel}`;
    ws.getCell('A3').font = { bold: true, size: 11 };
    ws.getCell('A3').alignment = { horizontal: 'right' };

    ws.addRow([]); // row 4 blank spacer

    // Header row 5 & row 6
    const row5 = ws.getRow(5);
    const row6 = ws.getRow(6);
    row5.getCell(1).value = 'NO ABS';
    row5.getCell(2).value = 'NO INDUK';
    row5.getCell(3).value = 'NAMA';
    row5.getCell(4).value = `BULAN : ${monthLabel}`;
    row5.getCell(35).value = 'JUMLAH';

    for (let d = 1; d <= 31; d++) {
      row6.getCell(3 + d).value = d;
    }
    row6.getCell(35).value = 'H';
    row6.getCell(36).value = 'S';
    row6.getCell(37).value = 'I';
    row6.getCell(38).value = 'A';

    ws.mergeCells('A5:A6');
    ws.mergeCells('B5:B6');
    ws.mergeCells('C5:C6');
    ws.mergeCells('D5:AH5');
    ws.mergeCells('AI5:AL5');

    [row5, row6].forEach((r) => {
      r.font = { bold: true, size: 9 };
      for (let col = 1; col <= 38; col++) {
        const c = r.getCell(col);
        c.alignment = {
          horizontal: col === 4 && r === row5 ? 'left' : 'center',
          vertical: 'middle',
          wrapText: true,
        };
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
        c.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      }
    });

    const anyActivity = params.rows.some((r) => (r.totalRecorded ?? 0) > 0);
    params.rows.forEach((row, idx) => {
      const statuses: Array<AttendanceStatus | null> = [];
      const dayCells: string[] = [];
      for (let d = 1; d <= 31; d++) {
        if (d > days) {
          dayCells.push('');
          continue;
        }
        const val = row.dayMap?.[d] ?? null;
        if (val === 'LIBUR') {
          dayCells.push('L');
          statuses.push(null);
        } else if (val === 'H' || val === 'S' || val === 'I' || val === 'A') {
          dayCells.push(val);
          statuses.push(val);
        } else {
          dayCells.push('');
          statuses.push(null);
        }
      }
      const sum = calculateAttendanceSummary(statuses);
      const r = ws.addRow([
        idx + 1,
        row.nis,
        row.full_name,
        ...dayCells,
        anyActivity || sum.hadir > 0 ? sum.hadir : '',
        anyActivity || sum.sakit > 0 ? sum.sakit : '',
        anyActivity || sum.izin > 0 ? sum.izin : '',
        anyActivity || sum.alpha > 0 ? sum.alpha : '',
      ]);
      for (let col = 1; col <= 38; col++) {
        const c = r.getCell(col);
        c.font = { size: 9, bold: col >= 35 };
        c.alignment = { horizontal: col === 3 ? 'left' : 'center', vertical: 'middle' };
        c.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
        if (col >= 4 && col <= 34 && col - 3 > days) {
          c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        }
      }
    });

    ws.getColumn(1).width = 6;
    ws.getColumn(2).width = 9;
    ws.getColumn(3).width = 29;
    for (let d = 4; d <= 34; d++) ws.getColumn(d).width = 3.1;
    ws.getColumn(35).width = 4.2;
    ws.getColumn(36).width = 4.2;
    ws.getColumn(37).width = 4.2;
    ws.getColumn(38).width = 4.2;

    ws.addRow([]);
    const cityName = params.settings.city_name || 'Jakarta';
    const rawTeacher = (params.homeroomTeacher || '').trim();
    const isPlaceholder = !rawTeacher || /^wali kelas\s+/i.test(rawTeacher);
    const teacherName = isPlaceholder ? '........................................' : rawTeacher;
    const teacherNip = (params.homeroomNip || '').trim();
    const dateRight = anyActivity
      ? `${cityName}, ${days} ${formatIndonesianMonthYear(params.year || 2026, params.month || 1)}`
      : `${cityName}, .............................`;

    const rSig1 = ws.addRow(['', '', 'Mengetahui,', ...Array(25).fill(''), dateRight]);
    const rSig2 = ws.addRow(['', '', 'Kepala Sekolah', ...Array(25).fill(''), 'Wali Kelas']);
    ws.addRow([]);
    ws.addRow([]);
    const rSig3 = ws.addRow(['', '', (params.settings.signer_name || 'Sukaesih, S.Pd.').toUpperCase(), ...Array(25).fill(''), teacherName]);
    const rSig4 = ws.addRow(['', '', `NIP. ${params.settings.signer_nip || '197504081998032003'}`, ...Array(25).fill(''), teacherNip ? `NIP. ${teacherNip}` : 'NIP.']);
    rSig3.font = { bold: true };
    [rSig1, rSig2, rSig3, rSig4].forEach((r) => {
      r.getCell(3).font = r === rSig3 ? { bold: true, underline: true, size: 9 } : { size: 9 };
      r.getCell(29).font = r === rSig3 && !isPlaceholder ? { bold: true, size: 9 } : { size: 9 };
    });

    applyF4LandscapePrintSetup(ws, {
      printArea: `A1:AL${ws.rowCount}`,
      printTitlesRow: '5:6',
      schoolName,
    });

    const arr = await wb.xlsx.writeBuffer();
    return Buffer.from(arr);
  }

  if (params.mode === 'weekly' || params.mode === 'custom_range') {
    const dateCols = params.dateColumns && params.dateColumns.length > 0 ? params.dateColumns : [params.dateISO || new Date().toISOString().slice(0, 10)];
    // Columns: No, NIS, Nama Siswa, Kelas, ...dateCols (DD/MM), H, S, I, A, Total, % Hadir
    const totalCols = 4 + dateCols.length + 6;
    const lastColLetter = ws.getColumn(totalCols).letter;

    ws.mergeCells(`A1:${lastColLetter}1`);
    ws.getCell('A1').value =
      params.mode === 'weekly' ? 'LAPORAN REKAP ABSENSI MINGGUAN SISWA' : 'LAPORAN REKAP ABSENSI RENTANG TANGGAL';
    ws.getCell('A1').font = { bold: true, size: 13 };
    ws.getCell('A1').alignment = { horizontal: 'center' };

    ws.mergeCells(`A2:${lastColLetter}2`);
    ws.getCell('A2').value = `${schoolName} · NPSN: ${npsn}`;
    ws.getCell('A2').font = { bold: true, size: 11 };
    ws.getCell('A2').alignment = { horizontal: 'center' };

    const periodLabel = `${formatTanggalIndonesia(params.startDateISO || dateCols[0])} s.d. ${formatTanggalIndonesia(
      params.endDateISO || dateCols[dateCols.length - 1],
    )}`;
    ws.mergeCells(`A3:${lastColLetter}3`);
    ws.getCell('A3').value = `Kelas: ${params.className} · Periode: ${periodLabel} · Semester ${params.semester} · TA ${params.academicYearName}`;
    ws.getCell('A3').font = { size: 10 };
    ws.getCell('A3').alignment = { horizontal: 'center' };
    ws.addRow([]);

    const shortDateLabels = dateCols.map((d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`);
    const hdr = ws.addRow(['No', 'NIS', 'Nama Siswa', 'Kelas', ...shortDateLabels, 'H', 'S', 'I', 'A', 'Total', '% Hadir']);
    hdr.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    hdr.eachCell((c) => {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    });
    applyBorder(hdr);

    let sumH = 0, sumS = 0, sumI = 0, sumA = 0;
    params.rows.forEach((row, idx) => {
      const statuses: Array<AttendanceStatus | null> = [];
      const dayMarks = dateCols.map((d) => {
        const v = row.dateMap?.[d] ?? null;
        if (v === 'LIBUR') {
          statuses.push(null);
          return 'L';
        }
        if (v === 'H' || v === 'S' || v === 'I' || v === 'A') {
          statuses.push(v);
          return v;
        }
        statuses.push(null);
        return '-';
      });
      const stat = calculateAttendanceSummary(statuses);
      sumH += stat.hadir;
      sumS += stat.sakit;
      sumI += stat.izin;
      sumA += stat.alpha;
      const r = ws.addRow([
        idx + 1,
        row.nis,
        row.full_name,
        row.class_name || params.className,
        ...dayMarks,
        stat.hadir,
        stat.sakit,
        stat.izin,
        stat.alpha,
        stat.totalRecorded,
        `${stat.attendanceRate}%`,
      ]);
      r.eachCell((c, colNum) => {
        c.font = { size: 9 };
        c.alignment = { horizontal: colNum === 3 ? 'left' : 'center', vertical: 'middle' };
      });
      applyBorder(r);
    });

    const totRate = sumH + sumS + sumI + sumA > 0 ? Math.round((sumH / (sumH + sumS + sumI + sumA)) * 100) : 0;
    const totRow = ws.addRow([
      '',
      '',
      'JUMLAH TOTAL',
      '',
      ...Array(dateCols.length).fill(''),
      sumH,
      sumS,
      sumI,
      sumA,
      sumH + sumS + sumI + sumA,
      `${totRate}%`,
    ]);
    totRow.font = { bold: true, size: 9 };
    applyBorder(totRow);

    ws.getColumn(1).width = 5;
    ws.getColumn(2).width = 11;
    ws.getColumn(3).width = 28;
    ws.getColumn(4).width = 9;
    for (let i = 0; i < dateCols.length; i++) {
      ws.getColumn(5 + i).width = 6.2;
    }
    const baseSum = 5 + dateCols.length;
    ws.getColumn(baseSum).width = 5.5;
    ws.getColumn(baseSum + 1).width = 5.5;
    ws.getColumn(baseSum + 2).width = 5.5;
    ws.getColumn(baseSum + 3).width = 5.5;
    ws.getColumn(baseSum + 4).width = 7;
    ws.getColumn(baseSum + 5).width = 9.5;

    ws.addRow([]);
    ws.addRow([`${params.settings.city_name || 'Jakarta'}, ${formatTanggalIndonesia(new Date().toISOString().slice(0, 10))}`]);
    ws.addRow([params.settings.signer_title || 'Kepala SD Negeri Duri Kosambi 04 Pg']);
    ws.addRow([]);
    ws.addRow([]);
    ws.addRow([params.settings.signer_name || 'Sukaesih, S.Pd.']);
    ws.addRow([`NIP. ${params.settings.signer_nip || '197504081998032003'}`]);

    applyF4LandscapePrintSetup(ws, {
      printArea: `A1:${lastColLetter}${ws.rowCount}`,
      printTitlesRow: '5:5',
      schoolName,
    });

    const arr = await wb.xlsx.writeBuffer();
    return Buffer.from(arr);
  }

  const titleByMode: Record<string, string> = {
    daily: 'LAPORAN ABSENSI HARIAN SISWA',
    monthly: 'DAFTAR HADIR SISWA',
    per_student: 'REKAPITULASI ABSENSI PER SISWA',
    per_class: 'REKAPITULASI ABSENSI PER KELAS',
    all_classes: 'REKAPITULASI ABSENSI SELURUH KELAS',
  };

  const colSpan = params.mode === 'daily' ? 10 : params.mode === 'per_student' ? 9 : 8;
  const lastColLetter = ws.getColumn(colSpan).letter;

  ws.mergeCells(`A1:${lastColLetter}1`);
  ws.getCell('A1').value = titleByMode[params.mode];
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells(`A2:${lastColLetter}2`);
  ws.getCell('A2').value = `${schoolName} · NPSN: ${npsn}`;
  ws.getCell('A2').font = { bold: true, size: 11 };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  const periodText =
    params.mode === 'daily'
      ? `Tanggal: ${formatTanggalIndonesia(params.dateISO)}`
      : `Bulan: ${formatIndonesianMonthYear(params.year || 2026, params.month || 1)}`;
  ws.mergeCells(`A3:${lastColLetter}3`);
  ws.getCell('A3').value = `Kelas: ${params.className} · ${periodText} · Semester ${params.semester} · Tahun Ajaran ${params.academicYearName}`;
  ws.getCell('A3').font = { size: 10 };
  ws.getCell('A3').alignment = { horizontal: 'center' };
  ws.addRow([]);

  if (params.mode === 'daily') {
    const hdr = ws.addRow(['No', 'NIS', 'Nama Siswa', 'Kelas', 'Tanggal', 'Hadir (H)', 'Sakit (S)', 'Izin (I)', 'Alpha (A)', 'Keterangan']);
    hdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hdr.eachCell((c) => {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    });
    applyBorder(hdr);

    let h = 0, s = 0, i = 0, a = 0;
    const fmtDate = formatTanggalIndonesia(params.dateISO);
    params.rows.forEach((row, idx) => {
      const st = row.dailyStatus;
      if (st === 'H') h++;
      else if (st === 'S') s++;
      else if (st === 'I') i++;
      else if (st === 'A') a++;
      const r = ws.addRow([
        idx + 1,
        row.nis,
        row.full_name,
        row.class_name || params.className,
        fmtDate,
        st === 'H' ? 1 : 0,
        st === 'S' ? 1 : 0,
        st === 'I' ? 1 : 0,
        st === 'A' ? 1 : 0,
        row.dailyNote || '-',
      ]);
      r.eachCell((c, colNum) => {
        c.alignment = { horizontal: colNum === 3 || colNum === 10 ? 'left' : 'center', vertical: 'middle' };
      });
      applyBorder(r);
    });
    const tot = ws.addRow(['', '', 'JUMLAH', '', '', h, s, i, a, `Total Tercatat: ${h + s + i + a}`]);
    tot.font = { bold: true };
    applyBorder(tot);
    ws.columns = [
      { width: 5 },
      { width: 13 },
      { width: 28 },
      { width: 10 },
      { width: 18 },
      { width: 10 },
      { width: 10 },
      { width: 10 },
      { width: 10 },
      { width: 24 },
    ];
  } else if (params.mode === 'all_classes' || params.mode === 'per_class') {
    const hdr = ws.addRow(['No', 'Kelas', 'Jumlah Siswa', 'Hadir (H)', 'Sakit (S)', 'Izin (I)', 'Alpha (A)', 'Persentase Kehadiran']);
    hdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hdr.eachCell((c) => {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    });
    applyBorder(hdr);

    (params.classSummaries || []).forEach((c, idx) => {
      const r = ws.addRow([idx + 1, c.class_name, c.student_count, c.hadir, c.sakit, c.izin, c.alpha, `${c.attendanceRate}%`]);
      applyBorder(r);
    });
    ws.columns = [{ width: 5 }, { width: 14 }, { width: 15 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 22 }];
  } else {
    const hdr = ws.addRow(['No', 'NIS', 'Nama Siswa', 'Kelas', 'Hadir (H)', 'Sakit (S)', 'Izin (I)', 'Alpha (A)', 'Kehadiran (%)']);
    hdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hdr.eachCell((c) => {
      c.alignment = { horizontal: 'center', vertical: 'middle' };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    });
    applyBorder(hdr);
    params.rows.forEach((row, idx) => {
      const r = ws.addRow([
        idx + 1,
        row.nis,
        row.full_name,
        row.class_name || params.className,
        row.hadir ?? 0,
        row.sakit ?? 0,
        row.izin ?? 0,
        row.alpha ?? 0,
        `${row.attendanceRate ?? 0}%`,
      ]);
      applyBorder(r);
    });
    ws.columns = [{ width: 5 }, { width: 14 }, { width: 28 }, { width: 10 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 11 }, { width: 16 }];
  }

  ws.addRow([]);
  ws.addRow([`${params.settings.city_name || 'Jakarta'}, ${formatTanggalIndonesia(new Date().toISOString().slice(0, 10))}`]);
  ws.addRow([params.settings.signer_title || 'Kepala SD Negeri Duri Kosambi 04 Pg']);
  ws.addRow([]);
  ws.addRow([]);
  ws.addRow([params.settings.signer_name || 'Sukaesih, S.Pd.']);
  ws.addRow([`NIP. ${params.settings.signer_nip || '197504081998032003'}`]);

  applyF4LandscapePrintSetup(ws, {
    printArea: `A1:${lastColLetter}${ws.rowCount}`,
    printTitlesRow: '5:5',
    schoolName,
  });

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export async function buildSubjectAttendanceExcelBuffer(params: {
  settings: Record<string, string>;
  subjectName: string;
  className: string;
  teacherName: string;
  academicYearName: string;
  semester: string;
  periodLabel: string;
  sessions: Array<{ id: number; session_date: string; teaching_hour: string; topic: string | null }>;
  rows: Array<{
    nis: string;
    full_name: string;
    sessionMap: Record<number, AttendanceStatus | null>;
    totalMeetings: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    attendanceRate: number;
  }>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Absensi Mapel', {
    pageSetup: {
      paperSize: 14 as unknown as ExcelJS.PaperSize,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  const schoolName = params.settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI';
  const npsn = params.settings.npsn || '20202080';
  const totalCols = Math.max(9, 3 + params.sessions.length + 6);
  const lastColLetter = ws.getColumn(totalCols).letter;

  ws.mergeCells(`A1:${lastColLetter}1`);
  ws.getCell('A1').value = `DAFTAR HADIR MATA PELAJARAN : ${params.subjectName.toUpperCase()}`;
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells(`A2:${lastColLetter}2`);
  ws.getCell('A2').value = `${schoolName} (NPSN ${npsn}) · Kelas ${params.className} · Guru Mapel: ${params.teacherName}`;
  ws.getCell('A2').font = { bold: true, size: 10 };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  ws.mergeCells(`A3:${lastColLetter}3`);
  ws.getCell('A3').value = `Periode: ${params.periodLabel} · Semester ${params.semester} · TA ${params.academicYearName} · Total Pertemuan: ${params.sessions.length}`;
  ws.getCell('A3').font = { size: 9.5 };
  ws.getCell('A3').alignment = { horizontal: 'center' };

  ws.addRow([]);

  const sessionLabels = params.sessions.map((s) => `${s.session_date.slice(8, 10)}/${s.session_date.slice(5, 7)} (${s.teaching_hour})`);
  const hdr = ws.addRow(['No', 'NIS', 'Nama Siswa', ...sessionLabels, 'Pertemuan', 'H', 'S', 'I', 'A', '% Hadir']);
  hdr.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
  hdr.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });

  params.rows.forEach((r, idx) => {
    const marks = params.sessions.map((s) => r.sessionMap[s.id] || '-');
    const row = ws.addRow([idx + 1, r.nis, r.full_name, ...marks, r.totalMeetings, r.hadir, r.sakit, r.izin, r.alpha, `${r.attendanceRate}%`]);
    row.eachCell((c, colNum) => {
      c.font = { size: 9 };
      c.alignment = { horizontal: colNum === 3 ? 'left' : 'center', vertical: 'middle' };
      c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });
  });

  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 11;
  ws.getColumn(3).width = 28;
  for (let i = 0; i < params.sessions.length; i++) ws.getColumn(4 + i).width = 9;
  const sBase = 4 + params.sessions.length;
  ws.getColumn(sBase).width = 10;
  ws.getColumn(sBase + 1).width = 5;
  ws.getColumn(sBase + 2).width = 5;
  ws.getColumn(sBase + 3).width = 5;
  ws.getColumn(sBase + 4).width = 5;
  ws.getColumn(sBase + 5).width = 9;

  ws.addRow([]);
  ws.addRow([`${params.settings.city_name || 'Jakarta'}, ${formatTanggalIndonesia(new Date().toISOString().slice(0, 10))}`]);
  ws.addRow(['Guru Mata Pelajaran']);
  ws.addRow([]);
  ws.addRow([]);
  ws.addRow([params.teacherName || '........................................']);

  applyF4LandscapePrintSetup(ws, {
    printArea: `A1:${lastColLetter}${ws.rowCount}`,
    printTitlesRow: '5:5',
    schoolName,
  });

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export async function buildCustomAttendanceExcelBuffer(params: {
  sheet: {
    title: string;
    activity_type: string;
    activity_date: string;
    location: string | null;
    subject_name: string | null;
    examiner_name: string | null;
    semester: string;
    paper_size?: 'F4' | 'A4';
    orientation?: 'landscape' | 'portrait';
    start_time?: string | null;
    end_time?: string | null;
    show_signature_column?: number;
    columns: Array<{ key: string; label: string; widthPercent?: number; align?: string; sourceField?: string }>;
    rows: Array<Record<string, string>>;
  };
  settings: Record<string, string>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const isA4 = params.sheet.paper_size === 'A4';
  const isPortrait = params.sheet.orientation === 'portrait';
  const ws = wb.addWorksheet('Daftar Hadir Khusus', {
    pageSetup: {
      paperSize: (isA4 ? 9 : 14) as unknown as ExcelJS.PaperSize,
      orientation: isPortrait ? 'portrait' : 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  const schoolName = params.settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI';
  const npsn = params.settings.npsn || '20202080';
  const cols =
    params.sheet.show_signature_column === 0
      ? params.sheet.columns.filter((c) => c.sourceField !== 'signature')
      : params.sheet.columns;
  const totalCols = Math.max(4, cols.length + 1);
  const lastColLetter = ws.getColumn(totalCols).letter;

  ws.mergeCells(`A1:${lastColLetter}1`);
  ws.getCell('A1').value = params.sheet.title.toUpperCase();
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells(`A2:${lastColLetter}2`);
  ws.getCell('A2').value = `${schoolName} (NPSN ${npsn}) · Jenis: ${params.sheet.activity_type} · Tanggal: ${formatTanggalIndonesia(params.sheet.activity_date)}`;
  ws.getCell('A2').font = { bold: true, size: 10 };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  const timeInfo =
    params.sheet.start_time || params.sheet.end_time
      ? `Pukul: ${params.sheet.start_time || '-'} - ${params.sheet.end_time || '-'}`
      : '';
  const metaParts = [
    timeInfo,
    params.sheet.subject_name ? `Mapel/Materi: ${params.sheet.subject_name}` : '',
    params.sheet.location ? `Ruang/Lokasi: ${params.sheet.location}` : '',
    params.sheet.examiner_name ? `Pengawas/Penanggung Jawab: ${params.sheet.examiner_name}` : '',
  ].filter(Boolean);
  ws.mergeCells(`A3:${lastColLetter}3`);
  ws.getCell('A3').value = metaParts.join(' · ') || `Semester ${params.sheet.semester}`;
  ws.getCell('A3').font = { size: 9.5 };
  ws.getCell('A3').alignment = { horizontal: 'center' };

  ws.addRow([]);

  const hdr = ws.addRow(['No', ...cols.map((c) => c.label)]);
  hdr.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
  hdr.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });

  params.sheet.rows.forEach((r, idx) => {
    const row = ws.addRow([idx + 1, ...cols.map((c) => r[c.key] ?? '')]);
    row.height = 22;
    row.eachCell((c, colNum) => {
      const colCfg = colNum >= 2 ? cols[colNum - 2] : undefined;
      c.font = { size: 9.5 };
      c.alignment = {
        horizontal: (colNum === 1 ? 'center' : (colCfg?.align as 'left' | 'center' | 'right')) || 'left',
        vertical: 'middle',
      };
      c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });
  });

  ws.getColumn(1).width = 6;
  const widthScale = isPortrait ? 78 : 110;
  cols.forEach((c, idx) => {
    ws.getColumn(idx + 2).width = Math.max(10, Math.round(((c.widthPercent || 15) / 100) * widthScale));
  });

  ws.addRow([]);
  ws.addRow([`${params.settings.city_name || 'Jakarta'}, ${formatTanggalIndonesia(params.sheet.activity_date)}`]);
  ws.addRow([params.sheet.examiner_name ? 'Pengawas / Penanggung Jawab' : params.settings.signer_title || 'Kepala Sekolah']);
  ws.addRow([]);
  ws.addRow([]);
  ws.addRow([params.sheet.examiner_name || params.settings.signer_name || 'Sukaesih, S.Pd.']);

  ws.pageSetup = {
    paperSize: (isA4 ? 9 : 14) as unknown as ExcelJS.PaperSize,
    orientation: isPortrait ? 'portrait' : 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.5, header: 0.2, footer: 0.25 },
    printArea: `A1:${lastColLetter}${ws.rowCount}`,
    printTitlesRow: '5:5',
  };
  ws.headerFooter = {
    oddFooter: `&L${schoolName} · ${isA4 ? 'A4' : 'F4'} ${isPortrait ? 'Portrait' : 'Landscape'}&RHalaman &P dari &N`,
  };

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export async function buildIndividualOrSemesterExcelBuffer(params: {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  settings: Record<string, string>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Rekap Absensi', {
    pageSetup: {
      paperSize: 14 as unknown as ExcelJS.PaperSize,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });
  const schoolName = params.settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI';
  const lastColLetter = ws.getColumn(Math.max(4, params.headers.length)).letter;

  ws.mergeCells(`A1:${lastColLetter}1`);
  ws.getCell('A1').value = params.title;
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells(`A2:${lastColLetter}2`);
  ws.getCell('A2').value = `${schoolName} · ${params.subtitle}`;
  ws.getCell('A2').font = { size: 10 };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  ws.addRow([]);
  ws.addRow([]);

  const hdr = ws.addRow(params.headers);
  hdr.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
  hdr.eachCell((c) => {
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4EA2' } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });

  for (const r of params.rows) {
    const row = ws.addRow(r);
    row.eachCell((c, colNum) => {
      c.font = { size: 9.5 };
      c.alignment = { horizontal: colNum === 2 || colNum === 3 ? 'left' : 'center', vertical: 'middle' };
      c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });
  }

  params.headers.forEach((_h, idx) => {
    ws.getColumn(idx + 1).width = idx === 0 ? 6 : idx === 1 || idx === 2 ? 22 : 12;
  });

  applyF4LandscapePrintSetup(ws, {
    printArea: `A1:${lastColLetter}${ws.rowCount}`,
    printTitlesRow: '5:5',
    schoolName,
  });

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export async function buildLegerExcelBuffer(params: {
  academicYearName: string;
  semester: string;
  className: string;
  homeroomTeacher: string;
  homeroomNip?: string | null;
  documentYear: string;
  ekskulName: string;
  subjectsConfig: LegerSubjectConfig[];
  rows: Array<{
    full_name: string;
    nisn: string | null;
    nis: string;
    scores: Record<string, number | null>;
    total_score: number;
    average_score: number;
    filled_count: number;
    sick_count: number;
    permit_count: number;
    alpha_count: number;
    extracurricular_name: string | null;
    extracurricular_predicate: string | null;
  }>;
  settings: Record<string, string>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Leger Nilai Rapor', {
    pageSetup: {
      paperSize: 14 as unknown as ExcelJS.PaperSize,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const schoolName = (params.settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI').toUpperCase();
  const subjCount = params.subjectsConfig.length;
  // 4 identity cols (No, Nama, NISN, NIS) + subjCount + Jumlah + Rata_rata + Sakit + Izin + Alpa + Ekstra
  const totalCols = 4 + subjCount + 2 + 3 + 1;
  const lastColLetter = ws.getColumn(totalCols).letter;

  ws.mergeCells(`A1:${lastColLetter}1`);
  ws.getCell('A1').value = 'LEGER NILAI RAPOR SISWA';
  ws.getCell('A1').font = { bold: true, size: 13 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells(`A2:${lastColLetter}2`);
  ws.getCell('A2').value = `${schoolName} · TAHUN PELAJARAN ${params.academicYearName} · SEMESTER ${params.semester.toUpperCase()}`;
  ws.getCell('A2').font = { bold: true, size: 10.5 };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  ws.mergeCells(`A3:${lastColLetter}3`);
  ws.getCell('A3').value = `KELAS : ${params.className}   |   WALI KELAS : ${params.homeroomTeacher || '-'}   |   TAHUN : ${params.documentYear}`;
  ws.getCell('A3').font = { size: 9.5 };
  ws.getCell('A3').alignment = { horizontal: 'center' };

  ws.addRow([]); // row 4

  // Row 5 (Group Headers)
  const mapelStartCol = 5;
  const mapelEndCol = 4 + subjCount + 2;
  const absStartCol = mapelEndCol + 1;
  const absEndCol = absStartCol + 2;
  const ekstraCol = absEndCol + 1;

  const row5Values = new Array(totalCols).fill('');
  row5Values[0] = 'NO';
  row5Values[1] = 'NAMA SISWA';
  row5Values[2] = 'NISN';
  row5Values[3] = 'NIS';
  row5Values[mapelStartCol - 1] = 'MATA PELAJARAN';
  row5Values[absStartCol - 1] = 'Ketidakhadiran';
  row5Values[ekstraCol - 1] = 'Ekstra';
  const r5 = ws.addRow(row5Values);

  const row6Values = [
    '', '', '', '',
    ...params.subjectsConfig.map((s) => s.code),
    'Jumlah',
    'Rata_rata',
    'Sakit',
    'Izin',
    'Alpa',
    params.ekskulName || 'PRAMUKA',
  ];
  const r6 = ws.addRow(row6Values);

  // Merge header cells cleanly matching reference photo
  ws.mergeCells('A5:A6');
  ws.mergeCells('B5:B6');
  ws.mergeCells('C5:C6');
  ws.mergeCells('D5:D6');
  ws.mergeCells(`${ws.getColumn(mapelStartCol).letter}5:${ws.getColumn(mapelEndCol).letter}5`);
  ws.mergeCells(`${ws.getColumn(absStartCol).letter}5:${ws.getColumn(absEndCol).letter}5`);

  [r5, r6].forEach((hdrRow) => {
    hdrRow.height = 19;
    hdrRow.eachCell((c) => {
      c.font = { bold: true, size: 9 };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    });
  });

  params.rows.forEach((row, idx) => {
    const scoreCells = params.subjectsConfig.map((s) => {
      const val = row.scores[s.key];
      return typeof val === 'number' && Number.isFinite(val) ? val : null;
    });
    const r = ws.addRow([
      idx + 1,
      row.full_name,
      row.nisn || '-',
      row.nis,
      ...scoreCells,
      row.filled_count > 0 ? row.total_score : null,
      row.filled_count > 0 ? Number(row.average_score.toFixed(2)) : null,
      row.sick_count ?? 0,
      row.permit_count ?? 0,
      row.alpha_count ?? 0,
      row.extracurricular_predicate || '',
    ]);
    r.height = 18;
    r.eachCell({ includeEmpty: true }, (c, colNum) => {
      c.font = { size: 9, bold: colNum === mapelEndCol - 1 || colNum === mapelEndCol };
      c.alignment = { horizontal: colNum === 2 ? 'left' : 'center', vertical: 'middle' };
      c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
      if (colNum === mapelEndCol && typeof c.value === 'number') {
        c.numFmt = '0.00';
      }
    });
  });

  ws.getColumn(1).width = 5;
  ws.getColumn(2).width = 28;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 10;
  for (let i = 0; i < subjCount; i++) {
    ws.getColumn(5 + i).width = 7.5;
  }
  ws.getColumn(mapelEndCol - 1).width = 9;
  ws.getColumn(mapelEndCol).width = 9.5;
  ws.getColumn(absStartCol).width = 6.5;
  ws.getColumn(absStartCol + 1).width = 6.5;
  ws.getColumn(absStartCol + 2).width = 6.5;
  ws.getColumn(ekstraCol).width = 13;

  ws.addRow([]);
  const cityName = params.settings.city_name || 'Jakarta';
  const signRowLeftOffset = Math.max(4, totalCols - 4);
  const sigDate = `${cityName}, ${formatTanggalIndonesia(new Date().toISOString().slice(0, 10))}`;
  const sig1 = ws.addRow(['', 'Mengetahui,', ...new Array(signRowLeftOffset - 2).fill(''), sigDate]);
  const sig2 = ws.addRow(['', 'Kepala Sekolah', ...new Array(signRowLeftOffset - 2).fill(''), `Wali Kelas ${params.className}`]);
  ws.addRow([]);
  ws.addRow([]);
  const sig3 = ws.addRow(['', (params.settings.signer_name || 'Sukaesih, S.Pd.').toUpperCase(), ...new Array(signRowLeftOffset - 2).fill(''), params.homeroomTeacher || '........................................']);
  const sig4 = ws.addRow(['', `NIP. ${params.settings.signer_nip || '197504081998032003'}`, ...new Array(signRowLeftOffset - 2).fill(''), params.homeroomNip ? `NIP. ${params.homeroomNip}` : 'NIP.']);
  [sig1, sig2, sig3, sig4].forEach((r) => {
    r.getCell(2).font = r === sig3 ? { bold: true, underline: true, size: 9 } : { size: 9 };
    r.getCell(signRowLeftOffset + 1).font = r === sig3 ? { bold: true, size: 9 } : { size: 9 };
  });

  applyF4LandscapePrintSetup(ws, {
    printArea: `A1:${lastColLetter}${ws.rowCount}`,
    printTitlesRow: '5:6',
    schoolName,
  });

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}

export interface ParsedLegerImportRow {
  rowNumber: number;
  nis: string;
  nisn: string;
  full_name: string;
  scores: Record<string, number | null>;
  sick_count?: number;
  permit_count?: number;
  alpha_count?: number;
  extracurricular_predicate?: string;
}

export async function parseLegerImportExcel(
  buffer: Buffer,
  subjectsConfig: LegerSubjectConfig[],
): Promise<{ ok: boolean; error?: string; rows: ParsedLegerImportRow[] }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    return { ok: false, error: 'File Excel (.xlsx) tidak dapat dibaca.', rows: [] };
  }
  const ws = wb.worksheets[0];
  if (!ws) {
    return { ok: false, error: 'Workbook tidak memiliki worksheet.', rows: [] };
  }

  let headerRowIdx = -1;
  for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
    const row = ws.getRow(r);
    const texts: string[] = [];
    row.eachCell((cell) => {
      texts.push(extractExcelCellValue(cell.value).toLowerCase());
    });
    if (
      texts.some((t) => t === 'nis' || t === 'nisn' || t.includes('nama siswa') || t.includes('nama lengkap')) ||
      subjectsConfig.some((s) => texts.includes(s.code.toLowerCase()))
    ) {
      headerRowIdx = r;
      if (r < ws.rowCount) {
        const nextTexts: string[] = [];
        ws.getRow(r + 1).eachCell((cell) => {
          nextTexts.push(extractExcelCellValue(cell.value).toLowerCase());
        });
        if (subjectsConfig.some((s) => nextTexts.includes(s.code.toLowerCase())) || nextTexts.includes('sakit')) {
          headerRowIdx = r + 1;
        }
      }
      break;
    }
  }

  if (headerRowIdx === -1) {
    return {
      ok: false,
      error: 'Header tabel leger (NIS/NISN/Nama Siswa & Kode Mapel) tidak ditemukan pada baris 1–15.',
      rows: [],
    };
  }

  const colMap = new Map<string, number>();
  const registerHeaderRow = (rowIdx: number) => {
    if (rowIdx < 1) return;
    ws.getRow(rowIdx).eachCell((cell, colNum) => {
      const label = extractExcelCellValue(cell.value).toLowerCase().trim();
      if (label && !colMap.has(label)) {
        colMap.set(label, colNum);
      }
    });
  };
  registerHeaderRow(headerRowIdx);
  if (headerRowIdx > 1) registerHeaderRow(headerRowIdx - 1);

  const colNis = colMap.get('nis');
  const colNisn = colMap.get('nisn');
  const colName = colMap.get('nama siswa') || colMap.get('nama lengkap') || colMap.get('nama');
  const colSakit = colMap.get('sakit');
  const colIzin = colMap.get('izin');
  const colAlpa = colMap.get('alpa') || colMap.get('alpha');
  const colEkstra = colMap.get('ekstra') || colMap.get('predikat') || colMap.get('pramuka');

  const subjectColMap = new Map<string, number>();
  for (const subj of subjectsConfig) {
    const col = colMap.get(subj.code.toLowerCase()) || colMap.get(subj.label.toLowerCase()) || colMap.get(subj.key.toLowerCase());
    if (col) subjectColMap.set(subj.key, col);
  }

  const rows: ParsedLegerImportRow[] = [];
  for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const nis = colNis ? extractExcelCellValue(row.getCell(colNis).value) : '';
    const nisn = colNisn ? extractExcelCellValue(row.getCell(colNisn).value) : '';
    const fullName = colName ? extractExcelCellValue(row.getCell(colName).value) : '';
    if (!nis && !nisn && !fullName) continue;
    if (/^(mengetahui|kepala sekolah|wali kelas|jakarta)/i.test(fullName)) continue;

    const scores: Record<string, number | null> = {};
    for (const subj of subjectsConfig) {
      const col = subjectColMap.get(subj.key);
      if (!col) continue;
      const raw = row.getCell(col).value;
      const txt = extractExcelCellValue(raw);
      const parsed = parseLegerScoreInput(txt);
      if (parsed.valid) {
        scores[subj.key] = parsed.value;
      }
    }

    const toNonNegInt = (col: number | undefined): number | undefined => {
      if (!col) return undefined;
      const txt = extractExcelCellValue(row.getCell(col).value);
      if (!txt) return undefined;
      const n = Number(txt);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
    };

    const rawEkstra = colEkstra ? extractExcelCellValue(row.getCell(colEkstra).value).toUpperCase() : '';

    rows.push({
      rowNumber: r,
      nis,
      nisn,
      full_name: fullName,
      scores,
      sick_count: toNonNegInt(colSakit),
      permit_count: toNonNegInt(colIzin),
      alpha_count: toNonNegInt(colAlpa),
      extracurricular_predicate: rawEkstra || undefined,
    });
  }

  return { ok: true, rows };
}

export async function buildSubjectStudentDocExcelBuffer(params: {
  academicYearName: string;
  semester: string;
  className: string;
  subjectName: string;
  teacherName: string;
  teacherNip?: string | null;
  month: number;
  year: number;
  datesConfig: SubjectAttendanceDateColumn[];
  students: Array<{ student_id: number; nis: string; full_name: string }>;
  attendanceRecords: Record<string, Record<string, AttendanceMark>>;
  paperConfig: SubjectAttendancePaperConfig;
  settings: Record<string, string>;
}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const dates = params.datesConfig || [];
  const layout = resolveSubjectStudentLayout(params.paperConfig, Math.max(1, dates.length));
  const excelPaperSize = params.paperConfig.paperSize === 'A4' ? 9 : 14;
  const ws = wb.addWorksheet('Daftar Hadir Siswa', {
    pageSetup: {
      paperSize: excelPaperSize as unknown as ExcelJS.PaperSize,
      orientation: layout.effectiveOrientation,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const schoolName = (params.settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI').toUpperCase();
  const npsn = params.settings.npsn || '20202080';
  const ayFormatted = (params.academicYearName || '2026/2027').replace('/', '/ ');
  const romanClass = formatRomanClassLabel(params.className);
  const monthLabel = formatMonthsSpanLabel(dates, params.month, params.year);

  const effectiveDates = dates.length > 0 ? dates : [{ id: 'empty', date: '', label: '-' }];
  // Columns: A=NO ABS, B=NO INDUK, C=NAMA, D..=dates, then JUMLAH H, S, I, A
  const dateStartCol = 4;
  const dateEndCol = dateStartCol + effectiveDates.length - 1;
  const sumStartCol = dateEndCol + 1;
  const totalCols = sumStartCol + 3;
  const lastColLetter = ws.getColumn(totalCols).letter;

  ws.mergeCells(`A1:${lastColLetter}1`);
  ws.getCell('A1').value = 'DAFTAR HADIR SISWA';
  ws.getCell('A1').font = { bold: true, size: 14 };
  ws.getCell('A1').alignment = { horizontal: 'center' };

  ws.mergeCells(`A2:${lastColLetter}2`);
  ws.getCell('A2').value = `TAHUN PELAJARAN ${ayFormatted}`;
  ws.getCell('A2').font = { bold: true, size: 12 };
  ws.getCell('A2').alignment = { horizontal: 'center' };

  ws.mergeCells(`A3:${lastColLetter}3`);
  ws.getCell('A3').value = `${schoolName} (NPSN ${npsn}) · Mata Pelajaran: ${params.subjectName} · Guru: ${params.teacherName} · Semester ${params.semester}`;
  ws.getCell('A3').font = { size: 9.5 };
  ws.getCell('A3').alignment = { horizontal: 'center' };

  ws.mergeCells(`A4:${lastColLetter}4`);
  ws.getCell('A4').value = `KELAS : ${romanClass}`;
  ws.getCell('A4').font = { bold: true, size: 11 };
  ws.getCell('A4').alignment = { horizontal: 'right' };

  // Header rows 5 & 6 matching PDF verbatim
  const row5 = ws.getRow(5);
  const row6 = ws.getRow(6);
  row5.height = 18;
  row6.height = 18;

  row5.getCell(1).value = 'NO\nABS';
  row5.getCell(2).value = 'NO\nINDUK';
  row5.getCell(3).value = 'NAMA';
  row5.getCell(dateStartCol).value = `BULAN : ${monthLabel}`;
  row5.getCell(sumStartCol).value = 'JUMLAH';

  effectiveDates.forEach((col, i) => {
    row6.getCell(dateStartCol + i).value = col.label;
  });
  row6.getCell(sumStartCol).value = 'H';
  row6.getCell(sumStartCol + 1).value = 'S';
  row6.getCell(sumStartCol + 2).value = 'I';
  row6.getCell(sumStartCol + 3).value = 'A';

  ws.mergeCells('A5:A6');
  ws.mergeCells('B5:B6');
  ws.mergeCells('C5:C6');
  if (dateEndCol >= dateStartCol) {
    ws.mergeCells(`${ws.getColumn(dateStartCol).letter}5:${ws.getColumn(dateEndCol).letter}5`);
  }
  ws.mergeCells(`${ws.getColumn(sumStartCol).letter}5:${lastColLetter}5`);

  [row5, row6].forEach((r) => {
    for (let col = 1; col <= totalCols; col++) {
      const c = r.getCell(col);
      c.font = { bold: true, size: 9 };
      c.alignment = {
        horizontal: r === row5 && col === dateStartCol ? 'left' : 'center',
        vertical: 'middle',
        wrapText: true,
      };
      c.border = {
        top: { style: 'medium' },
        left: { style: 'thin' },
        bottom: { style: 'medium' },
        right: { style: 'thin' },
      };
    }
  });

  const dateFirstColLetter = ws.getColumn(dateStartCol).letter;
  const dateLastColLetter = ws.getColumn(dateEndCol).letter;

  params.students.forEach((st, idx) => {
    const stMarks = params.attendanceRecords[String(st.student_id)] || {};
    const rowIdx = 7 + idx;
    const markCells = effectiveDates.map((d) => (d.date ? stMarks[d.date] || '' : ''));

    const row = ws.addRow([
      idx + 1,
      st.nis,
      st.full_name,
      ...markCells,
      { formula: `COUNTIF(${dateFirstColLetter}${rowIdx}:${dateLastColLetter}${rowIdx},"H")` },
      { formula: `COUNTIF(${dateFirstColLetter}${rowIdx}:${dateLastColLetter}${rowIdx},"S")` },
      { formula: `COUNTIF(${dateFirstColLetter}${rowIdx}:${dateLastColLetter}${rowIdx},"I")` },
      { formula: `COUNTIF(${dateFirstColLetter}${rowIdx}:${dateLastColLetter}${rowIdx},"A")` },
    ]);
    row.height = 18;
    for (let col = 1; col <= totalCols; col++) {
      const c = row.getCell(col);
      c.font = { size: 9.5, bold: col >= sumStartCol };
      c.alignment = { horizontal: col === 3 ? 'left' : 'center', vertical: 'middle' };
      c.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    }
  });

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 10;
  ws.getColumn(3).width = 34;
  for (let i = 0; i < effectiveDates.length; i++) {
    ws.getColumn(dateStartCol + i).width = dates.length > 20 ? 3.8 : 6.2;
  }
  for (let i = 0; i < 4; i++) {
    ws.getColumn(sumStartCol + i).width = 4.5;
  }

  ws.addRow([]);
  const city = params.settings.city_name || 'Jakarta';
  const lastDate = dates.length > 0 ? dates[dates.length - 1].date : new Date().toISOString().slice(0, 10);
  const sigRightCol = Math.max(4, totalCols - 5);

  const buildSigRow = (leftText: string, rightText: string) => {
    const vals = new Array(totalCols).fill('');
    vals[2] = leftText;
    vals[sigRightCol - 1] = rightText;
    return ws.addRow(vals);
  };

  buildSigRow('Mengetahui,', `${city}, ${formatTanggalIndonesia(lastDate)}`);
  buildSigRow('Kepala Sekolah', 'Guru Mata Pelajaran');
  ws.addRow([]);
  ws.addRow([]);
  const rName = buildSigRow(
    params.settings.signer_name || 'SUKAESIH, S.Pd',
    params.teacherName || '........................................',
  );
  rName.getCell(3).font = { bold: true, underline: true, size: 9.5 };
  rName.getCell(sigRightCol).font = { bold: Boolean(params.teacherName), underline: Boolean(params.teacherName), size: 9.5 };
  buildSigRow(
    `NIP. ${params.settings.signer_nip || '197504081998032003'}`,
    params.teacherNip ? `NIP. ${params.teacherNip}` : 'NIP. .................................',
  );

  ws.pageSetup = {
    paperSize: excelPaperSize as unknown as ExcelJS.PaperSize,
    orientation: layout.effectiveOrientation,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.4,
      bottom: 0.45,
      header: 0.2,
      footer: 0.25,
    },
    printArea: `A1:${lastColLetter}${ws.rowCount}`,
    printTitlesRow: '5:6',
  };

  const arr = await wb.xlsx.writeBuffer();
  return Buffer.from(arr);
}


