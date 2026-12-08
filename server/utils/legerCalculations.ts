export interface LegerSubjectConfig {
  key: string;
  code: string;
  label: string;
}

export const DEFAULT_LEGER_SUBJECTS: LegerSubjectConfig[] = [
  { key: 'pai', code: 'PAI', label: 'Pendidikan Agama Islam' },
  { key: 'pp', code: 'PP', label: 'Pendidikan Pancasila' },
  { key: 'bi', code: 'BI', label: 'Bahasa Indonesia' },
  { key: 'mtk', code: 'MTK', label: 'Matematika' },
  { key: 'ipas', code: 'IPAS', label: 'Ilmu Pengetahuan Alam dan Sosial' },
  { key: 'pjok', code: 'PJOK', label: 'PJOK' },
  { key: 'sm', code: 'SM', label: 'Seni Musik / SM' },
  { key: 'plbj', code: 'PLBJ', label: 'PLBJ' },
];

export const EKSTRAKURIKULER_PREDIKAT_OPTIONS = ['SB', 'B', 'C', 'K'] as const;

export interface ParsedLegerScore {
  valid: boolean;
  value: number | null;
  error?: string;
}

export function parseLegerScoreInput(raw: unknown): ParsedLegerScore {
  if (raw === null || raw === undefined) {
    return { valid: true, value: null };
  }
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return { valid: false, value: null, error: 'Nilai harus berupa angka yang valid.' };
    if (raw < 0 || raw > 100) return { valid: false, value: null, error: 'Nilai harus berada di rentang 0–100.' };
    return { valid: true, value: Math.round(raw * 100) / 100 };
  }
  const str = String(raw).trim();
  if (!str || str === '-') {
    return { valid: true, value: null };
  }
  const normalized = str.replace(/\s+/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return { valid: false, value: null, error: `Format nilai "${str}" tidak valid.` };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { valid: false, value: null, error: `Nilai "${str}" harus berada di rentang 0–100.` };
  }
  return { valid: true, value: Math.round(num * 100) / 100 };
}

export interface LegerRowCalculationResult {
  filledCount: number;
  totalScore: number;
  averageScore: number;
}

/**
 * Menghitung jumlah dan rata-rata nilai leger:
 * - Nilai kosong / null / undefined tidak dianggap 0 dan tidak dihitung dalam pembagi rata-rata.
 * - Nilai 0 eksplisit tetap dihitung sebagai nilai masuk dalam jumlah mapel terisi.
 * - Pembulatan rata-rata tepat 2 angka di belakang koma.
 */
export function calculateLegerRow(
  scores: Record<string, number | null | undefined>,
  subjects: Array<Pick<LegerSubjectConfig, 'key'>>,
): LegerRowCalculationResult {
  let filledCount = 0;
  let sum = 0;

  for (const subj of subjects) {
    const raw = scores?.[subj.key];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      filledCount++;
      sum += raw;
    }
  }

  const totalScore = Math.round(sum * 100) / 100;
  const averageScore = filledCount > 0 ? Math.round((totalScore / filledCount) * 100) / 100 : 0;

  return {
    filledCount,
    totalScore,
    averageScore,
  };
}

export function formatIndonesianDecimal(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  return value.toFixed(decimals).replace('.', ',');
}

export function formatLegerScoreCell(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '';
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 100) / 100).replace('.', ',');
}

export function parseExcelClipboardTsv(tsv: string): string[][] {
  if (!tsv) return [];
  const normalized = tsv.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.map((line) => line.split('\t'));
}

export function sanitizeSubjectsConfig(raw: unknown): LegerSubjectConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_LEGER_SUBJECTS.map((s) => ({ ...s }));
  }
  const seenKeys = new Set<string>();
  const out: LegerSubjectConfig[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<LegerSubjectConfig>;
    const code = String(obj.code || obj.key || '').trim().slice(0, 20);
    const label = String(obj.label || code).trim().slice(0, 80);
    if (!code) continue;
    const baseKey = String(obj.key || code)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || `mapel_${out.length + 1}`;
    let key = baseKey;
    let suffix = 2;
    while (seenKeys.has(key)) {
      key = `${baseKey}_${suffix++}`;
    }
    seenKeys.add(key);
    out.push({ key, code, label: label || code });
  }
  return out.length > 0 ? out : DEFAULT_LEGER_SUBJECTS.map((s) => ({ ...s }));
}
