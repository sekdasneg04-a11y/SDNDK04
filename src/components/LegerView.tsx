import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch, downloadFileAuthenticated, fetchPreviewBlobUrl } from '../api/client';
import type {
  AcademicYear,
  AuthUser,
  LegerEntryRow,
  LegerSheetResponse,
  LegerSubjectItem,
  SchoolClass,
} from '../types';

interface LegerViewProps {
  user: AuthUser;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface LegerOptionsResponse {
  academic_years: AcademicYear[];
  classes: SchoolClass[];
  master_subjects: Array<{ id: number; code: string; name: string }>;
  default_subjects: LegerSubjectItem[];
  ekskul_predicates: string[];
}

function parseScoreInputLocal(raw: string): { valid: boolean; value: number | null } {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-') {
    return { valid: true, value: null };
  }
  const normalized = trimmed.replace(/\s+/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return { valid: false, value: null };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return { valid: false, value: null };
  }
  return { valid: true, value: Math.round(num * 100) / 100 };
}

function computeRowTotals(scores: Record<string, number | null>, subjects: LegerSubjectItem[]) {
  let filledCount = 0;
  let sum = 0;
  for (const s of subjects) {
    const val = scores[s.key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      filledCount++;
      sum += val;
    }
  }
  const totalScore = Math.round(sum * 100) / 100;
  const averageScore = filledCount > 0 ? Math.round((totalScore / filledCount) * 100) / 100 : 0;
  return { filledCount, totalScore, averageScore };
}

function formatScoreInputValue(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '';
  if (Number.isInteger(val)) return String(val);
  return String(Math.round(val * 100) / 100).replace('.', ',');
}

function formatIndoDecimal(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '0,00';
  return val.toFixed(decimals).replace('.', ',');
}

function parseExcelTsv(tsv: string): string[][] {
  if (!tsv) return [];
  const normalized = tsv.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.map((line) => line.split('\t'));
}

