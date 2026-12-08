import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { apiFetch, downloadSubjectTeacherPdfDirect, formatDateId } from '../api/client';
import type { SchoolSettings } from '../types';
import {
  convertMmToUnit,
  convertUnitToMm,
  createDefaultPrintTemplate,
  DEFAULT_SUBJECT_TEACHER_COLUMNS,
  paginateRowsForPaper,
  resolvePhysicalPaperDimensions,
  SUBJECT_TEACHER_COLUMN_LABELS,
  type PaperPreset,
  type PaperUnit,
  type PrintTemplateConfig,
} from '../utils/printLayoutLogic';
import {
  createDefaultSignatureConfig,
  resolveSignatureBlocks,
  type SignatureConfig,
} from '../utils/signatureLogic';
import type { SubjectTeacherMeetingRecord } from '../utils/subjectTeacherLogic';

interface SubjectTeacherPrintPreviewModalProps {
  open: boolean;
  onClose: () => void;
  meetings: SubjectTeacherMeetingRecord[];
  academicYearName: string;
  teacherId?: number | null;
  teacherName?: string;
  teacherNip?: string;
  subjectId?: number | null;
  subjectName?: string;
  classId?: number | null;
  month?: number | null;
  year?: number | null;
  monthLabel: string;
  yearLabel: string;
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SubjectTeacherPrintPreviewModal: React.FC<SubjectTeacherPrintPreviewModalProps> = ({
  open,
  onClose,
  meetings,
  academicYearName,
  teacherId,
  teacherName,
  teacherNip,
  subjectId,
  subjectName,
  classId,
  month,
  year,
  monthLabel,
  yearLabel,
  settings,
  notify,
}) => {
  const [templates, setTemplates] = useState<PrintTemplateConfig[]>([]);
  const [tpl, setTpl] = useState<PrintTemplateConfig>(() => createDefaultPrintTemplate('subject_teacher'));
  const [sigCfg, setSigCfg] = useState<SignatureConfig>(() => createDefaultSignatureConfig('subject_teacher'));
  const [newTplName, setNewTplName] = useState('');
  const [saving, setSaving] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<'fit' | 'actual'>('fit');

  useEffect(() => {
    if (!open) return;
    Promise.all([
      apiFetch<{ items: PrintTemplateConfig[] }>('/api/print-templates?scope=subject_teacher'),
      apiFetch<{ setting: SignatureConfig }>('/api/signature-settings/subject_teacher'),
    ])
      .then(([tplRes, sigRes]) => {
        const list = tplRes.items && tplRes.items.length > 0 ? tplRes.items : [createDefaultPrintTemplate('subject_teacher')];
        setTemplates(list);
        const def = list.find((t) => t.isDefault) || list[0];
        setTpl(def);
        if (sigRes.setting) setSigCfg(sigRes.setting);
      })
      .catch(() => {});
  }, [open]);

  const dims = useMemo(() => resolvePhysicalPaperDimensions(tpl), [tpl]);
  const scaleFactor = Math.max(0.5, (tpl.scalePercent || 100) / 100);

  const summary = useMemo(() => {
    const counts = {
      totalMeetings: meetings.length,
      totalJp: 0,
      Hadir: 0,
      Sakit: 0,
      Izin: 0,
      Alpa: 0,
      'Dinas/Tugas': 0,
      'Digantikan Guru Lain': 0,
    };
    for (const m of meetings) {
      counts.totalJp += Number(m.jpCount || 0);
      if (m.status in counts) {
        counts[m.status as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [meetings]);

  const pages = useMemo(() => {
    const rowPt = Math.max(16, tpl.rowHeightPx * 0.78);
    return paginateRowsForPaper(meetings, {
      contentHeightPt: dims.contentHeightPt / scaleFactor,
      firstPageHeaderPt: 118,
      tableHeaderPt: 26,
      rowHeightPt: rowPt,
      summaryAndSignaturePt: tpl.showSignatures ? 155 : 42,
      repeatHeader: tpl.repeatHeader,
    });
  }, [meetings, dims.contentHeightPt, scaleFactor, tpl.rowHeightPx, tpl.showSignatures, tpl.repeatHeader]);

  const sigView = useMemo(
    () =>
      resolveSignatureBlocks(sigCfg, {
        schoolHeadmasterName: settings.signer_name || 'SUKAESIH, S.Pd',
        schoolHeadmasterNip: settings.signer_nip || '197504081998032003',
        schoolHeadmasterTitle: settings.signer_title || 'Kepala Sekolah',
        schoolSignatureUrl: settings.signature_image_path || '',
        schoolStampUrl: settings.stamp_image_path || '',
        cityName: settings.city_name || 'Jakarta',
        teacherName: teacherName || meetings[0]?.teacherName || '',
        teacherNip: teacherNip || meetings[0]?.teacherNip || '',
        teacherRoleLabel: 'Guru Mata Pelajaran',
        dateLabel:
          monthLabel && monthLabel !== 'Semua Bulan'
            ? `........ ${monthLabel} ${yearLabel}`
            : `................................ ${yearLabel}`,
      }),
    [sigCfg, settings, teacherName, teacherNip, meetings, monthLabel, yearLabel],
  );

  if (!open) return null;

  const visibleCols = tpl.visibleColumns.length > 0 ? tpl.visibleColumns : [...DEFAULT_SUBJECT_TEACHER_COLUMNS];
  const fontCss =
    tpl.fontFamily === 'sans'
      ? "'DM Sans', Arial, sans-serif"
      : tpl.fontFamily === 'serif'
        ? "Georgia, 'Times New Roman', serif"
        : "'Times New Roman', Times, serif";

  const handleSaveTemplate = async () => {
    setSaving(true);
    try {
      const targetId = tpl.id || 'default_subject_teacher';
      const res = await apiFetch<{ item: PrintTemplateConfig; message: string }>(`/api/print-templates/${targetId}`, {
        method: 'PUT',
        body: JSON.stringify(tpl),
      });
      setTpl(res.item);
      setTemplates((prev) => {
        const exists = prev.some((p) => p.id === res.item.id);
        return exists ? prev.map((p) => (p.id === res.item.id ? res.item : p)) : [...prev, res.item];
      });
      notify('success', res.message || 'Pengaturan template cetak berhasil disimpan permanen.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsNewTemplate = async () => {
    const clean = newTplName.trim();
    if (!clean) {
      notify('error', 'Masukkan nama template baru terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{ item: PrintTemplateConfig; message: string }>('/api/print-templates', {
        method: 'POST',
        body: JSON.stringify({
          ...tpl,
          id: undefined,
          name: clean,
          isDefault: false,
          scopeKey: 'subject_teacher',
        }),
      });
      setTemplates((prev) => [...prev, res.item]);
      setTpl(res.item);
      setNewTplName('');
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    try {
      const res = await apiFetch<{ item: PrintTemplateConfig; message: string }>(
        `/api/print-templates/${tpl.id || 'default_subject_teacher'}/reset`,
        { method: 'POST' },
      );
      setTpl(res.item);
      setTemplates((prev) => prev.map((p) => (p.id === res.item.id ? res.item : p)));
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      await downloadSubjectTeacherPdfDirect({
        template: tpl,
        teacherId: teacherId ?? null,
        subjectId: subjectId ?? null,
        classId: classId ?? null,
        month: month ?? null,
        year: year ?? null,
      });
      notify('success', `PDF ${dims.label} berhasil diunduh.`);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const toggleColumn = (col: string) => {
    setTpl((prev) => {
      const has = prev.visibleColumns.includes(col);
      if (has && prev.visibleColumns.length <= 2) return prev;
      return {
        ...prev,
        visibleColumns: has
          ? prev.visibleColumns.filter((c) => c !== col)
          : DEFAULT_SUBJECT_TEACHER_COLUMNS.filter((c) => c === col || prev.visibleColumns.includes(c)),
      };
    });
  };

  const renderSigBox = (block: typeof sigView.leftBlock) => (
    <div className="min-w-[190px] leading-snug">
      <div>{block.topLine}</div>
      {block.showTitle && <div>{block.title}</div>}
      <div
        className="relative flex items-center"
        style={{ height: `${sigView.signatureHeightPx}px`, marginTop: '4px', marginBottom: '4px' }}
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
    <div className="fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <style>{`@media print { @page { size: ${dims.widthMm}mm ${dims.heightMm}mm; margin: ${tpl.marginTopMm}mm ${tpl.marginRightMm}mm ${tpl.marginBottomMm}mm ${tpl.marginLeftMm}mm; } }`}</style>
      <div className="bg-slate-100 rounded-xl w-full max-w-[1400px] max-h-[94vh] flex flex-col overflow-hidden print:max-h-none print:bg-white print:rounded-none">
        {/* Top Action Bar */}
        <div className="no-print px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-4 h-4 text-[#0B4EA2]" />
            <div>
              <div className="text-sm font-bold text-slate-900">
                Pratinjau &amp; Template Cetak Guru Mapel · {dims.label}
              </div>
              <div className="text-xs text-slate-500">
                {meetings.length} pertemuan · {summary.totalJp} total JP · {pages.length} halaman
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
              onClick={handleResetDefault}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveTemplate}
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
              onClick={handleDownloadPdf}
              className="px-3.5 py-1.5 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              {downloadingPdf ? 'Membuat PDF...' : `Download PDF (${tpl.paperSize})`}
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

        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
          {/* Controls Sidebar */}
          <div className="no-print w-full lg:w-80 max-h-[42vh] lg:max-h-none shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 p-4 overflow-y-auto space-y-4 text-xs">
            {/* Saved Template Picker */}
            <div className="space-y-2 pb-3 border-b border-slate-200">
              <label className="block font-semibold text-slate-700">Template Tersimpan</label>
              <select
                value={tpl.id}
                onChange={(e) => {
                  const found = templates.find((t) => t.id === e.target.value);
                  if (found) setTpl(found);
                }}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.isDefault ? '(Default)' : ''}
                  </option>
                ))}
              </select>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  placeholder="Nama template baru..."
                  className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleSaveAsNewTemplate}
                  className="px-2.5 py-1.5 bg-slate-800 text-white rounded-lg font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Simpan Baru
                </button>
              </div>
            </div>

            {/* Paper Size & Orientation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ukuran Kertas</label>
                <select
                  value={tpl.paperSize}
                  onChange={(e) => setTpl({ ...tpl, paperSize: e.target.value as PaperPreset })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="A4">A4 (21 × 29,7 cm)</option>
                  <option value="F4">F4 / Folio (21,5 × 33 cm)</option>
                  <option value="Custom">Custom (Kustom)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Orientasi</label>
                <select
                  value={tpl.orientation}
                  onChange={(e) => setTpl({ ...tpl, orientation: e.target.value as 'portrait' | 'landscape' })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="portrait">Portrait (Berdiri)</option>
                  <option value="landscape">Landscape (Mendatar)</option>
                </select>
              </div>
            </div>

            {/* Editable F4 or Custom Dimensions */}
            {(tpl.paperSize === 'F4' || tpl.paperSize === 'Custom') && (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">
                    Dimensi Kertas {tpl.paperSize}
                  </span>
                  <select
                    value={tpl.unit}
                    onChange={(e) => setTpl({ ...tpl, unit: e.target.value as PaperUnit })}
                    className="px-2 py-0.5 border border-slate-300 rounded bg-white font-mono"
                  >
                    <option value="cm">cm</option>
                    <option value="mm">mm</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Lebar ({tpl.unit})</label>
                    <input
                      type="number"
                      step={tpl.unit === 'cm' ? 0.1 : 1}
                      value={convertMmToUnit(tpl.paperSize === 'F4' ? tpl.f4WidthMm : tpl.customWidthMm, tpl.unit)}
                      onChange={(e) => {
                        const mm = convertUnitToMm(Number(e.target.value), tpl.unit);
                        setTpl((p) =>
                          p.paperSize === 'F4' ? { ...p, f4WidthMm: mm } : { ...p, customWidthMm: mm },
                        );
                      }}
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-0.5">Tinggi ({tpl.unit})</label>
                    <input
                      type="number"
                      step={tpl.unit === 'cm' ? 0.1 : 1}
                      value={convertMmToUnit(tpl.paperSize === 'F4' ? tpl.f4HeightMm : tpl.customHeightMm, tpl.unit)}
                      onChange={(e) => {
                        const mm = convertUnitToMm(Number(e.target.value), tpl.unit);
                        setTpl((p) =>
                          p.paperSize === 'F4' ? { ...p, f4HeightMm: mm } : { ...p, customHeightMm: mm },
                        );
                      }}
                      className="w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Typography & Spacing */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Font</label>
                <select
                  value={tpl.fontFamily}
                  onChange={(e) => setTpl({ ...tpl, fontFamily: e.target.value as PrintTemplateConfig['fontFamily'] })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="times">Times New Roman</option>
                  <option value="sans">Sans-Serif</option>
                  <option value="serif">Serif Klasik</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ukuran (pt)</label>
                <input
                  type="number"
                  step={0.5}
                  min={7}
                  max={13}
                  value={tpl.fontSizePt}
                  onChange={(e) => setTpl({ ...tpl, fontSizePt: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tinggi Baris</label>
                <input
                  type="number"
                  min={16}
                  max={40}
                  value={tpl.rowHeightPx}
                  onChange={(e) => setTpl({ ...tpl, rowHeightPx: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 border border-slate-300 rounded-lg font-mono"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between font-semibold text-slate-700 mb-1">
                <span>Skala Konten (%)</span>
                <span className="font-mono">{tpl.scalePercent}%</span>
              </div>
              <input
                type="range"
                min={70}
                max={115}
                value={tpl.scalePercent}
                onChange={(e) => setTpl({ ...tpl, scalePercent: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            {/* Margins */}
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Margin (mm: Atas, Kanan, Bawah, Kiri)</label>
              <div className="grid grid-cols-4 gap-1.5 font-mono">
                <input type="number" min={4} max={40} value={tpl.marginTopMm} onChange={(e) => setTpl({ ...tpl, marginTopMm: Number(e.target.value) })} className="px-2 py-1 border border-slate-300 rounded text-center" />
                <input type="number" min={4} max={40} value={tpl.marginRightMm} onChange={(e) => setTpl({ ...tpl, marginRightMm: Number(e.target.value) })} className="px-2 py-1 border border-slate-300 rounded text-center" />
                <input type="number" min={4} max={40} value={tpl.marginBottomMm} onChange={(e) => setTpl({ ...tpl, marginBottomMm: Number(e.target.value) })} className="px-2 py-1 border border-slate-300 rounded text-center" />
                <input type="number" min={4} max={40} value={tpl.marginLeftMm} onChange={(e) => setTpl({ ...tpl, marginLeftMm: Number(e.target.value) })} className="px-2 py-1 border border-slate-300 rounded text-center" />
              </div>
            </div>

            {/* Visibility & Layout Options */}
            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={tpl.repeatHeader} onChange={(e) => setTpl({ ...tpl, repeatHeader: e.target.checked })} />
                Ulangi header kolom di tiap halaman baru
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={tpl.showTotals} onChange={(e) => setTpl({ ...tpl, showTotals: e.target.checked })} />
                Tampilkan ringkasan total pertemuan &amp; JP
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={tpl.showSignatures} onChange={(e) => setTpl({ ...tpl, showSignatures: e.target.checked })} />
                Tampilkan blok tanda tangan
              </label>
            </div>

            {/* Columns */}
            <div className="pt-2 border-t border-slate-200 space-y-1.5">
              <div className="font-semibold text-slate-700">Kolom yang Ditampilkan</div>
              <div className="grid grid-cols-2 gap-1.5">
                {DEFAULT_SUBJECT_TEACHER_COLUMNS.map((col) => (
                  <label key={col} className="flex items-center gap-1.5 cursor-pointer text-[11px]">
                    <input
                      type="checkbox"
                      checked={visibleCols.includes(col)}
                      onChange={() => toggleColumn(col)}
                    />
                    {SUBJECT_TEACHER_COLUMN_LABELS[col]}
                  </label>
                ))}
              </div>
            </div>

            <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 flex gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Tata letak &amp; blok tanda tangan mengikuti pengaturan modul Absensi Guru Mata Pelajaran.</span>
            </div>
          </div>

          {/* Paper Canvas Preview */}
          <div className="flex-1 overflow-auto p-4 sm:p-6 print:p-0 space-y-6">
            <div
              className="space-y-6 print:![zoom:1]"
              style={previewZoom === 'fit' ? { zoom: tpl.orientation === 'landscape' ? 0.76 : 0.85 } : undefined}
            >
              {pages.map((page, pIdx) => (
                <div
                  key={page.pageIndex}
                  className={`print-only-sheet bg-white text-black mx-auto border border-slate-300 shadow-sm ${pIdx > 0 ? 'letter-page-break' : ''}`}
                  style={{
                    width: `${dims.widthMm}mm`,
                    minHeight: `${dims.heightMm}mm`,
                    padding: `${tpl.marginTopMm}mm ${tpl.marginRightMm}mm ${tpl.marginBottomMm}mm ${tpl.marginLeftMm}mm`,
                    fontFamily: fontCss,
                    fontSize: `${tpl.fontSizePt}pt`,
                    lineHeight: tpl.lineHeight,
                  }}
                >
                  <div
                    style={{
                      transform: `scale(${scaleFactor})`,
                      transformOrigin: 'top left',
                      width: `${100 / scaleFactor}%`,
                    }}
                  >
                    {/* Header matches PDF reference on Page 1 */}
                    {page.pageIndex === 0 && (
                      <div className="mb-3">
                        <div className={tpl.titleAlign === 'center' ? 'text-center mb-3' : 'text-left mb-3'}>
                          <div className="font-bold tracking-wide" style={{ fontSize: `${tpl.fontSizePt + 4}pt` }}>
                            DAFTAR HADIR GURU MATA PELAJARAN
                          </div>
                          <div className="font-bold" style={{ fontSize: `${tpl.fontSizePt + 2}pt` }}>
                            TAHUN PELAJARAN {academicYearName}
                          </div>
                          <div className="font-semibold" style={{ fontSize: `${tpl.fontSizePt + 0.5}pt` }}>
                            {settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI'}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 text-[0.95em] mb-2">
                          <div className="flex gap-2">
                            <span className="w-28 font-semibold">NAMA GURU</span>
                            <span>: {teacherName || meetings[0]?.teacherName || 'Semua Guru Mata Pelajaran'}</span>
                          </div>
                          <div className="flex gap-2 justify-end">
                            <span className="font-semibold">BULAN</span>
                            <span>: {monthLabel.toUpperCase()}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="w-28 font-semibold">MATA PELAJARAN</span>
                            <span>: {subjectName || meetings[0]?.subjectName || 'Semua Mata Pelajaran'}</span>
                          </div>
                          <div className="flex gap-2 justify-end">
                            <span className="font-semibold">TAHUN</span>
                            <span>: {yearLabel}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Main Bordered Table matching Reference PDF */}
                    {(page.rows.length > 0 || page.pageIndex === 0) && (
                      <table className="w-full border-collapse border-[1.5px] border-black">
                        {page.showHeader && (
                          <thead>
                            <tr className="bg-slate-100 font-bold text-center" style={{ height: '24px' }}>
                              {visibleCols.map((col) => (
                                <th key={col} className="border border-black px-1.5 py-1 text-[0.9em]">
                                  {SUBJECT_TEACHER_COLUMN_LABELS[col] || col.toUpperCase()}
                                </th>
                              ))}
                            </tr>
                          </thead>
                        )}
                        <tbody>
                          {page.rows.length === 0 ? (
                            <tr>
                              <td colSpan={visibleCols.length} className="border border-black px-3 py-6 text-center text-slate-500">
                                Belum ada pertemuan tercatat pada filter yang dipilih.
                              </td>
                            </tr>
                          ) : (
                            page.rows.map((m, rIdx) => {
                              const globalNo =
                                pages
                                  .slice(0, pIdx)
                                  .reduce((acc, pr) => acc + pr.rows.length, 0) +
                                rIdx +
                                1;
                              const noteVal =
                                m.status === 'Digantikan Guru Lain' && m.substituteTeacherName
                                  ? `Digantikan: ${m.substituteTeacherName}${m.notes ? ` (${m.notes})` : ''}`
                                  : m.notes || '-';
                              return (
                                <tr key={m.id} style={{ height: `${tpl.rowHeightPx}px` }}>
                                  {visibleCols.map((col) => {
                                    let content: string | number = '-';
                                    let alignClass = 'text-center';
                                    if (col === 'no') content = globalNo;
                                    else if (col === 'tanggal') content = formatDateId(m.sessionDate);
                                    else if (col === 'hari') content = m.dayName;
                                    else if (col === 'kelas') content = m.className;
                                    else if (col === 'jam_ke') content = m.teachingHour;
                                    else if (col === 'jumlah_jp') content = m.jpCount;
                                    else if (col === 'jam_mulai') content = m.startTime;
                                    else if (col === 'jam_selesai') content = m.endTime;
                                    else if (col === 'status') content = m.status;
                                    else if (col === 'keterangan') {
                                      content = noteVal;
                                      alignClass = 'text-left';
                                    }
                                    return (
                                      <td
                                        key={col}
                                        className={`border border-black px-1.5 py-0.5 ${alignClass}`}
                                      >
                                        {content}
                                      </td>
                                    );
                                  })}
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    )}

                    {/* Summary & Signature Block on Final Page */}
                    {page.showSummaryAndSignature && (
                      <div className="mt-3 space-y-4">
                        {tpl.showTotals && (
                          <div className="border border-black p-2 bg-slate-50/60 text-[0.9em] flex flex-wrap gap-x-5 gap-y-1">
                            <span>
                              <strong>Jumlah Pertemuan:</strong> {summary.totalMeetings}
                            </span>
                            <span>
                              <strong>Total Jam Pelajaran (JP):</strong> {summary.totalJp} JP
                            </span>
                            <span>Hadir: {summary.Hadir}</span>
                            <span>Sakit: {summary.Sakit}</span>
                            <span>Izin: {summary.Izin}</span>
                            <span>Alpa: {summary.Alpa}</span>
                            <span>Dinas: {summary['Dinas/Tugas']}</span>
                            <span>Digantikan: {summary['Digantikan Guru Lain']}</span>
                          </div>
                        )}

                        {tpl.showSignatures && (
                          <div
                            className={`px-6 pt-2 text-[0.95em] ${
                              sigView.layoutStyle === 'stacked' ? 'space-y-4' : 'flex justify-between items-start'
                            }`}
                            style={{ gap: `${sigView.sectionGapPx}px` }}
                          >
                            {renderSigBox(sigView.leftBlock)}
                            {renderSigBox(sigView.rightBlock)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
