export type PaperPreset = 'A4' | 'F4' | 'Custom';
export type PageOrientation = 'portrait' | 'landscape';
export type PaperUnit = 'mm' | 'cm';

export type PrintDocScope =
  | 'daily_student'
  | 'homeroom'
  | 'subject_teacher'
  | 'subject_recap'
  | 'custom_attendance';

export interface PrintTemplateConfig {
  id: string;
  scopeKey: PrintDocScope;
  name: string;
  isDefault: boolean;
  paperSize: PaperPreset;
  orientation: PageOrientation;
  f4WidthMm: number; // default 215 mm (21.5 cm)
  f4HeightMm: number; // default 330 mm (33.0 cm)
  customWidthMm: number;
  customHeightMm: number;
  unit: PaperUnit;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  fontFamily: 'times' | 'sans' | 'serif';
  fontSizePt: number;
  lineHeight: number;
  rowHeightPx: number;
  scalePercent: number;
  titleAlign: 'center' | 'left';
  tableAlign: 'center' | 'left';
  signaturePosition: 'below_summary' | 'bottom_page';
  signatureSpacingPx: number;
  visibleColumns: string[];
  columnWidths: Record<string, number>;
  repeatHeader: boolean;
  fitOnePage: boolean;
  showTotals: boolean;
  showSignatures: boolean;
  showHolidaysGray: boolean;
  updatedByUid?: string;
  updatedAt?: string;
}

export const DEFAULT_SUBJECT_TEACHER_COLUMNS = [
  'no',
  'tanggal',
  'hari',
  'kelas',
  'jam_ke',
  'jumlah_jp',
  'jam_mulai',
  'jam_selesai',
  'status',
  'keterangan',
] as const;

export const SUBJECT_TEACHER_COLUMN_LABELS: Record<string, string> = {
  no: 'NO',
  tanggal: 'TANGGAL',
  hari: 'HARI',
  kelas: 'KELAS',
  jam_ke: 'JAM KE',
  jumlah_jp: 'JUMLAH JP',
  jam_mulai: 'JAM MULAI',
  jam_selesai: 'JAM SELESAI',
  status: 'STATUS',
  keterangan: 'KETERANGAN',
};

export function createDefaultPrintTemplate(scopeKey: PrintDocScope): PrintTemplateConfig {
  const isDailyStudent = scopeKey === 'daily_student' || scopeKey === 'homeroom';
  return {
    id: `default_${scopeKey}`,
    scopeKey,
    name: isDailyStudent
      ? 'Pengaturan Default Absensi Siswa'
      : 'Pengaturan Default Absensi Guru Mapel',
    isDefault: true,
    paperSize: isDailyStudent ? 'F4' : 'A4',
    orientation: isDailyStudent ? 'landscape' : 'portrait',
    f4WidthMm: 215,
    f4HeightMm: 330,
    customWidthMm: 215,
    customHeightMm: 330,
    unit: 'cm',
    marginTopMm: 12,
    marginBottomMm: 12,
    marginLeftMm: 12,
    marginRightMm: 12,
    fontFamily: 'times',
    fontSizePt: isDailyStudent ? 8.5 : 9.5,
    lineHeight: 1.3,
    rowHeightPx: isDailyStudent ? 20 : 24,
    scalePercent: 100,
    titleAlign: 'center',
    tableAlign: 'center',
    signaturePosition: 'below_summary',
    signatureSpacingPx: 22,
    visibleColumns: [...DEFAULT_SUBJECT_TEACHER_COLUMNS],
    columnWidths: {
      no: 6,
      tanggal: 12,
      hari: 9,
      kelas: 8,
      jam_ke: 8,
      jumlah_jp: 9,
      jam_mulai: 9,
      jam_selesai: 9,
      status: 13,
      keterangan: 17,
    },
    repeatHeader: true,
    fitOnePage: false,
    showTotals: true,
    showSignatures: true,
    showHolidaysGray: true,
  };
}

export interface PhysicalDimensions {
  widthMm: number;
  heightMm: number;
  widthPt: number;
  heightPt: number;
  contentWidthPt: number;
  contentHeightPt: number;
  label: string;
}

const MM_TO_PT = 72 / 25.4;

export function mmToPt(mm: number): number {
  return Math.round(mm * MM_TO_PT * 100) / 100;
}

export function convertUnitToMm(val: number, unit: PaperUnit): number {
  const clean = Number.isFinite(val) ? val : 0;
  return unit === 'cm' ? Math.round(clean * 10 * 100) / 100 : Math.round(clean * 100) / 100;
}

