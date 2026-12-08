import PDFDocument from 'pdfkit';
import {
  createDefaultPrintTemplate,
  mmToPt,
  paginateRowsForPaper,
  resolvePhysicalPaperDimensions,
  SUBJECT_TEACHER_COLUMN_LABELS,
  type PrintTemplateConfig,
} from '../../src/utils/printLayoutLogic.ts';
import {
  createDefaultSignatureConfig,
  resolveSignatureBlocks,
  type SignatureConfig,
} from '../../src/utils/signatureLogic.ts';
import {
  computeSubjectTeacherRecap,
  type SubjectTeacherMeetingRecord,
} from '../../src/utils/subjectTeacherLogic.ts';
import {
  computeStudentAttendanceRecap,
  formatMonthsSpanLabel,
  formatRomanClassLabel,
  INDONESIAN_MONTH_NAMES,
  resolveSubjectStudentLayout,
  type AttendanceMark,
  type SubjectAttendanceDateColumn,
  type SubjectAttendancePaperConfig,
} from '../../src/utils/subjectStudentAttendanceLogic.ts';
import { formatIndonesianMonthYear, formatTanggalIndonesia } from '../utils/domain.ts';
import { getStoredFileBuffer } from '../utils/upload.ts';

async function resolveImageData(src: string | null | undefined): Promise<Buffer | null> {
  if (!src) return null;
  const loaded = await getStoredFileBuffer(src);
  if (loaded && loaded.buffer.length > 0) return loaded.buffer;
  return null;
}

export interface SubjectTeacherPdfPayload {
  meetings: SubjectTeacherMeetingRecord[];
  academicYearName: string;
  teacherName?: string;
  teacherNip?: string | null;
  subjectName?: string;
  monthLabel?: string;
  yearLabel?: string;
  documentDateISO?: string;
  titleText?: string;
  subtitleText?: string;
  schoolNameText?: string;
  template: PrintTemplateConfig;
  signatureConfig: SignatureConfig;
  settings: Record<string, string>;
}

const DEFAULT_COLUMN_WIDTHS: Record<string, number> = {
  no: 26,
  tanggal: 66,
  hari: 48,
  kelas: 42,
  jam_ke: 44,
  jumlah_jp: 44,
  jam_mulai: 48,
  jam_selesai: 50,
  status: 68,
  keterangan: 120,
};

