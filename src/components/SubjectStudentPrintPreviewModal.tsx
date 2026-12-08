import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer, Save, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch, downloadSubjectStudentDocExcel, downloadSubjectStudentDocPdf } from '../api/client';
import type { SchoolSettings } from '../types';
import {
  computeStudentAttendanceRecap,
  formatMonthsSpanLabel,
  formatRomanClassLabel,
  INDONESIAN_MONTH_NAMES,
  resolveSubjectStudentLayout,
  type AttendanceMark,
  type SubjectAttendanceDateColumn,
  type SubjectAttendancePaperConfig,
  type SubjectOrientationMode,
  type SubjectPaperSize,
} from '../utils/subjectStudentAttendanceLogic';
import {
  createDefaultSignatureConfig,
  resolveSignatureBlocks,
  type SignatureConfig,
} from '../utils/signatureLogic';

export interface PreviewSubjectStudentRow {
  student_id: number;
  nis: string;
  full_name: string;
  gender?: 'L' | 'P';
}

interface SubjectStudentPrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  academicYearName: string;
  semester: 'Ganjil' | 'Genap';
  className: string;
  subjectName: string;
  subjectCode?: string | null;
  teacherName: string;
  teacherNip?: string | null;
  month: number;
  year: number;
  datesConfig: SubjectAttendanceDateColumn[];
  students: PreviewSubjectStudentRow[];
  attendanceRecords: Record<string, Record<string, AttendanceMark>>;
  paperConfig: SubjectAttendancePaperConfig;
  onUpdatePaperConfig: (next: SubjectAttendancePaperConfig, persist?: boolean) => Promise<void> | void;
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MM_TO_PX = 96 / 25.4;

