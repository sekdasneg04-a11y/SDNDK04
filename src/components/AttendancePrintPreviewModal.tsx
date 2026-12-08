import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, Printer, RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch, downloadDailyAttendancePdfDirect } from '../api/client';
import type { AttendancePrintSettings, SchoolSettings } from '../types';
import {
  convertMmToUnit,
  convertUnitToMm,
  createDefaultPrintTemplate,
  resolvePhysicalPaperDimensions,
  type PaperUnit,
  type PrintTemplateConfig,
} from '../utils/printLayoutLogic';
import {
  createDefaultSignatureConfig,
  resolveSignatureBlocks,
  type SignatureConfig,
} from '../utils/signatureLogic';

export interface PrintPreviewStudentRow {
  student_id: number;
  nis: string;
  full_name: string;
  S: number;
  I: number;
  A: number;
  dayMap: Record<number, 'H' | 'S' | 'I' | 'A' | 'LIBUR' | null>;
}

interface AttendancePrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  classId: string;
  className: string;
  academicYearId: string;
  academicYearName: string;
  semester: string;
  year: number;
  month: number;
  monthName: string;
  daysInMonth: number;
  homeroomTeacher: string;
  homeroomNip: string;
  students: PrintPreviewStudentRow[];
  holidays: Record<number, boolean>;
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const DEFAULT_PRINT_SETTINGS: AttendancePrintSettings = {
  paper_size: 'F4',
  orientation: 'landscape',
  f4_width_mm: 215,
  f4_height_mm: 330,
  custom_width_mm: 215,
  custom_height_mm: 330,
  unit: 'cm',
  fit_one_page: true,
  shrink_percent: 100,
  row_height_px: 19,
  font_size_pt: 8.5,
  font_family: 'times',
  line_height: 1.25,
  margin_top_mm: 8,
  margin_bottom_mm: 8,
  margin_left_mm: 8,
  margin_right_mm: 8,
  show_totals: true,
  show_signatures: true,
  show_holidays_gray: true,
};

function toTemplateConfig(cfg: AttendancePrintSettings): PrintTemplateConfig {
  const base = createDefaultPrintTemplate('daily_student');
  return {
    ...base,
    paperSize: cfg.paper_size || 'F4',
    orientation: cfg.orientation || 'landscape',
    f4WidthMm: cfg.f4_width_mm ?? 215,
    f4HeightMm: cfg.f4_height_mm ?? 330,
    customWidthMm: cfg.custom_width_mm ?? 215,
    customHeightMm: cfg.custom_height_mm ?? 330,
    unit: cfg.unit || 'cm',
    fitOnePage: cfg.fit_one_page,
    scalePercent: cfg.shrink_percent,
    rowHeightPx: cfg.row_height_px,
    fontSizePt: cfg.font_size_pt,
    fontFamily: cfg.font_family || 'times',
    lineHeight: cfg.line_height || 1.25,
    marginTopMm: cfg.margin_top_mm,
    marginBottomMm: cfg.margin_bottom_mm,
    marginLeftMm: cfg.margin_left_mm,
    marginRightMm: cfg.margin_right_mm,
    showTotals: cfg.show_totals,
    showSignatures: cfg.show_signatures,
    showHolidaysGray: cfg.show_holidays_gray,
  };
}