export async function generateSubjectTeacherMeetingsPdf(payload: SubjectTeacherPdfPayload): Promise<Buffer> {
  const template: PrintTemplateConfig = {
    ...createDefaultPrintTemplate('subject_teacher'),
    ...(payload.template || {}),
  };
  const signatureConfig: SignatureConfig = payload.signatureConfig || createDefaultSignatureConfig('subject_teacher');
  const settings: Record<string, string> = payload.settings || {};
  const dims = resolvePhysicalPaperDimensions(template);
  const pageWidth = dims.widthPt;
  const pageHeight = dims.heightPt;
  const mTop = mmToPt(Math.max(5, template.marginTopMm));
  const mBottom = mmToPt(Math.max(5, template.marginBottomMm));
  const mLeft = mmToPt(Math.max(5, template.marginLeftMm));
  const mRight = mmToPt(Math.max(5, template.marginRightMm));
  const contentW = Math.max(200, pageWidth - mLeft - mRight);

  const fontBase = template.fontFamily === 'sans' ? 'Helvetica' : 'Times-Roman';
  const fontBold = template.fontFamily === 'sans' ? 'Helvetica-Bold' : 'Times-Bold';
  const baseFontSize = Math.max(6.5, Math.min(13, template.fontSizePt * (template.scalePercent / 100)));

  const sortedMeetings = [...(payload.meetings || [])].sort(
    (a, b) => a.sessionDate.localeCompare(b.sessionDate) || a.teachingHour.localeCompare(b.teachingHour),
  );
  const recap = computeSubjectTeacherRecap(sortedMeetings, {});

  const docDateISO = payload.documentDateISO || new Date().toISOString().slice(0, 10);
  const resolvedSig = resolveSignatureBlocks(signatureConfig, {
    schoolHeadmasterName: settings.signer_name || 'SUKAESIH, S.Pd',
    schoolHeadmasterNip: settings.signer_nip || '197504081998032003',
    schoolHeadmasterTitle: settings.signer_title || 'Kepala Sekolah',
    schoolSignatureUrl: settings.signature_image_path || settings.digital_signature_path || '',
    schoolStampUrl: settings.stamp_image_path || settings.stamp_path || '',
    cityName: settings.city_name || 'Jakarta',
    teacherName: payload.teacherName || sortedMeetings[0]?.teacherName || '',
    teacherNip: (payload.teacherNip ?? sortedMeetings[0]?.teacherNip) || '',
    teacherRoleLabel: 'Guru Mata Pelajaran',
    dateLabel: formatTanggalIndonesia(docDateISO),
  });

  const [leftSigBuf, leftStampBuf, rightSigBuf, rightStampBuf] = await Promise.all([
    resolvedSig.leftBlock.showSignatureImg ? resolveImageData(resolvedSig.leftBlock.signatureUrl) : Promise.resolve(null),
    resolvedSig.leftBlock.showStampImg ? resolveImageData(resolvedSig.leftBlock.stampUrl) : Promise.resolve(null),
    resolvedSig.rightBlock.showSignatureImg ? resolveImageData(resolvedSig.rightBlock.signatureUrl) : Promise.resolve(null),
    resolvedSig.rightBlock.showStampImg ? resolveImageData(resolvedSig.rightBlock.stampUrl) : Promise.resolve(null),
  ]);

  const titleHeightPt = 86;
  const headerHeightPt = Math.max(20, baseFontSize * 2.2);
  const rowHeightPt = Math.max(14, template.rowHeightPx * 0.75 * (template.scalePercent / 100));
  const summaryReservePt = template.showTotals ? 56 : 12;
  const sigReservePt = template.showSignatures ? 115 : 16;

  const pages = paginateRowsForPaper(sortedMeetings, {
    contentHeightPt: dims.contentHeightPt,
    firstPageHeaderPt: titleHeightPt,
    tableHeaderPt: headerHeightPt,
    rowHeightPt,
    summaryAndSignaturePt: summaryReservePt + sigReservePt,
    repeatHeader: template.repeatHeader !== false,
  });

  const activeColKeys =
    template.visibleColumns && template.visibleColumns.length > 0
      ? template.visibleColumns
      : ['no', 'tanggal', 'hari', 'kelas', 'jam_ke', 'jumlah_jp', 'jam_mulai', 'jam_selesai', 'status', 'keterangan'];

  const customWidths = activeColKeys.map((k) => template.columnWidths?.[k] || DEFAULT_COLUMN_WIDTHS[k] || 60);
  const weightSum = customWidths.reduce((a, b) => a + b, 0) || 1;
  const colWidths = customWidths.map((w) => (w / weightSum) * contentW);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [pageWidth, pageHeight],
      margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight },
      bufferPages: true,
      info: {
        Title: payload.titleText || 'Daftar Hadir Guru Mata Pelajaran',
        Author: settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI',
        Subject: `NPSN ${settings.npsn || '20202080'} · ${dims.label}`,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const drawTitleAndMeta = (startY: number): number => {
      let y = startY;
      const titleAlign = template.titleAlign === 'left' ? 'left' : 'center';
      doc.font(fontBold).fontSize(Math.min(16, baseFontSize + 4)).fillColor('#000000').text(
        (payload.titleText || 'DAFTAR HADIR GURU MATA PELAJARAN').toUpperCase(),
        mLeft,
        y,
        { width: contentW, align: titleAlign },
      );
      y = doc.y + 1;
      doc.font(fontBold).fontSize(Math.min(14, baseFontSize + 2.5)).text(
        (payload.subtitleText || `TAHUN PELAJARAN ${payload.academicYearName || '2026/2027'}`).toUpperCase(),
        mLeft,
        y,
        { width: contentW, align: titleAlign },
      );
      y = doc.y + 1;
      doc.font(fontBold).fontSize(Math.min(13, baseFontSize + 1.5)).text(
        (payload.schoolNameText || settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI').toUpperCase(),
        mLeft,
        y,
        { width: contentW, align: titleAlign },
      );
      y = doc.y + 8;

      const metaFont = Math.max(8, baseFontSize);
      doc.font(fontBold).fontSize(metaFont);
      const colMid = mLeft + contentW * 0.56;
      doc.text(`NAMA GURU       : ${payload.teacherName || sortedMeetings[0]?.teacherName || 'Semua Guru'}`, mLeft, y, {
        width: contentW * 0.54,
        lineBreak: false,
      });
      doc.text(`BULAN : ${payload.monthLabel || 'Semua Bulan'}`, colMid, y, {
        width: contentW * 0.44,
        lineBreak: false,
      });
      y += metaFont + 3;
      doc.text(`MATA PELAJARAN  : ${payload.subjectName || sortedMeetings[0]?.subjectName || 'Semua Mata Pelajaran'}`, mLeft, y, {
        width: contentW * 0.54,
        lineBreak: false,
      });
      doc.text(`TAHUN : ${payload.yearLabel || String(sortedMeetings[0]?.year || 2026)}`, colMid, y, {
        width: contentW * 0.44,
        lineBreak: false,
      });
      return y + metaFont + 8;
    };

    const drawTableHeader = (y: number): number => {
      doc.save();
      doc.lineWidth(0.9).rect(mLeft, y, contentW, headerHeightPt).fillAndStroke('#F1F5F9', '#000000');
      let x = mLeft;
      doc.fillColor('#000000').font(fontBold).fontSize(Math.max(7, baseFontSize - 0.5));
      activeColKeys.forEach((key, idx) => {
        if (idx > 0) {
          doc.moveTo(x, y).lineTo(x, y + headerHeightPt).stroke('#000000');
        }
        const label = SUBJECT_TEACHER_COLUMN_LABELS[key] || key.toUpperCase();
        doc.text(label, x + 2, y + Math.max(3, (headerHeightPt - baseFontSize) / 2), {
          width: colWidths[idx] - 4,
          align: 'center',
          ellipsis: true,
          lineBreak: false,
        });
        x += colWidths[idx];
      });
      doc.restore();
      return y + headerHeightPt;
    };

    let runningNo = 1;
    let currentY = mTop;

    pages.forEach((pageSlice, pageIdx) => {
      if (pageIdx > 0) {
        doc.addPage({ size: [pageWidth, pageHeight], margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight } });
        currentY = mTop;
      }

      if (pageIdx === 0) {
        currentY = drawTitleAndMeta(currentY);
      }

      if (pageSlice.showHeader) {
        currentY = drawTableHeader(currentY);
      }

      if (pageSlice.rows.length === 0 && pageIdx === 0) {
        doc.save();
        doc.lineWidth(0.6).rect(mLeft, currentY, contentW, rowHeightPt).stroke('#000000');
        doc.font(fontBase).fontSize(baseFontSize).fillColor('#475569').text(
          'Belum ada catatan pertemuan mengajar untuk filter yang dipilih.',
          mLeft + 4,
          currentY + Math.max(2, (rowHeightPt - baseFontSize) / 2),
          { width: contentW - 8, align: 'center', lineBreak: false },
        );
        doc.restore();
        currentY += rowHeightPt;
      } else {
        pageSlice.rows.forEach((row) => {
          doc.save();
          doc.lineWidth(0.6).rect(mLeft, currentY, contentW, rowHeightPt).stroke('#000000');
          let x = mLeft;
          doc.font(fontBase).fontSize(Math.max(7, baseFontSize - 0.5)).fillColor('#000000');
          const notesText = row.substituteTeacherName
            ? `Pengganti: ${row.substituteTeacherName}${row.notes ? ` · ${row.notes}` : ''}`
            : row.notes || '-';

          const cellMap: Record<string, { text: string; align: 'center' | 'left' }> = {
            no: { text: String(runningNo), align: 'center' },
            tanggal: { text: row.sessionDate, align: 'center' },
            hari: { text: row.dayName, align: 'center' },
            kelas: { text: row.className, align: 'center' },
            jam_ke: { text: row.teachingHour, align: 'center' },
            jumlah_jp: { text: String(row.jpCount), align: 'center' },
            jam_mulai: { text: row.startTime, align: 'center' },
            jam_selesai: { text: row.endTime, align: 'center' },
            status: { text: row.status, align: 'center' },
            keterangan: { text: notesText, align: 'left' },
          };

          activeColKeys.forEach((key, colIdx) => {
            if (colIdx > 0) {
              doc.moveTo(x, currentY).lineTo(x, currentY + rowHeightPt).stroke('#000000');
            }
            const cell = cellMap[key] || { text: '-', align: 'center' };
            doc.text(cell.text, x + 3, currentY + Math.max(2, (rowHeightPt - baseFontSize) / 2), {
              width: colWidths[colIdx] - 6,
              align: cell.align,
              ellipsis: true,
              lineBreak: false,
            });
            x += colWidths[colIdx];
          });
          doc.restore();
          currentY += rowHeightPt;
          runningNo++;
        });
      }
    });

    const neededFinalHeight = (template.showTotals ? 52 : 0) + (template.showSignatures ? 112 : 0);
    if (currentY + neededFinalHeight > pageHeight - mBottom - 10) {
      doc.addPage({ size: [pageWidth, pageHeight], margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight } });
      currentY = mTop;
    }

    if (template.showTotals) {
      currentY += 8;
      doc.save();
      doc.lineWidth(0.75).rect(mLeft, currentY, contentW, 38).fillAndStroke('#F8FAFC', '#000000');
      doc.fillColor('#000000').font(fontBold).fontSize(Math.max(7.5, baseFontSize - 0.5));
      doc.text(
        `REKAPITULASI PERTEMUAN: Total Pertemuan = ${recap.summary.totalMeetings}   |   Total Jam Pelajaran (JP) = ${recap.summary.totalJp} JP   |   Kelas Diajar = ${recap.summary.uniqueClassCount} Kelas`,
        mLeft + 8,
        currentY + 6,
        { width: contentW - 16, lineBreak: false },
      );
      doc.font(fontBase).fontSize(Math.max(7.2, baseFontSize - 0.8)).text(
        `Rincian Status: Hadir (${recap.summary.hadirCount}) · Sakit (${recap.summary.sakitCount}) · Izin (${recap.summary.izinCount}) · Alpa (${recap.summary.alpaCount}) · Dinas/Tugas (${recap.summary.dinasCount}) · Digantikan (${recap.summary.substitutedCount})`,
        mLeft + 8,
        currentY + 20,
        { width: contentW - 16, lineBreak: false },
      );
      doc.restore();
      currentY += 44;
    }

    if (template.showSignatures) {
      const sigY = currentY + Math.max(8, (resolvedSig.sectionGapPx || 24) * 0.45);
      const sigFontSize = Math.max(8, Math.min(11.5, baseFontSize));
      const gapPt = Math.max(24, resolvedSig.signatureHeightPx * 0.72);
      const leftX = mLeft + 24;
      const rightX = pageWidth - mRight - 200;

      doc.font(fontBase).fontSize(sigFontSize).fillColor('#000000');
      if (resolvedSig.leftBlock.topLine) {
        doc.text(resolvedSig.leftBlock.topLine, leftX, sigY, { width: 190, lineBreak: false });
      }
      if (resolvedSig.leftBlock.showTitle && resolvedSig.leftBlock.title) {
        doc.text(resolvedSig.leftBlock.title, leftX, sigY + sigFontSize + 2, { width: 190, lineBreak: false });
      }

      if (resolvedSig.rightBlock.topLine) {
        doc.text(resolvedSig.rightBlock.topLine, rightX, sigY, { width: 190, lineBreak: false });
      }
      if (resolvedSig.rightBlock.showTitle && resolvedSig.rightBlock.title) {
        doc.text(resolvedSig.rightBlock.title, rightX, sigY + sigFontSize + 2, { width: 190, lineBreak: false });
      }

      const sigMediaY = sigY + (sigFontSize + 2) * 2 + 2;
      if (leftStampBuf) {
        try {
          doc.image(leftStampBuf, leftX + 26, sigMediaY - 4, { fit: [64, Math.max(28, gapPt + 10)] });
        } catch {
          // ignore invalid image buffer
        }
      }
      if (leftSigBuf) {
        try {
          doc.image(leftSigBuf, leftX + 2, sigMediaY, { fit: [resolvedSig.signatureSizePx || 72, Math.max(24, gapPt)] });
        } catch {
          // ignore invalid image buffer
        }
      }
      if (rightStampBuf) {
        try {
          doc.image(rightStampBuf, rightX + 26, sigMediaY - 4, { fit: [64, Math.max(28, gapPt + 10)] });
        } catch {
          // ignore invalid image buffer
        }
      }
      if (rightSigBuf) {
        try {
          doc.image(rightSigBuf, rightX + 2, sigMediaY, { fit: [resolvedSig.signatureSizePx || 72, Math.max(24, gapPt)] });
        } catch {
          // ignore invalid image buffer
        }
      }

      const nameY = sigMediaY + gapPt;
      if (resolvedSig.leftBlock.showName && resolvedSig.leftBlock.name) {
        doc.font(fontBold).fontSize(sigFontSize).text(resolvedSig.leftBlock.name, leftX, nameY, {
          width: 210,
          underline: true,
          lineBreak: false,
        });
      }
      if (resolvedSig.leftBlock.showNip && resolvedSig.leftBlock.nipLine) {
        doc.font(fontBase).fontSize(sigFontSize).text(resolvedSig.leftBlock.nipLine, leftX, nameY + sigFontSize + 2, {
          width: 210,
          lineBreak: false,
        });
      }

      if (resolvedSig.rightBlock.showName && resolvedSig.rightBlock.name) {
        doc.font(fontBold).fontSize(sigFontSize).text(resolvedSig.rightBlock.name, rightX, nameY, {
          width: 210,
          underline: true,
          lineBreak: false,
        });
      }
      if (resolvedSig.rightBlock.showNip && resolvedSig.rightBlock.nipLine) {
        doc.font(fontBase).fontSize(sigFontSize).text(resolvedSig.rightBlock.nipLine, rightX, nameY + sigFontSize + 2, {
          width: 210,
          lineBreak: false,
        });
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(7).fillColor('#64748B').text(
        `${dims.label} · Halaman ${i + 1} dari ${range.count}`,
        mLeft,
        pageHeight - Math.max(12, mBottom - 8),
        { width: contentW, align: 'right', lineBreak: false },
      );
    }

    doc.end();
  });
}