export const SubjectStudentPrintPreviewModal: React.FC<SubjectStudentPrintPreviewModalProps> = ({
  open,
  onClose,
  academicYearName,
  semester,
  className,
  subjectName,
  subjectCode,
  teacherName,
  teacherNip,
  month,
  year,
  datesConfig,
  students,
  attendanceRecords,
  paperConfig,
  onUpdatePaperConfig,
  settings,
  notify,
}) => {
  const [localCfg, setLocalCfg] = useState<SubjectAttendancePaperConfig>(paperConfig);
  const [sigCfg, setSigCfg] = useState<SignatureConfig>(() => createDefaultSignatureConfig('subject_teacher'));
  const [zoomMode, setZoomMode] = useState<'fit' | 'actual'>('fit');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [savingPaper, setSavingPaper] = useState(false);

  useEffect(() => {
    setLocalCfg(paperConfig);
  }, [paperConfig, open]);

  useEffect(() => {
    if (!open) return;
    apiFetch<{ setting: SignatureConfig }>('/api/signature-settings/subject_teacher')
      .then((res) => {
        if (res.setting) setSigCfg(res.setting);
      })
      .catch(() => {});
  }, [open]);

  const longestNameLen = useMemo(
    () => students.reduce((m, s) => Math.max(m, (s.full_name || '').length), 24),
    [students],
  );

  const layout = useMemo(
    () => resolveSubjectStudentLayout(localCfg, Math.max(1, datesConfig.length), longestNameLen),
    [localCfg, datesConfig.length, longestNameLen],
  );

  const lastDateDisplay = useMemo(() => {
    if (datesConfig.length > 0) {
      const last = datesConfig[datesConfig.length - 1].date;
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(last);
      if (m) {
        return `${Number(m[3])} ${INDONESIAN_MONTH_NAMES[Number(m[2]) - 1] || ''} ${m[1]}`;
      }
    }
    const maxD = new Date(year, month, 0).getDate();
    return `${maxD} ${INDONESIAN_MONTH_NAMES[month - 1] || ''} ${year}`;
  }, [datesConfig, month, year]);

  const sigView = useMemo(
    () =>
      resolveSignatureBlocks(sigCfg, {
        schoolHeadmasterName: settings.signer_name || 'SUKAESIH, S.Pd',
        schoolHeadmasterNip: settings.signer_nip || '197504081998032003',
        schoolHeadmasterTitle: settings.signer_title || 'Kepala Sekolah',
        schoolSignatureUrl: settings.signature_image_path || '',
        schoolStampUrl: settings.stamp_image_path || '',
        cityName: settings.city_name || 'Jakarta',
        teacherName: teacherName || '',
        teacherNip: teacherNip || '',
        teacherRoleLabel: 'Guru Mata Pelajaran',
        dateLabel: lastDateDisplay,
      }),
    [sigCfg, settings, teacherName, teacherNip, lastDateDisplay],
  );

  const hasAnyMark = useMemo(
    () =>
      students.some(
        (st) => computeStudentAttendanceRecap(attendanceRecords[String(st.student_id)], datesConfig).filledCount > 0,
      ),
    [students, attendanceRecords, datesConfig],
  );

  if (!open) return null;

  const updateCfg = (patch: Partial<SubjectAttendancePaperConfig>) => {
    const next = { ...localCfg, ...patch };
    setLocalCfg(next);
    onUpdatePaperConfig(next, false);
  };

  const handleSavePaper = async () => {
    setSavingPaper(true);
    try {
      await onUpdatePaperConfig(localCfg, true);
      notify('success', 'Pengaturan ukuran kertas, orientasi, margin, dan skala tersimpan.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSavingPaper(false);
    }
  };

  const buildPayload = () => ({
    academicYearName,
    semester,
    className,
    subjectName,
    subjectCode,
    teacherName,
    teacherNip,
    month,
    year,
    datesConfig,
    students,
    attendanceRecords,
    paperConfig: localCfg,
    signatureConfig: sigCfg,
    settings,
  });

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const safeName = `Daftar_Hadir_${subjectName.replace(/\s+/g, '_')}_${className}.pdf`;
      await downloadSubjectStudentDocPdf(buildPayload(), safeName);
      notify('success', `PDF ${layout.label} berhasil diunduh.`);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleDownloadExcel = async () => {
    setDownloadingExcel(true);
    try {
      const safeName = `Daftar_Hadir_${subjectName.replace(/\s+/g, '_')}_${className}.xlsx`;
      await downloadSubjectStudentDocExcel(buildPayload(), safeName);
      notify('success', 'File Excel (.xlsx) siap diedit berhasil diunduh.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setDownloadingExcel(false);
    }
  };

  const monthTitle = formatMonthsSpanLabel(datesConfig, month, year);
  const ayDisplay = (academicYearName || '2026/2027').replace('/', '/ ');
  const romanClass = formatRomanClassLabel(className);
  const schoolName = (settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI').toUpperCase();
  const fontCss =
    localCfg.fontFamily === 'sans'
      ? "'DM Sans', Arial, sans-serif"
      : "'Times New Roman', Times, serif";

  const sheetWidthPx = layout.paperWidthMm * MM_TO_PX;
  const sheetMinHeightPx = layout.paperHeightMm * MM_TO_PX;
  const displayZoom = zoomMode === 'fit' ? Math.min(1, 960 / sheetWidthPx) : 1;

  // Proportional percentages so the preview HTML table NEVER overflows paper width
  const totalPt =
    layout.colNoPt +
    layout.colNisPt +
    layout.colNamePt +
    layout.dateColPt * Math.max(1, datesConfig.length) +
    layout.sumColPt * 4;
  const pct = (pt: number) => `${((pt / totalPt) * 100).toFixed(3)}%`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <style>{`
        @media print {
          @page {
            size: ${layout.paperWidthMm}mm ${layout.paperHeightMm}mm;
            margin: ${localCfg.marginTopMm}mm ${localCfg.marginRightMm}mm ${localCfg.marginBottomMm}mm ${localCfg.marginLeftMm}mm;
          }
          body * { visibility: hidden; }
          .subject-print-root, .subject-print-root * { visibility: visible; }
          .subject-print-root {
            position: absolute;
            left: 0;
            top: 0;
            width: 100% !important;
            transform: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
        }
      `}</style>

      <div className="bg-slate-100 rounded-xl w-full max-w-[1400px] max-h-[95vh] flex flex-col overflow-hidden print:max-h-none print:bg-white print:rounded-none">
        {/* Top Action Bar */}
        <div className="no-print px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-[#0B4EA2]" />
            <div>
              <div className="text-sm font-bold text-slate-900">
                Pratinjau Cetak &amp; Tata Letak Kertas · {layout.label}
              </div>
              <div className="text-xs text-slate-500">
                {datesConfig.length} kolom tanggal · Orientasi disarankan sistem:{' '}
                <strong className="text-[#0B4EA2]">
                  {layout.suggestedOrientation === 'landscape' ? 'Landscape' : 'Portrait'}
                </strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSavePaper}
              disabled={savingPaper}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#0B4EA2]" />
              {savingPaper ? 'Menyimpan...' : 'Simpan Tata Letak'}
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={downloadingExcel}
              className="px-3 py-1.5 text-xs font-semibold border border-emerald-600 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {downloadingExcel ? 'Menyiapkan...' : 'Ekspor Excel'}
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="px-3 py-1.5 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingPdf ? 'Membuat PDF...' : 'Unduh PDF'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Langsung
            </button>
            <button
              type="button"
              aria-label="Tutup pratinjau cetak"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          {/* Left Settings Panel */}
          <div className="no-print lg:col-span-3 bg-white border-r border-slate-200 p-4 overflow-y-auto space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Ukuran Kertas</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['A4', 'F4', 'Custom'] as SubjectPaperSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => updateCfg({ paperSize: sz })}
                    className={`py-2 px-2 rounded-lg border font-semibold cursor-pointer ${
                      localCfg.paperSize === sz
                        ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {sz === 'F4' ? 'F4 / Folio' : sz}
                  </button>
                ))}
              </div>
              {localCfg.paperSize === 'Custom' && (
                <div className="grid grid-cols-2 gap-2 mt-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Lebar (mm)</label>
                    <input
                      type="number"
                      min={120}
                      max={600}
                      value={localCfg.customWidthMm}
                      onChange={(e) => updateCfg({ customWidthMm: Number(e.target.value) || 215 })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tinggi (mm)</label>
                    <input
                      type="number"
                      min={120}
                      max={600}
                      value={localCfg.customHeightMm}
                      onChange={(e) => updateCfg({ customHeightMm: Number(e.target.value) || 330 })}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono bg-white"
                    />
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Orientasi Kertas</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { key: 'auto', label: 'Otomatis' },
                    { key: 'portrait', label: 'Portrait' },
                    { key: 'landscape', label: 'Landscape' },
                  ] as Array<{ key: SubjectOrientationMode; label: string }>
                ).map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => updateCfg({ orientation: o.key })}
                    className={`py-2 px-2 rounded-lg border font-semibold cursor-pointer ${
                      localCfg.orientation === o.key
                        ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Otomatis memilih {datesConfig.length >= 12 ? 'Landscape (kolom tanggal ≥ 12)' : 'Portrait (kolom tanggal < 12)'}, namun Anda bebas memilih manual.
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Margin Halaman (mm)</label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Atas (mm)</label>
                  <input
                    type="number"
                    min={4}
                    max={35}
                    value={localCfg.marginTopMm}
                    onChange={(e) => updateCfg({ marginTopMm: Math.max(4, Number(e.target.value) || 10) })}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Bawah (mm)</label>
                  <input
                    type="number"
                    min={4}
                    max={35}
                    value={localCfg.marginBottomMm}
                    onChange={(e) => updateCfg({ marginBottomMm: Math.max(4, Number(e.target.value) || 10) })}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Kiri (mm)</label>
                  <input
                    type="number"
                    min={4}
                    max={35}
                    value={localCfg.marginLeftMm}
                    onChange={(e) => updateCfg({ marginLeftMm: Math.max(4, Number(e.target.value) || 10) })}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Kanan (mm)</label>
                  <input
                    type="number"
                    min={4}
                    max={35}
                    value={localCfg.marginRightMm}
                    onChange={(e) => updateCfg({ marginRightMm: Math.max(4, Number(e.target.value) || 10) })}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-800">Skala Teks &amp; Tabel</label>
                <span className="font-mono font-bold text-[#0B4EA2]">{localCfg.scalePercent}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={120}
                step={5}
                value={localCfg.scalePercent}
                onChange={(e) => updateCfg({ scalePercent: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Jenis Huruf Dokumen</label>
              <select
                value={localCfg.fontFamily}
                onChange={(e) => updateCfg({ fontFamily: e.target.value as 'times' | 'sans' })}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="times">Times New Roman (Resmi PDF)</option>
                <option value="sans">Sans-Serif Bersih</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1.5">Zoom Pratinjau Layar</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoomMode('fit')}
                  className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    zoomMode === 'fit' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white border-slate-300'
                  }`}
                >
                  Sesuaikan Layar
                </button>
                <button
                  type="button"
                  onClick={() => setZoomMode('actual')}
                  className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    zoomMode === 'actual' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white border-slate-300'
                  }`}
                >
                  Ukuran 100%
                </button>
              </div>
            </div>
          </div>

          {/* Right Live Sheet Preview Canvas */}
          <div className="lg:col-span-9 p-4 sm:p-6 overflow-auto flex justify-center items-start bg-slate-200/80 print:col-span-12 print:p-0 print:bg-white">
            <div
              className="subject-print-root bg-white text-black shadow-lg origin-top"
              style={{
                width: `${sheetWidthPx}px`,
                minHeight: `${sheetMinHeightPx}px`,
                padding: `${localCfg.marginTopMm}mm ${localCfg.marginRightMm}mm ${localCfg.marginBottomMm}mm ${localCfg.marginLeftMm}mm`,
                fontFamily: fontCss,
                transform: zoomMode === 'fit' ? `scale(${displayZoom})` : undefined,
                marginBottom: zoomMode === 'fit' ? `-${Math.max(0, (1 - displayZoom) * sheetMinHeightPx)}px` : undefined,
              }}
            >
              {/* Official Document Header */}
              <div className="text-center leading-tight mb-2">
                <div className="font-bold tracking-wide" style={{ fontSize: `${Math.min(15, layout.bodyFontSizePt + 5)}pt` }}>
                  DAFTAR HADIR SISWA
                </div>
                <div className="font-bold" style={{ fontSize: `${Math.min(13, layout.bodyFontSizePt + 3.5)}pt` }}>
                  TAHUN PELAJARAN {ayDisplay}
                </div>
                <div style={{ fontSize: `${Math.max(7.5, layout.bodyFontSizePt - 0.5)}pt` }}>
                  {schoolName} · NPSN {settings.npsn || '20202080'}
                </div>
              </div>

              {/* Metadata Header matching PDF */}
              <div
                className="flex justify-between items-start gap-4 mb-2 leading-snug"
                style={{ fontSize: `${Math.max(8, layout.bodyFontSizePt)}pt` }}
              >
                <div>
                  <div className="font-bold">MATA PELAJARAN : {subjectName}</div>
                  <div>
                    Guru Mata Pelajaran : {teacherName || '-'}
                    {teacherNip ? ` (NIP. ${teacherNip})` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-bold" style={{ fontSize: `${Math.min(13, layout.bodyFontSizePt + 3)}pt` }}>
                    KELAS : {romanClass}
                  </div>
                  <div>Semester {semester}</div>
                </div>
              </div>

              {/* PDF-Exact Attendance Table */}
              <table
                className="w-full border-collapse table-fixed text-black"
                style={{
                  fontSize: `${layout.bodyFontSizePt}pt`,
                  border: '1.5px solid #000',
                }}
              >
                <thead>
                  <tr className="font-bold">
                    <th
                      rowSpan={2}
                      style={{ width: pct(layout.colNoPt), border: '1px solid #000', fontSize: `${layout.headerFontSizePt}pt` }}
                      className="text-center py-0.5 px-0.5 leading-tight"
                    >
                      NO<br />ABS
                    </th>
                    <th
                      rowSpan={2}
                      style={{ width: pct(layout.colNisPt), border: '1px solid #000', fontSize: `${layout.headerFontSizePt}pt` }}
                      className="text-center py-0.5 px-0.5 leading-tight"
                    >
                      NO<br />INDUK
                    </th>
                    <th
                      rowSpan={2}
                      style={{ width: pct(layout.colNamePt), border: '1px solid #000', borderRight: '1.5px solid #000', fontSize: `${layout.headerFontSizePt}pt` }}
                      className="text-center py-0.5 px-1"
                    >
                      NAMA
                    </th>
                    <th
                      colSpan={Math.max(1, datesConfig.length)}
                      style={{ border: '1px solid #000', borderRight: '1.5px solid #000', fontSize: `${layout.headerFontSizePt}pt` }}
                      className="text-left py-0.5 px-1.5"
                    >
                      BULAN : {monthTitle}
                    </th>
                    <th
                      colSpan={4}
                      style={{ border: '1px solid #000', fontSize: `${layout.headerFontSizePt}pt` }}
                      className="text-center py-0.5 px-0.5"
                    >
                      JUMLAH
                    </th>
                  </tr>
                  <tr className="font-bold">
                    {datesConfig.length === 0 ? (
                      <th style={{ width: pct(layout.dateColPt), border: '1px solid #000', borderRight: '1.5px solid #000' }} className="text-center py-0.5">
                        -
                      </th>
                    ) : (
                      datesConfig.map((col, idx) => (
                        <th
                          key={col.id}
                          style={{
                            width: pct(layout.dateColPt),
                            border: '1px solid #000',
                            borderRight: idx === datesConfig.length - 1 ? '1.5px solid #000' : '1px solid #000',
                            fontSize: `${Math.max(6, layout.headerFontSizePt - 0.6)}pt`,
                          }}
                          className="text-center py-0.5 px-0"
                        >
                          {col.label}
                        </th>
                      ))
                    )}
                    {(['H', 'S', 'I', 'A'] as const).map((lbl) => (
                      <th
                        key={lbl}
                        style={{
                          width: pct(layout.sumColPt),
                          border: '1px solid #000',
                          fontSize: `${Math.max(6, layout.headerFontSizePt - 0.5)}pt`,
                        }}
                        className="text-center py-0.5 px-0"
                      >
                        {lbl}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={7 + Math.max(1, datesConfig.length)} style={{ border: '1px solid #000' }} className="text-center py-3">
                        Belum ada siswa aktif terdaftar di kelas ini.
                      </td>
                    </tr>
                  ) : (
                    students.map((st, idx) => {
                      const stMarks = attendanceRecords[String(st.student_id)] || {};
                      const recap = computeStudentAttendanceRecap(stMarks, datesConfig);
                      return (
                        <tr key={st.student_id} style={{ height: `${layout.rowHeightPt}pt` }}>
                          <td style={{ border: '1px solid #000' }} className="text-center px-0.5">
                            {idx + 1}
                          </td>
                          <td style={{ border: '1px solid #000' }} className="text-center px-0.5">
                            {st.nis}
                          </td>
                          <td
                            style={{
                              border: '1px solid #000',
                              borderRight: '1.5px solid #000',
                              whiteSpace: 'normal',
                              wordBreak: 'break-word',
                              lineHeight: 1.15,
                            }}
                            className="text-left px-1"
                          >
                            {st.full_name}
                          </td>
                          {datesConfig.length === 0 ? (
                            <td style={{ border: '1px solid #000', borderRight: '1.5px solid #000' }} />
                          ) : (
                            datesConfig.map((col, cIdx) => {
                              const mark = stMarks[col.date] || '';
                              return (
                                <td
                                  key={col.id}
                                  style={{
                                    border: '1px solid #000',
                                    borderRight: cIdx === datesConfig.length - 1 ? '1.5px solid #000' : '1px solid #000',
                                  }}
                                  className="text-center font-bold px-0"
                                >
                                  {mark}
                                </td>
                              );
                            })
                          )}
                          {[recap.hadir, recap.sakit, recap.izin, recap.alpha].map((cnt, sIdx) => (
                            <td key={sIdx} style={{ border: '1px solid #000' }} className="text-center font-bold px-0">
                              {cnt > 0 ? cnt : hasAnyMark ? '0' : ''}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>

              {/* Signatures Block */}
              <div
                className="flex justify-between items-start mt-5 px-4"
                style={{ fontSize: `${Math.max(8, Math.min(10.5, layout.bodyFontSizePt + 0.5))}pt` }}
              >
                <div className="min-w-[200px]">
                  <div>{sigView.leftBlock.topLine || 'Mengetahui,'}</div>
                  <div>{sigView.leftBlock.title || 'Kepala Sekolah'}</div>
                  <div className="h-14 flex items-center">
                    {sigView.leftBlock.showStampImg && sigView.leftBlock.stampUrl && (
                      <img src={sigView.leftBlock.stampUrl} alt="Stempel Sekolah" className="h-12 object-contain opacity-80 -mr-4" />
                    )}
                    {sigView.leftBlock.showSignatureImg && sigView.leftBlock.signatureUrl && (
                      <img src={sigView.leftBlock.signatureUrl} alt="Tanda Tangan" className="h-12 object-contain" />
                    )}
                  </div>
                  <div className="font-bold underline">{sigView.leftBlock.name}</div>
                  <div>{sigView.leftBlock.nipLine}</div>
                </div>

                <div className="min-w-[210px]">
                  <div>{sigView.rightBlock.topLine}</div>
                  <div>{sigView.rightBlock.title || 'Guru Mata Pelajaran'}</div>
                  <div className="h-14 flex items-center">
                    {sigView.rightBlock.showStampImg && sigView.rightBlock.stampUrl && (
                      <img src={sigView.rightBlock.stampUrl} alt="Stempel" className="h-12 object-contain opacity-80 -mr-4" />
                    )}
                    {sigView.rightBlock.showSignatureImg && sigView.rightBlock.signatureUrl && (
                      <img src={sigView.rightBlock.signatureUrl} alt="Tanda Tangan Guru" className="h-12 object-contain" />
                    )}
                  </div>
                  <div className="font-bold underline">{sigView.rightBlock.name || teacherName || '........................................'}</div>
                  <div>{sigView.rightBlock.nipLine || (teacherNip ? `NIP. ${teacherNip}` : 'NIP. .................................')}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