export const LegerView: React.FC<LegerViewProps> = ({ user, notify }) => {
  const canEdit =
    user.roleCode === 'admin' ||
    user.roleCode === 'kepala_sekolah' ||
    user.roleCode === 'guru' ||
    user.roleCode === 'guru_mapel' ||
    user.permissions.includes('students.manage') ||
    user.permissions.includes('attendance.manage');

  const [options, setOptions] = useState<LegerOptionsResponse | null>(null);
  const [ayId, setAyId] = useState('');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [classId, setClassId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [sheetData, setSheetData] = useState<LegerSheetResponse['sheet'] | null>(null);
  const [entries, setEntries] = useState<LegerEntryRow[]>([]);
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});

  // Editable sheet metadata
  const [homeroomTeacher, setHomeroomTeacher] = useState('');
  const [homeroomNip, setHomeroomNip] = useState('');
  const [documentYear, setDocumentYear] = useState(String(new Date().getFullYear()));
  const [ekskulName, setEkskulName] = useState('Pramuka');
  const [subjectsConfig, setSubjectsConfig] = useState<LegerSubjectItem[]>([]);
  const [savingSetup, setSavingSetup] = useState(false);

  // Autosave tracking
  const [dirtyStudentIds, setDirtyStudentIds] = useState<Set<number>>(new Set());
  const [saveState, setSaveState] = useState<'idle' | 'dirty' | 'saving' | 'saved' | 'error'>('idle');
  const [lastSavedTime, setLastSavedTime] = useState('');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestEntriesRef = useRef<LegerEntryRow[]>([]);
  latestEntriesRef.current = entries;

  // Modals
  const [showSubjectsModal, setShowSubjectsModal] = useState(false);
  const [modalSubjects, setModalSubjects] = useState<LegerSubjectItem[]>([]);
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubLabel, setNewSubLabel] = useState('');
  const [importing, setImporting] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState('');
  const [syncingAttendance, setSyncingAttendance] = useState(false);

  useEffect(() => {
    apiFetch<LegerOptionsResponse>('/api/leger/options')
      .then((res) => {
        setOptions(res);
        const activeAy = res.academic_years.find((a) => a.is_active === 1) ?? res.academic_years[0];
        if (activeAy) {
          setAyId(String(activeAy.id));
          setSemester(activeAy.active_semester === 'Genap' ? 'Genap' : 'Ganjil');
        }
        const preferredClasses = activeAy
          ? res.classes.filter((c) => c.academic_year_id === activeAy.id)
          : res.classes;
        const firstClass = preferredClasses[0] || res.classes[0];
        if (firstClass) {
          setClassId(String(firstClass.id));
        }
      })
      .catch((err) => {
        notify('error', (err as Error).message);
        setLoading(false);
      });
  }, [notify]);

  const availableClasses = useMemo(() => {
    if (!options) return [];
    if (!ayId) return options.classes;
    const filtered = options.classes.filter((c) => String(c.academic_year_id) === ayId);
    return filtered.length > 0 ? filtered : options.classes;
  }, [options, ayId]);

  const loadSheet = useCallback(async () => {
    if (!ayId || !classId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        academic_year_id: ayId,
        semester,
        class_id: classId,
      });
      const res = await apiFetch<LegerSheetResponse>(`/api/leger/sheet?${qs.toString()}`);
      setSheetData(res.sheet);
      setEntries(res.entries);
      setHomeroomTeacher(res.sheet.homeroom_teacher || '');
      setHomeroomNip(res.sheet.homeroom_nip || '');
      setDocumentYear(res.sheet.document_year || String(new Date().getFullYear()));
      setEkskulName(res.sheet.ekskul_name || 'Pramuka');
      setSubjectsConfig(res.sheet.subjects_config || []);

      const initialDrafts: Record<string, string> = {};
      for (const row of res.entries) {
        for (const subj of res.sheet.subjects_config) {
          initialDrafts[`${row.student_id}:${subj.key}`] = formatScoreInputValue(row.scores?.[subj.key]);
        }
      }
      setDraftInputs(initialDrafts);
      setDirtyStudentIds(new Set());
      setSaveState('idle');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [ayId, semester, classId, notify]);

  useEffect(() => {
    loadSheet();
  }, [loadSheet]);

  const flushSaveEntries = useCallback(
    async (targetIds?: number[]) => {
      if (!ayId || !classId || !canEdit) return;
      const idsToSave = targetIds ?? Array.from(dirtyStudentIds);
      if (idsToSave.length === 0) return;

      const currentRows = latestEntriesRef.current;
      const payloadEntries = currentRows
        .filter((r) => idsToSave.includes(r.student_id))
        .map((r) => ({
          student_id: r.student_id,
          scores: r.scores,
          sick_count: r.sick_count,
          permit_count: r.permit_count,
          alpha_count: r.alpha_count,
          attendance_override: r.attendance_override,
          extracurricular_name: r.extracurricular_name,
          extracurricular_predicate: r.extracurricular_predicate,
          notes: r.notes,
        }));

      if (payloadEntries.length === 0) return;

      setSaveState('saving');
      try {
        await apiFetch('/api/leger/entries', {
          method: 'PUT',
          body: JSON.stringify({
            academic_year_id: Number(ayId),
            class_id: Number(classId),
            semester,
            entries: payloadEntries,
          }),
        });
        setDirtyStudentIds((prev) => {
          const next = new Set(prev);
          idsToSave.forEach((id) => next.delete(id));
          return next;
        });
        setSaveState('saved');
        setLastSavedTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      } catch (err) {
        setSaveState('error');
        notify('error', (err as Error).message);
      }
    },
    [ayId, classId, semester, dirtyStudentIds, canEdit, notify],
  );

  const scheduleAutosave = useCallback(
    (studentIds: number[]) => {
      if (!canEdit) return;
      setDirtyStudentIds((prev) => {
        const next = new Set(prev);
        studentIds.forEach((id) => next.add(id));
        return next;
      });
      setSaveState('dirty');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        flushSaveEntries(studentIds);
      }, 900);
    },
    [canEdit, flushSaveEntries],
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const handleSaveSetup = async (overrideSubjects?: LegerSubjectItem[]) => {
    if (!ayId || !classId) return;
    setSavingSetup(true);
    try {
      const nextSubjects = overrideSubjects || subjectsConfig;
      const res = await apiFetch<LegerSheetResponse>('/api/leger/sheet/setup', {
        method: 'PUT',
        body: JSON.stringify({
          academic_year_id: Number(ayId),
          class_id: Number(classId),
          semester,
          homeroom_teacher: homeroomTeacher,
          homeroom_nip: homeroomNip,
          document_year: documentYear,
          ekskul_name: ekskulName,
          subjects_config: nextSubjects,
        }),
      });
      setSheetData(res.sheet);
      setEntries(res.entries);
      setSubjectsConfig(res.sheet.subjects_config);
      const nextDrafts: Record<string, string> = {};
      for (const row of res.entries) {
        for (const subj of res.sheet.subjects_config) {
          nextDrafts[`${row.student_id}:${subj.key}`] = formatScoreInputValue(row.scores?.[subj.key]);
        }
      }
      setDraftInputs(nextDrafts);
      notify('success', 'Pengaturan leger berhasil disimpan.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSavingSetup(false);
    }
  };

  const handleScoreChange = (studentId: number, subjKey: string, rawVal: string) => {
    setDraftInputs((prev) => ({ ...prev, [`${studentId}:${subjKey}`]: rawVal }));
    const parsed = parseScoreInputLocal(rawVal);
    if (!parsed.valid) return;

    setEntries((prev) =>
      prev.map((row) => {
        if (row.student_id !== studentId) return row;
        const nextScores = { ...row.scores, [subjKey]: parsed.value };
        const calc = computeRowTotals(nextScores, subjectsConfig);
        return {
          ...row,
          scores: nextScores,
          total_score: calc.totalScore,
          average_score: calc.averageScore,
        };
      }),
    );
    scheduleAutosave([studentId]);
  };

  const handleScoreBlur = (studentId: number, subjKey: string) => {
    const key = `${studentId}:${subjKey}`;
    const raw = draftInputs[key] ?? '';
    const parsed = parseScoreInputLocal(raw);
    if (!parsed.valid) {
      const row = entries.find((e) => e.student_id === studentId);
      setDraftInputs((prev) => ({
        ...prev,
        [key]: formatScoreInputValue(row?.scores?.[subjKey]),
      }));
      notify('error', 'Nilai harus angka antara 0 sampai 100 atau dikosongkan.');
      return;
    }
    setDraftInputs((prev) => ({
      ...prev,
      [key]: formatScoreInputValue(parsed.value),
    }));
  };

  const handleAttendanceFieldChange = (
    studentId: number,
    field: 'sick_count' | 'permit_count' | 'alpha_count',
    rawVal: string,
  ) => {
    const num = Math.max(0, Math.round(Number(rawVal) || 0));
    setEntries((prev) =>
      prev.map((row) =>
        row.student_id === studentId
          ? { ...row, [field]: num, attendance_override: true }
          : row,
      ),
    );
    scheduleAutosave([studentId]);
  };

  const handleEkskulPredicateChange = (studentId: number, predicate: string) => {
    setEntries((prev) =>
      prev.map((row) =>
        row.student_id === studentId
          ? { ...row, extracurricular_predicate: predicate, extracurricular_name: ekskulName }
          : row,
      ),
    );
    scheduleAutosave([studentId]);
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.full_name.toLowerCase().includes(q) ||
        (e.nisn || '').toLowerCase().includes(q) ||
        (e.nis || '').toLowerCase().includes(q),
    );
  }, [entries, searchQuery]);

  const handleScoreKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number,
  ) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const delta = e.key === 'ArrowUp' ? -1 : 1;
      const targetRow = rowIdx + delta;
      if (targetRow >= 0 && targetRow < filteredEntries.length) {
        const target = document.querySelector<HTMLInputElement>(
          `input[data-leger-row="${targetRow}"][data-leger-col="${colIdx}"]`,
        );
        target?.focus();
        target?.select();
      }
    }
  };

  const handleExcelPaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    startVisibleRowIdx: number,
    startColIdx: number,
  ) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text || (!text.includes('\t') && !text.includes('\n'))) {
      return;
    }
    e.preventDefault();
    const matrix = parseExcelTsv(text);
    if (matrix.length === 0) return;

    const touchedIds = new Set<number>();
    const updatedDrafts: Record<string, string> = {};
    const scoreUpdates = new Map<number, Record<string, number | null>>();

    matrix.forEach((cols, rOffset) => {
      const targetEntry = filteredEntries[startVisibleRowIdx + rOffset];
      if (!targetEntry) return;
      cols.forEach((cellVal, cOffset) => {
        const targetSubj = subjectsConfig[startColIdx + cOffset];
        if (!targetSubj) return;
        const parsed = parseScoreInputLocal(cellVal);
        if (!parsed.valid) return;
        touchedIds.add(targetEntry.student_id);
        updatedDrafts[`${targetEntry.student_id}:${targetSubj.key}`] = formatScoreInputValue(parsed.value);
        const existingMap = scoreUpdates.get(targetEntry.student_id) || { ...targetEntry.scores };
        existingMap[targetSubj.key] = parsed.value;
        scoreUpdates.set(targetEntry.student_id, existingMap);
      });
    });

    if (touchedIds.size === 0) {
      notify('error', 'Data tempelan tidak memiliki angka nilai valid (0–100).');
      return;
    }

    setDraftInputs((prev) => ({ ...prev, ...updatedDrafts }));
    setEntries((prev) =>
      prev.map((row) => {
        const nextScores = scoreUpdates.get(row.student_id);
        if (!nextScores) return row;
        const calc = computeRowTotals(nextScores, subjectsConfig);
        return {
          ...row,
          scores: nextScores,
          total_score: calc.totalScore,
          average_score: calc.averageScore,
        };
      }),
    );
    scheduleAutosave(Array.from(touchedIds));
    notify('info', `Nilai dari Excel ditempel untuk ${touchedIds.size} siswa.`);
  };

  const handleSyncAttendance = async () => {
    if (!ayId || !classId) return;
    setSyncingAttendance(true);
    try {
      await apiFetch('/api/leger/entries', {
        method: 'PUT',
        body: JSON.stringify({
          academic_year_id: Number(ayId),
          class_id: Number(classId),
          semester,
          sync_attendance_all: true,
        }),
      });
      await loadSheet();
      notify('success', 'Rekap ketidakhadiran (S/I/A) berhasil disinkronkan dari Absensi Harian.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSyncingAttendance(false);
    }
  };

  const handleImportExcel = async (file: File | null) => {
    if (!file || !ayId || !classId) return;
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('academic_year_id', ayId);
      fd.append('semester', semester);
      fd.append('class_id', classId);
      const res = await apiFetch<{ message: string; skipped_rows?: string[] }>('/api/leger/import-excel', {
        method: 'POST',
        body: fd,
      });
      notify('success', res.message);
      await loadSheet();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const openPdfPreview = async () => {
    if (!ayId || !classId) return;
    if (dirtyStudentIds.size > 0) {
      await flushSaveEntries();
    }
    try {
      if (previewPdfUrl) URL.revokeObjectURL(previewPdfUrl);
      const qs = new URLSearchParams({
        academic_year_id: ayId,
        semester,
        class_id: classId,
        preview: '1',
      });
      const url = await fetchPreviewBlobUrl(`/api/leger/export-pdf?${qs.toString()}`);
      setPreviewPdfUrl(url);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const openSubjectsManager = () => {
    setModalSubjects(subjectsConfig.map((s) => ({ ...s })));
    setNewSubCode('');
    setNewSubLabel('');
    setShowSubjectsModal(true);
  };

  const handleAddModalSubject = () => {
    const code = newSubCode.trim();
    const label = (newSubLabel.trim() || code).trim();
    if (!code) {
      notify('error', 'Kode singkat mata pelajaran wajib diisi (mis. BING, SENI).');
      return;
    }
    const baseKey =
      code
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || `mapel_${modalSubjects.length + 1}`;
    let key = baseKey;
    let idx = 2;
    while (modalSubjects.some((s) => s.key === key)) {
      key = `${baseKey}_${idx++}`;
    }
    setModalSubjects((prev) => [...prev, { key, code, label }]);
    setNewSubCode('');
    setNewSubLabel('');
  };

  const moveModalSubject = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= modalSubjects.length) return;
    setModalSubjects((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const saveModalSubjects = async () => {
    if (modalSubjects.length === 0) {
      notify('error', 'Minimal harus ada 1 mata pelajaran di tabel leger.');
      return;
    }
    setShowSubjectsModal(false);
    await handleSaveSetup(modalSubjects);
  };

  const classAverageSummary = useMemo(() => {
    const validAvgs = entries.filter((e) => e.average_score > 0).map((e) => e.average_score);
    if (validAvgs.length === 0) return '0,00';
    const avg = validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length;
    return formatIndoDecimal(avg, 2);
  }, [entries]);

  return (
    <div className="space-y-4">
      {/* Header & Main Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-900">Leger Nilai Rapor Siswa</h2>
            {saveState === 'saving' && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0B4EA2]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Menyimpan otomatis...
              </span>
            )}
            {saveState === 'saved' && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="w-3.5 h-3.5" /> Tersimpan ({lastSavedTime})
              </span>
            )}
            {saveState === 'dirty' && (
              <span className="text-xs font-medium text-amber-700">Menunggu simpan otomatis...</span>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Input nilai massal langsung di tabel, tempel dari Excel, hitung rata-rata otomatis, dan ekspor PDF F4 Landscape.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={openSubjectsManager}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#0B4EA2]" />
                Kelola Mapel ({subjectsConfig.length})
              </button>
              <button
                type="button"
                disabled={syncingAttendance || !classId}
                onClick={handleSyncAttendance}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#007D99] ${syncingAttendance ? 'animate-spin' : ''}`} />
                Sinkronkan S/I/A
              </button>
              <label className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-emerald-700" />
                {importing ? 'Mengimpor...' : 'Import Excel'}
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  disabled={importing || !classId}
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    e.target.value = '';
                    handleImportExcel(f);
                  }}
                  className="hidden"
                />
              </label>
            </>
          )}
          <button
            type="button"
            disabled={!classId}
            onClick={async () => {
              if (dirtyStudentIds.size > 0) await flushSaveEntries();
              downloadFileAuthenticated(
                `/api/leger/export-excel?academic_year_id=${ayId}&semester=${semester}&class_id=${classId}`,
                `leger_nilai_kelas_${sheetData?.class_name || classId}_${semester}.xlsx`,
              ).catch((e) => notify('error', (e as Error).message));
            }}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Export Excel
          </button>
          <button
            type="button"
            disabled={!classId}
            onClick={openPdfPreview}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Eye className="w-3.5 h-3.5 text-[#0B4EA2]" />
            Pratinjau PDF
          </button>
          <button
            type="button"
            disabled={!classId}
            onClick={async () => {
              if (dirtyStudentIds.size > 0) await flushSaveEntries();
              downloadFileAuthenticated(
                `/api/leger/export-pdf?academic_year_id=${ayId}&semester=${semester}&class_id=${classId}`,
                `leger_nilai_kelas_${sheetData?.class_name || classId}_${semester}_F4.pdf`,
              ).catch((e) => notify('error', (e as Error).message));
            }}
            className="px-3 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            PDF F4 Landscape
          </button>
          {canEdit && (
            <button
              type="button"
              disabled={dirtyStudentIds.size === 0 || saveState === 'saving'}
              onClick={() => flushSaveEntries()}
              className="px-3 py-2 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan Nilai
            </button>
          )}
        </div>
      </div>

      {/* Filter & Pengaturan Leger */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label htmlFor="leger-ay" className="block text-xs font-semibold text-slate-600 mb-1">
              Tahun Pelajaran
            </label>
            <select
              id="leger-ay"
              value={ayId}
              onChange={(e) => setAyId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {options?.academic_years.map((ay) => (
                <option key={ay.id} value={ay.id}>
                  {ay.name} {ay.is_active ? '(Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="leger-semester" className="block text-xs font-semibold text-slate-600 mb-1">
              Semester
            </label>
            <select
              id="leger-semester"
              value={semester}
              onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Ganjil">Ganjil</option>
              <option value="Genap">Genap</option>
            </select>
          </div>
          <div>
            <label htmlFor="leger-class" className="block text-xs font-semibold text-slate-600 mb-1">
              Kelas / Rombel
            </label>
            <select
              id="leger-class"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {availableClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="leger-homeroom" className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Wali Kelas
            </label>
            <input
              id="leger-homeroom"
              type="text"
              disabled={!canEdit}
              value={homeroomTeacher}
              onChange={(e) => setHomeroomTeacher(e.target.value)}
              placeholder="Nama & gelar wali kelas"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="leger-ekskul" className="block text-xs font-semibold text-slate-600 mb-1">
              Ekstrakurikuler
            </label>
            <input
              id="leger-ekskul"
              type="text"
              disabled={!canEdit}
              value={ekskulName}
              onChange={(e) => setEkskulName(e.target.value)}
              placeholder="Contoh: Pramuka"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="leger-docyear" className="block text-xs font-semibold text-slate-600 mb-1">
              Tahun Dokumen
            </label>
            <div className="flex gap-1.5">
              <input
                id="leger-docyear"
                type="text"
                disabled={!canEdit}
                value={documentYear}
                onChange={(e) => setDocumentYear(e.target.value)}
                className="w-24 px-2.5 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
              {canEdit && (
                <button
                  type="button"
                  disabled={savingSetup || !classId}
                  onClick={() => handleSaveSetup()}
                  className="flex-1 px-2.5 py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingSetup ? '...' : 'Simpan'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-100">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari siswa berdasarkan nama, NISN, atau NIS..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <span>
              Total Siswa: <strong className="font-mono text-slate-900">{entries.length}</strong>
            </span>
            <span>
              Rata-rata Kelas: <strong className="font-mono text-[#0B4EA2]">{classAverageSummary}</strong>
            </span>
            <span className="text-slate-400">
              Tips: Kosong = tidak dihitung; <strong className="text-slate-600">0</strong> tetap dihitung · Tempel langsung dari Excel (Ctrl+V).
            </span>
          </div>
        </div>
      </div>

      {/* Leger Spreadsheet Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Memuat data leger kelas...</div>
        ) : !classId ? (
          <div className="p-10 text-center text-sm text-slate-500">Pilih kelas terlebih dahulu untuk mengelola leger nilai.</div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada siswa aktif di kelas ini atau pencarian tidak cocok.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[65vh]">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-20 bg-slate-100 text-slate-800 shadow-[0_1px_0_0_#cbd5e1]">
                <tr>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-center w-10 bg-slate-100">
                    NO
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-300 px-3 py-2 text-left min-w-[200px] sticky left-0 z-30 bg-slate-100"
                  >
                    NAMA SISWA
                  </th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-center min-w-[95px] bg-slate-100">
                    NISN
                  </th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-2 text-center min-w-[75px] bg-slate-100">
                    NIS
                  </th>
                  <th
                    colSpan={subjectsConfig.length + 2}
                    className="border border-slate-300 px-2 py-1.5 text-center font-bold bg-sky-50/90 text-slate-900"
                  >
                    MATA PELAJARAN
                  </th>
                  <th
                    colSpan={3}
                    className="border border-slate-300 px-2 py-1.5 text-center font-bold bg-amber-50/80 text-slate-900"
                  >
                    Ketidakhadiran
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold bg-emerald-50/80 text-slate-900">
                    Ekstra
                  </th>
                </tr>
                <tr>
                  {subjectsConfig.map((subj) => (
                    <th
                      key={subj.key}
                      title={subj.label}
                      className="border border-slate-300 px-1.5 py-1.5 text-center font-bold min-w-[62px] bg-sky-50/50"
                    >
                      {subj.code}
                    </th>
                  ))}
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold min-w-[68px] bg-slate-100">
                    Jumlah
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold min-w-[76px] bg-slate-100">
                    Rata_rata
                  </th>
                  <th className="border border-slate-300 px-1.5 py-1.5 text-center font-bold min-w-[52px] bg-amber-50/50">
                    Sakit
                  </th>
                  <th className="border border-slate-300 px-1.5 py-1.5 text-center font-bold min-w-[52px] bg-amber-50/50">
                    Izin
                  </th>
                  <th className="border border-slate-300 px-1.5 py-1.5 text-center font-bold min-w-[52px] bg-amber-50/50">
                    Alpa
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-center font-bold min-w-[82px] bg-emerald-50/50">
                    {ekskulName || 'Ekstra'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((row, rowIdx) => (
                  <tr key={row.student_id} className="hover:bg-sky-50/30 bg-white">
                    <td className="border border-slate-200 px-2 py-1 text-center font-mono text-slate-500">
                      {rowIdx + 1}
                    </td>
                    <td className="border border-slate-200 px-3 py-1 font-medium text-slate-900 sticky left-0 z-10 bg-white whitespace-nowrap">
                      {row.full_name}
                    </td>
                    <td className="border border-slate-200 px-2 py-1 text-center font-mono tabular-nums text-slate-600">
                      {row.nisn || '-'}
                    </td>
                    <td className="border border-slate-200 px-2 py-1 text-center font-mono tabular-nums text-slate-600">
                      {row.nis}
                    </td>

                    {subjectsConfig.map((subj, colIdx) => {
                      const key = `${row.student_id}:${subj.key}`;
                      const rawStr = draftInputs[key] ?? '';
                      const parsed = parseScoreInputLocal(rawStr);
                      return (
                        <td key={subj.key} className="border border-slate-200 p-0">
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={!canEdit}
                            data-leger-row={rowIdx}
                            data-leger-col={colIdx}
                            aria-label={`Nilai ${subj.code} untuk ${row.full_name}`}
                            value={rawStr}
                            onChange={(e) => handleScoreChange(row.student_id, subj.key, e.target.value)}
                            onBlur={() => handleScoreBlur(row.student_id, subj.key)}
                            onKeyDown={(e) => handleScoreKeyDown(e, rowIdx, colIdx)}
                            onPaste={(e) => handleExcelPaste(e, rowIdx, colIdx)}
                            placeholder="-"
                            className={`w-full px-1.5 py-1.5 text-center font-mono tabular-nums focus:outline-none focus:bg-sky-100/70 ${
                              !parsed.valid ? 'bg-red-50 text-red-700 font-bold' : 'text-slate-900'
                            }`}
                          />
                        </td>
                      );
                    })}

                    <td className="border border-slate-200 px-2 py-1 text-center font-mono font-bold tabular-nums bg-slate-50 text-slate-900">
                      {row.total_score > 0 || Object.values(row.scores).some((v) => v === 0)
                        ? formatScoreInputValue(row.total_score)
                        : '0'}
                    </td>
                    <td className="border border-slate-200 px-2 py-1 text-center font-mono font-bold tabular-nums bg-slate-50 text-[#0B4EA2]">
                      {formatIndoDecimal(row.average_score, 2)}
                    </td>

                    <td className="border border-slate-200 p-0">
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit}
                        aria-label={`Sakit untuk ${row.full_name}`}
                        value={row.sick_count}
                        onChange={(e) => handleAttendanceFieldChange(row.student_id, 'sick_count', e.target.value)}
                        className={`w-full px-1 py-1.5 text-center font-mono tabular-nums focus:outline-none focus:bg-amber-50 ${
                          row.attendance_override ? 'font-semibold text-amber-800' : 'text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="border border-slate-200 p-0">
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit}
                        aria-label={`Izin untuk ${row.full_name}`}
                        value={row.permit_count}
                        onChange={(e) => handleAttendanceFieldChange(row.student_id, 'permit_count', e.target.value)}
                        className={`w-full px-1 py-1.5 text-center font-mono tabular-nums focus:outline-none focus:bg-amber-50 ${
                          row.attendance_override ? 'font-semibold text-amber-800' : 'text-slate-700'
                        }`}
                      />
                    </td>
                    <td className="border border-slate-200 p-0">
                      <input
                        type="number"
                        min={0}
                        disabled={!canEdit}
                        aria-label={`Alpa untuk ${row.full_name}`}
                        value={row.alpha_count}
                        onChange={(e) => handleAttendanceFieldChange(row.student_id, 'alpha_count', e.target.value)}
                        className={`w-full px-1 py-1.5 text-center font-mono tabular-nums focus:outline-none focus:bg-amber-50 ${
                          row.attendance_override ? 'font-semibold text-amber-800' : 'text-slate-700'
                        }`}
                      />
                    </td>

                    <td className="border border-slate-200 p-0.5">
                      <select
                        disabled={!canEdit}
                        aria-label={`Predikat ekstra untuk ${row.full_name}`}
                        value={row.extracurricular_predicate || ''}
                        onChange={(e) => handleEkskulPredicateChange(row.student_id, e.target.value)}
                        className="w-full px-1.5 py-1 text-center font-semibold bg-white rounded focus:outline-none"
                      >
                        <option value="">-</option>
                        {(options?.ekskul_predicates || ['SB', 'B', 'C', 'K']).map((pred) => (
                          <option key={pred} value={pred}>
                            {pred}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manage Subjects Modal */}
      {showSubjectsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Kelola Mata Pelajaran Leger</h3>
                <p className="text-xs text-slate-500">
                  Tambah, ubah kode/nama, urutkan, atau hapus kolom mata pelajaran untuk kelas {sheetData?.class_name}.
                </p>
              </div>
              <button type="button" onClick={() => setShowSubjectsModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {modalSubjects.map((s, idx) => (
                <div key={s.key} className="flex items-center gap-2 border border-slate-200 rounded-lg p-2 bg-slate-50/70">
                  <span className="font-mono text-xs text-slate-400 w-5 text-center">{idx + 1}</span>
                  <input
                    type="text"
                    value={s.code}
                    onChange={(e) =>
                      setModalSubjects((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, code: e.target.value } : item)),
                      )
                    }
                    placeholder="Kode (mis. PAI)"
                    className="w-24 px-2 py-1.5 text-xs font-bold border border-slate-300 rounded bg-white"
                  />
                  <input
                    type="text"
                    value={s.label}
                    onChange={(e) =>
                      setModalSubjects((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                      )
                    }
                    placeholder="Nama lengkap mata pelajaran"
                    className="flex-1 px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveModalSubject(idx, -1)}
                    className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    title="Geser ke atas"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === modalSubjects.length - 1}
                    onClick={() => moveModalSubject(idx, 1)}
                    className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    title="Geser ke bawah"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={modalSubjects.length <= 1}
                    onClick={() => setModalSubjects((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-500 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                    title="Hapus mapel"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-3 flex flex-wrap gap-2">
              <input
                type="text"
                value={newSubCode}
                onChange={(e) => setNewSubCode(e.target.value)}
                placeholder="Kode baru (mis. BING)"
                className="w-36 px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newSubLabel}
                onChange={(e) => setNewSubLabel(e.target.value)}
                placeholder="Nama mata pelajaran baru"
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddModalSubject}
                className="px-3 py-2 text-xs font-semibold bg-[#007D99] text-white rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Mapel
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubjectsModal(false)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={saveModalSubjects}
                className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer"
              >
                Terapkan Susunan Mapel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PDF Preview Modal */}
      {previewPdfUrl && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Pratinjau Dokumen Leger Nilai Rapor — Kelas {sheetData?.class_name} ({semester})
                </h3>
                <p className="text-xs text-slate-500">Format F4 Landscape dengan tanda tangan Kepala Sekolah dan Wali Kelas</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewPdfUrl);
                  setPreviewPdfUrl('');
                }}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-2">
              <iframe src={previewPdfUrl} title="Pratinjau PDF Leger" className="w-full h-full bg-white rounded" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