export interface DailyAttendanceConfigurablePayload {
  academicYearName: string;
  className: string;
  homeroomTeacher: string;
  homeroomNip?: string | null;
  year: number;
  month: number;
  daysInMonth: number;
  holidays: Record<number, { is_holiday: boolean; notes?: string }>;
  rows: Array<{
    nis: string;
    full_name: string;
    dayMap: Record<number, string>;
    sakit: number;
    izin: number;
    alpha: number;
  }>;
  template: PrintTemplateConfig;
  signatureConfig: SignatureConfig;
  settings: Record<string, string>;
}

export async function generateDailyAttendanceConfigurablePdf(payload: DailyAttendanceConfigurablePayload): Promise<Buffer> {
  const template: PrintTemplateConfig = {
    ...createDefaultPrintTemplate('daily_student'),
    ...(payload.template || {}),
  };
  const signatureConfig: SignatureConfig = payload.signatureConfig || createDefaultSignatureConfig('daily_student');
  const settings: Record<string, string> = payload.settings || {};
  const dims = resolvePhysicalPaperDimensions(template);
  const pageWidth = dims.widthPt;
  const pageHeight = dims.heightPt;
  const mTop = mmToPt(Math.max(5, template.marginTopMm));
  const mBottom = mmToPt(Math.max(5, template.marginBottomMm));
  const mLeft = mmToPt(Math.max(5, template.marginLeftMm));
  const mRight = mmToPt(Math.max(5, template.marginRightMm));
  const contentW = Math.max(220, pageWidth - mLeft - mRight);

  const fontBase = template.fontFamily === 'sans' ? 'Helvetica' : 'Times-Roman';
  const fontBold = template.fontFamily === 'sans' ? 'Helvetica-Bold' : 'Times-Bold';
  const baseFontSize = Math.max(6, Math.min(11, template.fontSizePt * (template.scalePercent / 100)));

  const docDateISO = `${payload.year}-${String(payload.month).padStart(2, '0')}-${String(payload.daysInMonth).padStart(2, '0')}`;
  const resolvedSig = resolveSignatureBlocks(signatureConfig, {
    schoolHeadmasterName: settings.signer_name || 'SUKAESIH, S.Pd',
    schoolHeadmasterNip: settings.signer_nip || '197504081998032003',
    schoolHeadmasterTitle: settings.signer_title || 'Kepala Sekolah',
    schoolSignatureUrl: settings.signature_image_path || settings.digital_signature_path || '',
    schoolStampUrl: settings.stamp_image_path || settings.stamp_path || '',
    cityName: settings.city_name || 'Jakarta',
    teacherName: payload.homeroomTeacher || '',
    teacherNip: payload.homeroomNip || '',
    teacherRoleLabel: `Wali Kelas ${payload.className}`,
    dateLabel: formatTanggalIndonesia(docDateISO),
  });

  const [leftSigBuf, leftStampBuf, rightSigBuf, rightStampBuf] = await Promise.all([
    resolvedSig.leftBlock.showSignatureImg ? resolveImageData(resolvedSig.leftBlock.signatureUrl) : Promise.resolve(null),
    resolvedSig.leftBlock.showStampImg ? resolveImageData(resolvedSig.leftBlock.stampUrl) : Promise.resolve(null),
    resolvedSig.rightBlock.showSignatureImg ? resolveImageData(resolvedSig.rightBlock.signatureUrl) : Promise.resolve(null),
    resolvedSig.rightBlock.showStampImg ? resolveImageData(resolvedSig.rightBlock.stampUrl) : Promise.resolve(null),
  ]);

  const rowHeightPt = Math.max(11, template.rowHeightPx * 0.72 * (template.scalePercent / 100));
  const headerH = 24;
  const pages = paginateRowsForPaper(payload.rows, {
    contentHeightPt: dims.contentHeightPt,
    firstPageHeaderPt: 58,
    tableHeaderPt: headerH,
    rowHeightPt,
    summaryAndSignaturePt: template.showSignatures ? 95 : 14,
    repeatHeader: template.repeatHeader !== false,
  });

  const colNo = 20;
  const colNis = 36;
  const colName = Math.max(110, Math.min(190, contentW * 0.24));
  const colSum = template.showTotals ? 15 * 3 : 0;
  const dayColW = Math.max(8, (contentW - colNo - colNis - colName - colSum) / payload.daysInMonth);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [pageWidth, pageHeight],
      margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight },
      bufferPages: true,
      info: {
        Title: `Daftar Hadir Siswa Kelas ${payload.className}`,
        Author: settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI',
        Subject: dims.label,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const drawHeader = (y: number): number => {
      doc.save();
      doc.lineWidth(0.9).rect(mLeft, y, contentW, headerH).fillAndStroke('#F8FAFC', '#000000');
      let x = mLeft;
      doc.fillColor('#000000').font(fontBold).fontSize(Math.max(6, baseFontSize - 1));
      doc.text('NO', x, y + 8, { width: colNo, align: 'center', lineBreak: false });
      x += colNo;
      doc.moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');
      doc.text('NO INDUK', x, y + 8, { width: colNis, align: 'center', lineBreak: false });
      x += colNis;
      doc.moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');
      doc.text('NAMA', x + 4, y + 8, { width: colName - 8, align: 'center', lineBreak: false });
      x += colName;
      doc.moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');
      const monthName = formatIndonesianMonthYear(payload.year, payload.month).toUpperCase();
      doc.text(`BULAN : ${monthName}`, x + 4, y + 3, { width: dayColW * payload.daysInMonth - 8, align: 'left', lineBreak: false });
      doc.moveTo(x, y + 12).lineTo(x + dayColW * payload.daysInMonth + colSum, y + 12).stroke('#000000');
      for (let d = 1; d <= payload.daysInMonth; d++) {
        if (d > 1) doc.moveTo(x, y + 12).lineTo(x, y + headerH).stroke('#000000');
        doc.fontSize(Math.max(5.2, baseFontSize - 1.5)).text(String(d), x, y + 14.5, {
          width: dayColW,
          align: 'center',
          lineBreak: false,
        });
        x += dayColW;
      }
      if (template.showTotals) {
        doc.moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');
        doc.fontSize(Math.max(5.5, baseFontSize - 1.2)).text('JUMLAH', x, y + 3, { width: colSum, align: 'center', lineBreak: false });
        ['S', 'I', 'A'].forEach((lbl, i) => {
          if (i > 0) doc.moveTo(x, y + 12).lineTo(x, y + headerH).stroke('#000000');
          doc.text(lbl, x, y + 14.5, { width: 15, align: 'center', lineBreak: false });
          x += 15;
        });
      }
      doc.restore();
      return y + headerH;
    };

    let rowNum = 1;
    let curY = mTop;
    pages.forEach((slice, pageIdx) => {
      if (pageIdx > 0) {
        doc.addPage({ size: [pageWidth, pageHeight], margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight } });
        curY = mTop;
      }
      if (pageIdx === 0) {
        doc.font(fontBold).fontSize(13).fillColor('#000000').text('DAFTAR HADIR SISWA', mLeft, curY, { width: contentW, align: 'center' });
        doc.font(fontBold).fontSize(11).text(`TAHUN PELAJARAN ${payload.academicYearName}`, mLeft, doc.y + 1, { width: contentW, align: 'center' });
        doc.font(fontBold).fontSize(10).text(`KELAS : ${payload.className}`, mLeft, doc.y + 3, { width: contentW, align: 'right' });
        curY = doc.y + 6;
      }
      if (slice.showHeader) {
        curY = drawHeader(curY);
      }
      slice.rows.forEach((st) => {
        doc.save();
        doc.lineWidth(0.55).rect(mLeft, curY, contentW, rowHeightPt).stroke('#000000');
        let x = mLeft;
        const ty = curY + Math.max(1.8, (rowHeightPt - baseFontSize) / 2);
        doc.font(fontBase).fontSize(Math.max(6, baseFontSize - 0.8)).fillColor('#000000');
        doc.text(String(rowNum), x, ty, { width: colNo, align: 'center', lineBreak: false });
        x += colNo;
        doc.moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');
        doc.text(st.nis, x, ty, { width: colNis, align: 'center', lineBreak: false });
        x += colNis;
        doc.moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');
        doc.text(st.full_name, x + 3, ty, { width: colName - 6, align: 'left', ellipsis: true, lineBreak: false });
        x += colName;
        doc.moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');

        for (let d = 1; d <= payload.daysInMonth; d++) {
          if (d > 1) doc.moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');
          const dow = new Date(Date.UTC(payload.year, payload.month - 1, d)).getUTCDay();
          const isHol = dow === 0 || dow === 6 || Boolean(payload.holidays[d]?.is_holiday);
          if (isHol && template.showHolidaysGray) {
            doc.save();
            doc.rect(x + 0.3, curY + 0.3, dayColW - 0.6, rowHeightPt - 0.6).fill('#E2E8F0');
            doc.restore();
          } else {
            const val = st.dayMap[d] || '';
            if (val && val !== 'LIBUR') {
              doc.fillColor('#000000').text(val === 'H' ? '•' : val, x, ty, {
                width: dayColW,
                align: 'center',
                lineBreak: false,
              });
            }
          }
          x += dayColW;
        }
        if (template.showTotals) {
          [st.sakit, st.izin, st.alpha].forEach((cnt) => {
            doc.moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');
            doc.fillColor('#000000').text(cnt > 0 ? String(cnt) : '', x, ty, { width: 15, align: 'center', lineBreak: false });
            x += 15;
          });
        }
        doc.restore();
        curY += rowHeightPt;
        rowNum++;
      });
    });

    if (template.showSignatures) {
      if (curY + 95 > pageHeight - mBottom) {
        doc.addPage({ size: [pageWidth, pageHeight], margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight } });
        curY = mTop;
      }
      const sigY = curY + Math.max(8, (resolvedSig.sectionGapPx || 20) * 0.4);
      const sigFont = Math.max(7.5, Math.min(11, baseFontSize));
      const gapPt = Math.max(22, resolvedSig.signatureHeightPx * 0.68);
      const leftX = mLeft + 36;
      const rightX = pageWidth - mRight - 200;

      doc.font(fontBase).fontSize(sigFont).fillColor('#000000');
      if (resolvedSig.leftBlock.topLine) doc.text(resolvedSig.leftBlock.topLine, leftX, sigY, { lineBreak: false });
      if (resolvedSig.leftBlock.showTitle && resolvedSig.leftBlock.title) doc.text(resolvedSig.leftBlock.title, leftX, sigY + sigFont + 2, { lineBreak: false });
      if (resolvedSig.rightBlock.topLine) doc.text(resolvedSig.rightBlock.topLine, rightX, sigY, { lineBreak: false });
      if (resolvedSig.rightBlock.showTitle && resolvedSig.rightBlock.title) doc.text(resolvedSig.rightBlock.title, rightX, sigY + sigFont + 2, { lineBreak: false });

      const sigMediaY = sigY + (sigFont + 2) * 2 + 2;
      if (leftStampBuf) try { doc.image(leftStampBuf, leftX + 24, sigMediaY - 4, { fit: [60, Math.max(26, gapPt + 8)] }); } catch { /* ignore */ }
      if (leftSigBuf) try { doc.image(leftSigBuf, leftX, sigMediaY, { fit: [resolvedSig.signatureSizePx || 72, Math.max(22, gapPt)] }); } catch { /* ignore */ }
      if (rightStampBuf) try { doc.image(rightStampBuf, rightX + 24, sigMediaY - 4, { fit: [60, Math.max(26, gapPt + 8)] }); } catch { /* ignore */ }
      if (rightSigBuf) try { doc.image(rightSigBuf, rightX, sigMediaY, { fit: [resolvedSig.signatureSizePx || 72, Math.max(22, gapPt)] }); } catch { /* ignore */ }

      const nameY = sigMediaY + gapPt;
      if (resolvedSig.leftBlock.showName && resolvedSig.leftBlock.name) {
        doc.font(fontBold).text(resolvedSig.leftBlock.name, leftX, nameY, { underline: true, lineBreak: false });
      }
      if (resolvedSig.leftBlock.showNip && resolvedSig.leftBlock.nipLine) {
        doc.font(fontBase).text(resolvedSig.leftBlock.nipLine, leftX, nameY + sigFont + 2, { lineBreak: false });
      }
      if (resolvedSig.rightBlock.showName && resolvedSig.rightBlock.name) {
        doc.font(fontBold).text(resolvedSig.rightBlock.name, rightX, nameY, { underline: true, lineBreak: false });
      }
      if (resolvedSig.rightBlock.showNip && resolvedSig.rightBlock.nipLine) {
        doc.font(fontBase).text(resolvedSig.rightBlock.nipLine, rightX, nameY + sigFont + 2, { lineBreak: false });
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(7).fillColor('#64748B').text(
        `${dims.label} · Halaman ${i + 1} dari ${range.count}`,
        mLeft,
        pageHeight - Math.max(12, mBottom - 8),
        { width: contentW, align: 'right', lineBreak: false },
      );
    }

    doc.end();
  });
}