export function convertMmToUnit(mm: number, unit: PaperUnit): number {
  return unit === 'cm' ? Math.round((mm / 10) * 100) / 100 : Math.round(mm * 100) / 100;
}

export function resolvePhysicalPaperDimensions(cfg: PrintTemplateConfig): PhysicalDimensions {
  let baseW = 210;
  let baseH = 297;

  if (cfg.paperSize === 'A4') {
    baseW = 210;
    baseH = 297;
  } else if (cfg.paperSize === 'F4') {
    baseW = Math.max(100, Math.min(600, Number(cfg.f4WidthMm) || 215));
    baseH = Math.max(100, Math.min(600, Number(cfg.f4HeightMm) || 330));
  } else {
    baseW = Math.max(80, Math.min(800, Number(cfg.customWidthMm) || 210));
    baseH = Math.max(80, Math.min(800, Number(cfg.customHeightMm) || 297));
  }

  const shortSide = Math.min(baseW, baseH);
  const longSide = Math.max(baseW, baseH);
  const widthMm = cfg.orientation === 'landscape' ? longSide : shortSide;
  const heightMm = cfg.orientation === 'landscape' ? shortSide : longSide;

  const widthPt = mmToPt(widthMm);
  const heightPt = mmToPt(heightMm);
  const marginL = mmToPt(Math.max(2, Math.min(50, cfg.marginLeftMm || 10)));
  const marginR = mmToPt(Math.max(2, Math.min(50, cfg.marginRightMm || 10)));
  const marginT = mmToPt(Math.max(2, Math.min(50, cfg.marginTopMm || 10)));
  const marginB = mmToPt(Math.max(2, Math.min(50, cfg.marginBottomMm || 10)));

  return {
    widthMm,
    heightMm,
    widthPt,
    heightPt,
    contentWidthPt: Math.max(100, widthPt - marginL - marginR),
    contentHeightPt: Math.max(100, heightPt - marginT - marginB),
    label: `${cfg.paperSize} ${cfg.orientation === 'landscape' ? 'Landscape' : 'Portrait'} (${(widthMm / 10).toFixed(1)} × ${(heightMm / 10).toFixed(1)} cm)`,
  };
}

export interface PaginatedSlice<T> {
  pageIndex: number;
  rows: T[];
  showHeader: boolean;
  showSummaryAndSignature: boolean;
}

export function paginateRowsForPaper<T>(
  rows: T[],
  params: {
    contentHeightPt: number;
    firstPageHeaderPt: number;
    tableHeaderPt: number;
    rowHeightPt: number;
    summaryAndSignaturePt: number;
    repeatHeader: boolean;
  },
): PaginatedSlice<T>[] {
  const {
    contentHeightPt,
    firstPageHeaderPt,
    tableHeaderPt,
    rowHeightPt,
    summaryAndSignaturePt,
    repeatHeader,
  } = params;

  const safeRowH = Math.max(14, rowHeightPt);
  const pages: PaginatedSlice<T>[] = [];

  if (rows.length === 0) {
    return [
      {
        pageIndex: 0,
        rows: [],
        showHeader: true,
        showSummaryAndSignature: true,
      },
    ];
  }

  let idx = 0;
  let pageIndex = 0;

  while (idx < rows.length) {
    const topUsed = pageIndex === 0 ? firstPageHeaderPt + tableHeaderPt : (repeatHeader ? tableHeaderPt : 0);
    const availableForRows = Math.max(safeRowH, contentHeightPt - topUsed);
    const maxRowsOnPage = Math.max(1, Math.floor(availableForRows / safeRowH));
    const pageRows = rows.slice(idx, idx + maxRowsOnPage);
    idx += pageRows.length;

    const isLastDataPage = idx >= rows.length;
    if (isLastDataPage) {
      const usedOnLastPage = topUsed + pageRows.length * safeRowH;
      const fitsSignature = usedOnLastPage + summaryAndSignaturePt <= contentHeightPt;
      if (fitsSignature) {
        pages.push({
          pageIndex,
          rows: pageRows,
          showHeader: pageIndex === 0 || repeatHeader,
          showSummaryAndSignature: true,
        });
      } else {
        pages.push({
          pageIndex,
          rows: pageRows,
          showHeader: pageIndex === 0 || repeatHeader,
          showSummaryAndSignature: false,
        });
        pages.push({
          pageIndex: pageIndex + 1,
          rows: [],
          showHeader: false,
          showSummaryAndSignature: true,
        });
      }
    } else {
      pages.push({
        pageIndex,
        rows: pageRows,
        showHeader: pageIndex === 0 || repeatHeader,
        showSummaryAndSignature: false,
      });
    }
    pageIndex++;
  }

  return pages;
}