export const AttendancePrintPreviewModal: React.FC<AttendancePrintPreviewModalProps> = ({
  open,
  onClose,
  classId,
  className,
  academicYearId,
  academicYearName,
  semester,
  year,
  month,
  monthName,
  daysInMonth,
  homeroomTeacher,
  homeroomNip,
  students,
  holidays,
  settings,
  notify,
}) => {
  const [printCfg, setPrintCfg] = useState<AttendancePrintSettings>(DEFAULT_PRINT_SETTINGS);
  const [sigCfg, setSigCfg] = useState<SignatureConfig>(() => createDefaultSignatureConfig('daily_student'));
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<'fit' | 'actual'>('fit');

  useEffect(() => {
    if (!open) return;
    Promise.all([
      apiFetch<{ settings: AttendancePrintSettings }>('/api/attendance/print-settings'),
      apiFetch<{ setting: SignatureConfig }>('/api/signature-settings/daily_student'),
    ])
      .then(([res, sigRes]) => {
        if (res.settings) setPrintCfg({ ...DEFAULT_PRINT_SETTINGS, ...res.settings });
        if (sigRes.setting) setSigCfg(sigRes.setting);
      })
      .catch(() => {});
  }, [open]);

  const tplConfig = useMemo(() => toTemplateConfig(printCfg), [printCfg]);
  const dims = useMemo(() => resolvePhysicalPaperDimensions(tplConfig), [tplConfig]);

  const sigView = useMemo(
    () =>
      resolveSignatureBlocks(sigCfg, {
        schoolHeadmasterName: settings.signer_name || 'SUKAESIH, S.Pd',
        schoolHeadmasterNip: settings.signer_nip || '197504081998032003',
        schoolHeadmasterTitle: settings.signer_title || 'Kepala Sekolah',
        schoolSignatureUrl: settings.signature_image_path || '',
        schoolStampUrl: settings.stamp_image_path || '',
        cityName: settings.city_name || 'Jakarta',
        teacherName: homeroomTeacher || '',
        teacherNip: homeroomNip || '',
        teacherRoleLabel: 'Wali Kelas',
        dateLabel: `${daysInMonth} ${monthName} ${year}`,
      }),
    [sigCfg, settings, homeroomTeacher, homeroomNip, daysInMonth, monthName, year],
  );

  if (!open) return null;

  const saveSettings = async () => {
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: AttendancePrintSettings; message: string }>('/api/attendance/print-settings', {
        method: 'PUT',
        body: JSON.stringify(printCfg),
      });
      if (res.settings) setPrintCfg({ ...DEFAULT_PRINT_SETTINGS, ...res.settings });
      notify('success', res.message || 'Pengaturan cetak berhasil disimpan permanen.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const downloadOfficialPdf = async () => {
    setDownloadingPdf(true);
    try {
      await apiFetch('/api/attendance/print-settings', {
        method: 'PUT',
        body: JSON.stringify(printCfg),
      });
      await downloadDailyAttendancePdfDirect({
        template: tplConfig,
        classId: Number(classId),
        academicYearId: Number(academicYearId),
        semester,
        year,
        month,
      });
      notify('success', `PDF ${dims.label} berhasil diunduh.`);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const isLandscape = printCfg.orientation === 'landscape';
  const scaleFactor = (printCfg.shrink_percent || 100) / 100;
  const activeUnit: PaperUnit = printCfg.unit || 'cm';
  const fontCss =
    printCfg.font_family === 'sans'
      ? "'DM Sans', Arial, sans-serif"
      : printCfg.font_family === 'serif'
        ? "Georgia, 'Times New Roman', serif"
        : "'Times New Roman', Times, serif";

  const renderSigBox = (block: typeof sigView.leftBlock) => (
    <div className="min-w-[200px] leading-snug">
      <div>{block.topLine}</div>
      {block.showTitle && <div>{block.title}</div>}
      <div
        className="relative flex items-center"
        style={{ height: `${sigView.signatureHeightPx}px`, marginTop: '3px', marginBottom: '3px' }}
      >
        {block.showStampImg && block.stampUrl && (
          <img
            src={block.stampUrl}
            alt="Stempel Sekolah"
            style={{ height: `${Math.min(sigView.signatureSizePx, sigView.signatureHeightPx)}px` }}
            className="object-contain opacity-80 -mr-4"
          />
        )}
        {block.showSignatureImg && block.signatureUrl && (
          <img
            src={block.signatureUrl}
            alt="Tanda Tangan"
            style={{ height: `${Math.min(sigView.signatureSizePx, sigView.signatureHeightPx)}px` }}
            className="object-contain"
          />
        )}
      </div>
      {block.showName && <div className="font-bold underline">{block.name}</div>}
      {block.showNip && <div className="font-mono">{block.nipLine}</div>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <style>{`@media print { @page { size: ${dims.widthMm}mm ${dims.heightMm}mm; margin: ${printCfg.margin_top_mm}mm ${printCfg.margin_right_mm}mm ${printCfg.margin_bottom_mm}mm ${printCfg.margin_left_mm}mm; } }`}</style>
      <div className="bg-slate-100 rounded-xl w-full max-w-[1380px] max-h-[94vh] flex flex-col overflow-hidden print:max-h-none print:bg-white print:rounded-none">
        {/* Top Bar */}
        <div className="no-print px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#0B4EA2]" />
            <div>
              <div className="text-sm font-bold text-slate-900">
                Pratinjau &amp; Pengaturan Cetak Daftar Hadir · {dims.label}
              </div>
              <div className="text-xs text-slate-500">
                Kelas {className} · {monthName} {year} · {students.length} siswa
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewZoom((z) => (z === 'fit' ? 'actual' : 'fit'))}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              {previewZoom === 'fit' ? 'Zoom: Fit Layar' : 'Zoom: 100% Asli'}
            </button>
            <button
              type="button"
              onClick={() => setPrintCfg(DEFAULT_PRINT_SETTINGS)}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={saveSettings}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5 text-[#0B4EA2]" />
              {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Browser
            </button>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={downloadOfficialPdf}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingPdf ? 'Membuat PDF...' : `Download PDF Resmi (${printCfg.paper_size})`}
            </button>
            <button
              type="button"
              aria-label="Tutup pratinjau cetak"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Split */}
        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          {/* Controls Sidebar */}
          <div className="no-print w-full lg:w-76 max-h-[42vh] lg:max-h-none shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-4 overflow-y-auto space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ukuran Kertas</label>
                <select
                  value={printCfg.paper_size}
                  onChange={(e) => setPrintCfg({ ...printCfg, paper_size: e.target.value as 'F4' | 'A4' | 'Custom' })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="F4">F4 / Folio (21,5×33 cm)</option>
                  <option value="A4">A4 (21×29,7 cm)</option>
                  <option value="Custom">Custom (Kustom)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Orientasi</label>
                <select
                  value={printCfg.orientation}
                  onChange={(e) => setPrintCfg({ ...printCfg, orientation: e.target.value as 'landscape' | 'portrait' })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="landscape">Landscape (Mendatar)</option>
                  <option value="portrait">Portrait (Berdiri)</option>
                </select>
              </div>
            </div>

            {(printCfg.paper_size === 'F4' || printCfg.paper_size === 'Custom') && (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">Dimensi {printCfg.paper_size}</span>
                  <select
                    value={activeUnit}
                    onChange={(e) => setPrintCfg({ ...printCfg, unit: e.target.value as PaperUnit })}
                    className="px-2 py-0.5 border border-slate-300 rounded bg-white font-mono"
                  >
                    <option value="cm">cm</option>
                    <option value="mm">mm</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Lebar ({activeUnit})</label>
                    <input
                      type="number"
                      step={activeUnit === 'cm' ? 0.1 : 1}
                      value={convertMmToUnit(
                        printCfg.paper_size === 'F4' ? printCfg.f4_width_mm ?? 215 : printCfg.custom_width_mm ?? 215,
                        activeUnit,
                      )}
                      onChange={(e) => {
                        const mm = convertUnitToMm(Number(e.target.value), activeUnit);
                        setPrintCfg((p) =>
                          p.paper_size === 'F4' ? { ...p, f4_width_mm: mm } : { ...p, custom_width_mm: mm },
                        );
                      }}
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Tinggi ({activeUnit})</label>
                    <input
                      type="number"
                      step={activeUnit === 'cm' ? 0.1 : 1}
                      value={convertMmToUnit(
                        printCfg.paper_size === 'F4' ? printCfg.f4_height_mm ?? 330 : printCfg.custom_height_mm ?? 330,
                        activeUnit,
                      )}
                      onChange={(e) => {
                        const mm = convertUnitToMm(Number(e.target.value), activeUnit);
                        setPrintCfg((p) =>
                          p.paper_size === 'F4' ? { ...p, f4_height_mm: mm } : { ...p, custom_height_mm: mm },
                        );
                      }}
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="flex justify-between font-semibold text-slate-700 mb-1">
                <span>Skala Cetak (Shrink)</span>
                <span className="font-mono">{printCfg.shrink_percent}%</span>
              </div>
              <input
                type="range"
                min={65}
                max={110}
                step={1}
                value={printCfg.shrink_percent}
                onChange={(e) => setPrintCfg({ ...printCfg, shrink_percent: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Font</label>
                <select
                  value={printCfg.font_family || 'times'}
                  onChange={(e) => setPrintCfg({ ...printCfg, font_family: e.target.value as 'times' | 'sans' | 'serif' })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="times">Times</option>
                  <option value="sans">Sans</option>
                  <option value="serif">Serif</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Baris (px)</label>
                <input
                  type="number"
                  min={14}
                  max={32}
                  value={printCfg.row_height_px}
                  onChange={(e) => setPrintCfg({ ...printCfg, row_height_px: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Font (pt)</label>
                <input
                  type="number"
                  min={6.5}
                  max={12}
                  step={0.5}
                  value={printCfg.font_size_pt}
                  onChange={(e) => setPrintCfg({ ...printCfg, font_size_pt: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Margin (mm: Atas, Kanan, Bawah, Kiri)</label>
              <div className="grid grid-cols-4 gap-1.5 font-mono">
                <input
                  type="number"
                  min={4}
                  max={25}
                  value={printCfg.margin_top_mm}
                  onChange={(e) => setPrintCfg({ ...printCfg, margin_top_mm: Number(e.target.value) })}
                  title="Atas"
                  className="px-2 py-1 border border-slate-300 rounded text-center"
                />
                <input
                  type="number"
                  min={4}
                  max={25}
                  value={printCfg.margin_right_mm}
                  onChange={(e) => setPrintCfg({ ...printCfg, margin_right_mm: Number(e.target.value) })}
                  title="Kanan"
                  className="px-2 py-1 border border-slate-300 rounded text-center"
                />
                <input
                  type="number"
                  min={4}
                  max={25}
                  value={printCfg.margin_bottom_mm}
                  onChange={(e) => setPrintCfg({ ...printCfg, margin_bottom_mm: Number(e.target.value) })}
                  title="Bawah"
                  className="px-2 py-1 border border-slate-300 rounded text-center"
                />
                <input
                  type="number"
                  min={4}
                  max={25}
                  value={printCfg.margin_left_mm}
                  onChange={(e) => setPrintCfg({ ...printCfg, margin_left_mm: Number(e.target.value) })}
                  title="Kiri"
                  className="px-2 py-1 border border-slate-300 rounded text-center"
                />
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.fit_one_page}
                  onChange={(e) => setPrintCfg({ ...printCfg, fit_one_page: e.target.checked })}
                />
                Fit Otomatis 1 Halaman
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.show_totals}
                  onChange={(e) => setPrintCfg({ ...printCfg, show_totals: e.target.checked })}
                />
                Tampilkan Kolom Jumlah S / I / A
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.show_holidays_gray}
                  onChange={(e) => setPrintCfg({ ...printCfg, show_holidays_gray: e.target.checked })}
                />
                Arsir Abu-abu Kolom Hari Libur
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.show_signatures}
                  onChange={(e) => setPrintCfg({ ...printCfg, show_signatures: e.target.checked })}
                />
                Tampilkan Tanda Tangan Kepala Sekolah &amp; Wali Kelas
              </label>
            </div>

            {students.length > 36 && (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 flex gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Jumlah siswa {students.length} baris. Pertimbangkan menurunkan tinggi baris (16px) atau skala cetak 90% agar muat 1 halaman.</span>
              </div>
            )}
          </div>

          {/* Paper Canvas Preview */}
          <div className="flex-1 overflow-auto p-4 sm:p-6 print:p-0">
            <div
              className="print:![zoom:1]"
              style={previewZoom === 'fit' ? { zoom: isLandscape ? 0.78 : 0.9 } : undefined}
            >
              <div
                className="print-only-sheet bg-white text-black mx-auto border border-slate-300 shadow-sm"
                style={{
                  width: `${dims.widthMm}mm`,
                  minHeight: `${dims.heightMm}mm`,
                  padding: `${printCfg.margin_top_mm}mm ${printCfg.margin_right_mm}mm ${printCfg.margin_bottom_mm}mm ${printCfg.margin_left_mm}mm`,
                  fontFamily: fontCss,
                  fontSize: `${printCfg.font_size_pt}pt`,
                  lineHeight: printCfg.line_height || 1.25,
                }}
              >
                <div style={{ transform: `scale(${scaleFactor})`, transformOrigin: 'top left', width: `${100 / scaleFactor}%` }}>
                  <div className="text-center mb-2">
                    <div className="font-bold text-[12pt]">DAFTAR HADIR SISWA</div>
                    <div className="font-semibold text-[10pt]">
                      {settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI'} · TAHUN PELAJARAN {academicYearName}
                    </div>
                  </div>
                  <div className="flex justify-between text-[9pt] font-semibold mb-1.5">
                    <span>BULAN : {monthName.toUpperCase()} {year} ({semester})</span>
                    <span>KELAS : {className}</span>
                  </div>

                  <table className="w-full border-collapse border border-black" style={{ fontSize: `${Math.max(6.5, printCfg.font_size_pt - 1)}pt` }}>
                    <thead>
                      <tr className="bg-slate-100 font-bold">
                        <th rowSpan={2} className="border border-black px-1 text-center w-7">NO</th>
                        <th rowSpan={2} className="border border-black px-1 text-center w-14">NIS</th>
                        <th rowSpan={2} className="border border-black px-1.5 text-left min-w-[130px]">NAMA SISWA</th>
                        <th colSpan={daysInMonth} className="border border-black px-1 text-left">
                          TANGGAL
                        </th>
                        {printCfg.show_totals && (
                          <th colSpan={3} className="border border-black px-1 text-center">JUMLAH</th>
                        )}
                      </tr>
                      <tr className="bg-slate-50 font-semibold">
                        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                          <th
                            key={d}
                            className={`border border-black text-center font-mono ${
                              printCfg.show_holidays_gray && holidays[d] ? 'bg-slate-300' : ''
                            }`}
                          >
                            {d}
                          </th>
                        ))}
                        {printCfg.show_totals && (
                          <>
                            <th className="border border-black px-1 text-center">S</th>
                            <th className="border border-black px-1 text-center">I</th>
                            <th className="border border-black px-1 text-center">A</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {students.map((s, idx) => (
                        <tr key={s.student_id} style={{ height: `${printCfg.row_height_px}px` }}>
                          <td className="border border-black px-1 text-center font-mono">{idx + 1}</td>
                          <td className="border border-black px-1 text-center font-mono">{s.nis}</td>
                          <td className="border border-black px-1.5 whitespace-nowrap truncate max-w-[180px]">{s.full_name}</td>
                          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                            const isHol = holidays[d];
                            const v = s.dayMap[d];
                            return (
                              <td
                                key={d}
                                className={`border border-black text-center font-mono ${
                                  printCfg.show_holidays_gray && isHol ? 'bg-slate-200' : ''
                                }`}
                              >
                                {isHol ? 'L' : v === 'LIBUR' ? 'L' : v || ''}
                              </td>
                            );
                          })}
                          {printCfg.show_totals && (
                            <>
                              <td className="border border-black px-1 text-center font-mono font-bold">{s.S}</td>
                              <td className="border border-black px-1 text-center font-mono font-bold">{s.I}</td>
                              <td className="border border-black px-1 text-center font-mono font-bold">{s.A}</td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {printCfg.show_signatures && (
                    <div
                      className={`mt-4 px-8 text-[9pt] ${
                        sigView.layoutStyle === 'stacked' ? 'space-y-4' : 'flex justify-between items-start'
                      }`}
                      style={{ gap: `${sigView.sectionGapPx}px` }}
                    >
                      {renderSigBox(sigView.leftBlock)}
                      {renderSigBox(sigView.rightBlock)}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