export interface SubjectStudentDocPdfPayload {
  academicYearName: string;
  semester: string;
  className: string;
  subjectName: string;
  subjectCode?: string | null;
  teacherName: string;
  teacherNip?: string | null;
  month: number;
  year: number;
  datesConfig: SubjectAttendanceDateColumn[];
  students: Array<{
    student_id: number;
    nis: string;
    full_name: string;
  }>;
  attendanceRecords: Record<string, Record<string, AttendanceMark>>;
  paperConfig: SubjectAttendancePaperConfig;
  signatureConfig?: SignatureConfig;
  settings: Record<string, string>;
}

export async function generateSubjectStudentDocPdf(payload: SubjectStudentDocPdfPayload): Promise<Buffer> {
  const settings = payload.settings || {};
  const dates = payload.datesConfig || [];
  const students = payload.students || [];
  const longestName = students.reduce((max, s) => Math.max(max, (s.full_name || '').length), 24);
  const layout = resolveSubjectStudentLayout(payload.paperConfig, Math.max(1, dates.length), longestName);

  const mTop = mmToPt(Math.max(4, payload.paperConfig.marginTopMm || 10));
  const mBottom = mmToPt(Math.max(4, payload.paperConfig.marginBottomMm || 10));
  const mLeft = mmToPt(Math.max(4, payload.paperConfig.marginLeftMm || 10));
  const mRight = mmToPt(Math.max(4, payload.paperConfig.marginRightMm || 10));
  const pageWidth = layout.paperWidthPt;
  const pageHeight = layout.paperHeightPt;
  const contentW = layout.contentWidthPt;

  const fontBase = payload.paperConfig.fontFamily === 'sans' ? 'Helvetica' : 'Times-Roman';
  const fontBold = payload.paperConfig.fontFamily === 'sans' ? 'Helvetica-Bold' : 'Times-Bold';
  const bodyFont = layout.bodyFontSizePt;
  const headerFont = layout.headerFontSizePt;
  const rowHeightPt = layout.rowHeightPt;

  const sigCfg = payload.signatureConfig || createDefaultSignatureConfig('subject_teacher');
  const lastDateISO =
    dates.length > 0
      ? dates[dates.length - 1].date
      : `${payload.year}-${String(payload.month).padStart(2, '0')}-${String(new Date(payload.year, payload.month, 0).getDate()).padStart(2, '0')}`;

  const resolvedSig = resolveSignatureBlocks(sigCfg, {
    schoolHeadmasterName: settings.signer_name || 'SUKAESIH, S.Pd',
    schoolHeadmasterNip: settings.signer_nip || '197504081998032003',
    schoolHeadmasterTitle: settings.signer_title || 'Kepala Sekolah',
    schoolSignatureUrl: settings.signature_image_path || settings.digital_signature_path || '',
    schoolStampUrl: settings.stamp_image_path || settings.stamp_path || '',
    cityName: settings.city_name || 'Jakarta',
    teacherName: payload.teacherName || '',
    teacherNip: payload.teacherNip || '',
    teacherRoleLabel: 'Guru Mata Pelajaran',
    dateLabel: formatTanggalIndonesia(lastDateISO),
  });

  const [leftSigBuf, leftStampBuf, rightSigBuf, rightStampBuf] = await Promise.all([
    resolvedSig.leftBlock.showSignatureImg ? resolveImageData(resolvedSig.leftBlock.signatureUrl) : Promise.resolve(null),
    resolvedSig.leftBlock.showStampImg ? resolveImageData(resolvedSig.leftBlock.stampUrl) : Promise.resolve(null),
    resolvedSig.rightBlock.showSignatureImg ? resolveImageData(resolvedSig.rightBlock.signatureUrl) : Promise.resolve(null),
    resolvedSig.rightBlock.showStampImg ? resolveImageData(resolvedSig.rightBlock.stampUrl) : Promise.resolve(null),
  ]);

  const monthTitle = formatMonthsSpanLabel(dates, payload.month, payload.year);
  const ayDisplay = (payload.academicYearName || '2026/2027').replace('/', '/ ');
  const romanClass = formatRomanClassLabel(payload.className);
  const schoolName = (settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI').toUpperCase();

  const headerH = 26;
  const firstPageMetaH = 74;
  const sigHeightPt = 92;

  const pages = paginateRowsForPaper(students, {
    contentHeightPt: layout.contentHeightPt,
    firstPageHeaderPt: firstPageMetaH,
    tableHeaderPt: headerH,
    rowHeightPt,
    summaryAndSignaturePt: sigHeightPt,
    repeatHeader: true,
  });

  const hasAnyMark = students.some((st) => {
    const recap = computeStudentAttendanceRecap(payload.attendanceRecords[String(st.student_id)], dates);
    return recap.filledCount > 0;
  });

  const dateColumnsAreaW = layout.dateColPt * Math.max(1, dates.length);
  const sumTotalW = layout.sumColPt * 4;
  const tableTotalW = layout.colNoPt + layout.colNisPt + layout.colNamePt + dateColumnsAreaW + sumTotalW;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [pageWidth, pageHeight],
      margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight },
      bufferPages: true,
      info: {
        Title: `Daftar Hadir Siswa ${payload.subjectName} Kelas ${payload.className}`,
        Author: schoolName,
        Subject: layout.label,
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const drawDocTitle = (startY: number): number => {
      let y = startY;
      doc.font(fontBold).fontSize(Math.min(15, bodyFont + 5)).fillColor('#000000').text(
        'DAFTAR HADIR SISWA',
        mLeft,
        y,
        { width: contentW, align: 'center' },
      );
      y = doc.y + 1;
      doc.font(fontBold).fontSize(Math.min(13, bodyFont + 3.5)).text(
        `TAHUN PELAJARAN ${ayDisplay}`,
        mLeft,
        y,
        { width: contentW, align: 'center' },
      );
      y = doc.y + 1;
      doc.font(fontBase).fontSize(Math.max(7.5, bodyFont - 0.5)).text(
        `${schoolName} · NPSN ${settings.npsn || '20202080'}`,
        mLeft,
        y,
        { width: contentW, align: 'center' },
      );
      y = doc.y + 6;

      // Meta row matching PDF: left = Guru & Mapel, right = KELAS : VI D
      const metaFont = Math.max(8, bodyFont);
      doc.font(fontBold).fontSize(metaFont);
      doc.text(`MATA PELAJARAN : ${payload.subjectName}`, mLeft, y, {
        width: contentW * 0.68,
        lineBreak: false,
      });
      doc.font(fontBold).fontSize(Math.min(13, bodyFont + 3)).text(`KELAS : ${romanClass}`, mLeft + contentW * 0.68, y - 1, {
        width: contentW * 0.32,
        align: 'right',
        lineBreak: false,
      });
      y += metaFont + 3;
      doc.font(fontBase).fontSize(metaFont).text(
        `Guru Mata Pelajaran : ${payload.teacherName || '-'}${payload.teacherNip ? ` (NIP. ${payload.teacherNip})` : ''}`,
        mLeft,
        y,
        { width: contentW * 0.72, lineBreak: false },
      );
      doc.font(fontBase).fontSize(metaFont).text(
        `Semester ${payload.semester}`,
        mLeft + contentW * 0.72,
        y,
        { width: contentW * 0.28, align: 'right', lineBreak: false },
      );
      return y + metaFont + 5;
    };

    const drawTableHeader = (y: number): number => {
      doc.save();
      doc.lineWidth(1.2).rect(mLeft, y, tableTotalW, headerH).fillAndStroke('#FFFFFF', '#000000');
      let x = mLeft;
      doc.fillColor('#000000').font(fontBold).fontSize(Math.max(5.8, headerFont - 0.5));

      // NO ABS
      doc.text('NO', x, y + 4, { width: layout.colNoPt, align: 'center', lineBreak: false });
      doc.text('ABS', x, y + 14, { width: layout.colNoPt, align: 'center', lineBreak: false });
      x += layout.colNoPt;
      doc.lineWidth(0.7).moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');

      // NO INDUK
      doc.text('NO', x, y + 4, { width: layout.colNisPt, align: 'center', lineBreak: false });
      doc.text('INDUK', x, y + 14, { width: layout.colNisPt, align: 'center', lineBreak: false });
      x += layout.colNisPt;
      doc.moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');

      // NAMA
      doc.text('NAMA', x + 4, y + 9, { width: layout.colNamePt - 8, align: 'center', lineBreak: false });
      x += layout.colNamePt;
      doc.lineWidth(1.2).moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');

      // BULAN : ... spanning active date columns
      const datesStartX = x;
      doc.fontSize(Math.max(6, headerFont - 0.3)).text(`BULAN : ${monthTitle}`, datesStartX + 4, y + 2.5, {
        width: dateColumnsAreaW - 8,
        align: 'left',
        lineBreak: false,
      });
      doc.lineWidth(0.7).moveTo(datesStartX, y + 13).lineTo(mLeft + tableTotalW, y + 13).stroke('#000000');

      const dateTextSize = Math.max(5.0, Math.min(headerFont - 0.8, layout.dateColPt * 0.45));
      if (dates.length === 0) {
        doc.fontSize(dateTextSize).text('-', x, y + 15.5, { width: dateColumnsAreaW, align: 'center', lineBreak: false });
        x += dateColumnsAreaW;
      } else {
        dates.forEach((col, dIdx) => {
          if (dIdx > 0) {
            doc.moveTo(x, y + 13).lineTo(x, y + headerH).stroke('#000000');
          }
          doc.fontSize(dateTextSize).text(col.label, x, y + 15.5, {
            width: layout.dateColPt,
            align: 'center',
            lineBreak: false,
          });
          x += layout.dateColPt;
        });
      }

      // JUMLAH (H | S | I | A)
      doc.lineWidth(1.2).moveTo(x, y).lineTo(x, y + headerH).stroke('#000000');
      doc.fontSize(Math.max(5.5, headerFont - 0.8)).text('JUMLAH', x, y + 2.5, {
        width: sumTotalW,
        align: 'center',
        lineBreak: false,
      });
      ['H', 'S', 'I', 'A'].forEach((lbl, sIdx) => {
        if (sIdx > 0) doc.lineWidth(0.7).moveTo(x, y + 13).lineTo(x, y + headerH).stroke('#000000');
        doc.fontSize(Math.max(5.5, headerFont - 0.8)).text(lbl, x, y + 15.5, {
          width: layout.sumColPt,
          align: 'center',
          lineBreak: false,
        });
        x += layout.sumColPt;
      });

      doc.restore();
      return y + headerH;
    };

    let runningNo = 1;
    let curY = mTop;

    pages.forEach((slice, pageIdx) => {
      if (pageIdx > 0) {
        doc.addPage({ size: [pageWidth, pageHeight], margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight } });
        curY = mTop;
      }
      if (pageIdx === 0) {
        curY = drawDocTitle(curY);
      }
      if (slice.showHeader) {
        curY = drawTableHeader(curY);
      }
      if (slice.rows.length === 0 && pageIdx === 0) {
        doc.save();
        doc.lineWidth(0.6).rect(mLeft, curY, tableTotalW, rowHeightPt).stroke('#000000');
        doc.font(fontBase).fontSize(bodyFont).fillColor('#475569').text(
          'Belum ada siswa aktif terdaftar di kelas ini.',
          mLeft + 4,
          curY + Math.max(2, (rowHeightPt - bodyFont) / 2),
          { width: tableTotalW - 8, align: 'center', lineBreak: false },
        );
        doc.restore();
        curY += rowHeightPt;
      } else {
        slice.rows.forEach((st) => {
          doc.save();
          doc.lineWidth(0.6).rect(mLeft, curY, tableTotalW, rowHeightPt).stroke('#000000');
          // Outer thick left/right border feel
          doc.lineWidth(1.2).moveTo(mLeft, curY).lineTo(mLeft, curY + rowHeightPt).stroke('#000000');
          doc.lineWidth(1.2).moveTo(mLeft + tableTotalW, curY).lineTo(mLeft + tableTotalW, curY + rowHeightPt).stroke('#000000');

          let x = mLeft;
          const textY = curY + Math.max(1.8, (rowHeightPt - bodyFont) / 2);
          doc.font(fontBase).fontSize(bodyFont).fillColor('#000000');

          doc.text(String(runningNo), x, textY, { width: layout.colNoPt, align: 'center', lineBreak: false });
          x += layout.colNoPt;
          doc.lineWidth(0.6).moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');

          doc.text(st.nis || '-', x, textY, { width: layout.colNisPt, align: 'center', lineBreak: false });
          x += layout.colNisPt;
          doc.moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');

          // Auto-shrink name font subtly only if unusually long so student name is NEVER truncated with ellipsis!
          const nameAvailW = layout.colNamePt - 5;
          let nameFontSize = bodyFont;
          doc.font(fontBase).fontSize(nameFontSize);
          while (nameFontSize > 5.5 && doc.widthOfString(st.full_name || '') > nameAvailW) {
            nameFontSize -= 0.4;
            doc.fontSize(nameFontSize);
          }
          const nameY = curY + Math.max(1.8, (rowHeightPt - nameFontSize) / 2);
          doc.text(st.full_name || '-', x + 2.5, nameY, { width: nameAvailW, align: 'left', lineBreak: false });
          x += layout.colNamePt;
          doc.lineWidth(1.2).moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');

          const stMarks = payload.attendanceRecords[String(st.student_id)] || {};
          const markFontSize = Math.max(5.5, Math.min(bodyFont, layout.dateColPt * 0.58));
          const markY = curY + Math.max(1.8, (rowHeightPt - markFontSize) / 2);

          if (dates.length === 0) {
            x += dateColumnsAreaW;
          } else {
            dates.forEach((col, dIdx) => {
              if (dIdx > 0) doc.lineWidth(0.6).moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');
              const val = stMarks[col.date] || '';
              if (val) {
                doc.font(fontBold).fontSize(markFontSize).fillColor('#000000').text(val, x, markY, {
                  width: layout.dateColPt,
                  align: 'center',
                  lineBreak: false,
                });
              }
              x += layout.dateColPt;
            });
          }

          doc.lineWidth(1.2).moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');
          const recap = computeStudentAttendanceRecap(stMarks, dates);
          [recap.hadir, recap.sakit, recap.izin, recap.alpha].forEach((cnt, sIdx) => {
            if (sIdx > 0) doc.lineWidth(0.6).moveTo(x, curY).lineTo(x, curY + rowHeightPt).stroke('#000000');
            const label = cnt > 0 ? String(cnt) : hasAnyMark ? '0' : '';
            if (label) {
              doc.font(fontBold).fontSize(Math.max(5.8, bodyFont - 0.4)).fillColor('#000000').text(label, x, textY, {
                width: layout.sumColPt,
                align: 'center',
                lineBreak: false,
              });
            }
            x += layout.sumColPt;
          });

          doc.restore();
          curY += rowHeightPt;
          runningNo++;
        });
      }
    });

    // Signatures block matching reference PDF
    if (curY + sigHeightPt > pageHeight - mBottom) {
      doc.addPage({ size: [pageWidth, pageHeight], margins: { top: mTop, bottom: mBottom, left: mLeft, right: mRight } });
      curY = mTop;
    }

    const sigY = curY + 12;
    const sigFont = Math.max(8, Math.min(10.5, bodyFont + 0.5));
    const gapPt = Math.max(24, resolvedSig.signatureHeightPx * 0.68);
    const leftX = mLeft + Math.min(48, contentW * 0.08);
    const rightX = mLeft + tableTotalW - Math.min(200, contentW * 0.36);

    doc.font(fontBase).fontSize(sigFont).fillColor('#000000');
    doc.text(resolvedSig.leftBlock.topLine || 'Mengetahui,', leftX, sigY, { width: 190, lineBreak: false });
    doc.text(resolvedSig.leftBlock.title || 'Kepala Sekolah', leftX, sigY + sigFont + 2, { width: 190, lineBreak: false });

    doc.text(resolvedSig.rightBlock.topLine || `${settings.city_name || 'Jakarta'}, ${formatTanggalIndonesia(lastDateISO)}`, rightX, sigY, {
      width: 210,
      lineBreak: false,
    });
    doc.text(resolvedSig.rightBlock.title || 'Guru Mata Pelajaran', rightX, sigY + sigFont + 2, { width: 210, lineBreak: false });

    const sigMediaY = sigY + (sigFont + 2) * 2 + 2;
    if (leftStampBuf) try { doc.image(leftStampBuf, leftX + 24, sigMediaY - 4, { fit: [58, Math.max(24, gapPt + 8)] }); } catch { /* ignore */ }
    if (leftSigBuf) try { doc.image(leftSigBuf, leftX, sigMediaY, { fit: [resolvedSig.signatureSizePx || 70, Math.max(22, gapPt)] }); } catch { /* ignore */ }
    if (rightStampBuf) try { doc.image(rightStampBuf, rightX + 24, sigMediaY - 4, { fit: [58, Math.max(24, gapPt + 8)] }); } catch { /* ignore */ }
    if (rightSigBuf) try { doc.image(rightSigBuf, rightX, sigMediaY, { fit: [resolvedSig.signatureSizePx || 70, Math.max(22, gapPt)] }); } catch { /* ignore */ }

    const nameY = sigMediaY + gapPt;
    doc.font(fontBold).fontSize(sigFont).text(
      resolvedSig.leftBlock.name || settings.signer_name || 'SUKAESIH, S.Pd',
      leftX,
      nameY,
      { width: 200, underline: true, lineBreak: false },
    );
    doc.font(fontBase).fontSize(sigFont).text(
      resolvedSig.leftBlock.nipLine || `NIP. ${settings.signer_nip || '197504081998032003'}`,
      leftX,
      nameY + sigFont + 2,
      { width: 200, lineBreak: false },
    );

    doc.font(fontBold).fontSize(sigFont).text(
      resolvedSig.rightBlock.name || payload.teacherName || '........................................',
      rightX,
      nameY,
      { width: 210, underline: Boolean(payload.teacherName), lineBreak: false },
    );
    doc.font(fontBase).fontSize(sigFont).text(
      resolvedSig.rightBlock.nipLine || (payload.teacherNip ? `NIP. ${payload.teacherNip}` : 'NIP. .................................'),
      rightX,
      nameY + sigFont + 2,
      { width: 210, lineBreak: false },
    );

    doc.end();
  });
}
