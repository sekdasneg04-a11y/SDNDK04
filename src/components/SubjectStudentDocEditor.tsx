import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Calendar,
  CheckCheck,
  Copy,
  Download,
  Eraser,
  FilePlus2,
  FileSpreadsheet,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiFetch,
  downloadSubjectStudentDocExcel,
  downloadSubjectStudentDocPdf,
} from '../api/client';
import type {
  AcademicYear,
  AuthUser,
  SchoolClass,
  SchoolSettings,
  SubjectItem,
  TeacherStaff,
} from '../types';
import {
  addDateColumnPreservingRecords,
  clearAttendanceForDate,
  computeStudentAttendanceRecap,
  createDefaultSubjectPaperConfig,
  formatMonthsSpanLabel,
  formatRomanClassLabel,
  generateAutoMonthDates,
  generateMonthlyMeetingDates,
  getDaysInCalendarMonth,
  INDONESIAN_MONTH_NAMES,
  INDONESIAN_WEEKDAY_OPTIONS,
  markAllPresentForActiveDates,
  markAllPresentForDate,
  mergeMonthDatesIntoConfig,
  moveDateColumn,
  removeDateColumnPreservingRecords,
  resolveSubjectStudentLayout,
  setStudentAttendanceMark,
  type AttendanceMark,
  type DateConfigMode,
  type SubjectAttendanceDateColumn,
  type SubjectAttendanceDocRecord,
  type SubjectAttendancePaperConfig,
  type SubjectOrientationMode,
  type SubjectPaperSize,
} from '../utils/subjectStudentAttendanceLogic';
import {
  SubjectStudentPrintPreviewModal,
  type PreviewSubjectStudentRow,
} from './SubjectStudentPrintPreviewModal';

type BrushMode = 'cycle' | 'H' | 'S' | 'I' | 'A' | 'clear';

interface SubjectStudentDocEditorProps {
  user: AuthUser;
  settings: SchoolSettings;
  academicYears: AcademicYear[];
  classes: SchoolClass[];
  subjects: SubjectItem[];
  teachers: TeacherStaff[];
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

function getNextCycleMark(current: AttendanceMark | '' | null | undefined): AttendanceMark | null {
  if (!current) return 'H';
  if (current === 'H') return 'S';
  if (current === 'S') return 'I';
  if (current === 'I') return 'A';
  return null;
}

export const SubjectStudentDocEditor: React.FC<SubjectStudentDocEditorProps> = ({
  user,
  settings,
  academicYears,
  classes,
  subjects,
  teachers,
  notify,
}) => {
  const canManage =
    user.roleCode === 'admin' ||
    user.roleCode === 'guru_mapel' ||
    user.roleCode === 'guru' ||
    user.permissions.includes('attendance.subject.manage') ||
    user.permissions.includes('attendance.manage');

  const now = new Date();
  const [docs, setDocs] = useState<SubjectAttendanceDocRecord[]>([]);
  const [activeDocId, setActiveDocId] = useState<number | null>(null);
  const [doc, setDoc] = useState<SubjectAttendanceDocRecord | null>(null);
  const [students, setStudents] = useState<PreviewSubjectStudentRow[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);

  // Interactive sheet state
  const [selectedDateISO, setSelectedDateISO] = useState('');
  const [brushMode, setBrushMode] = useState<BrushMode>('cycle');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Date controls & automatic present toggle
  const [autoMarkPresentOnAddDate, setAutoMarkPresentOnAddDate] = useState(false);
  const [excludeWeekends, setExcludeWeekends] = useState(true);
  const [manualDateInput, setManualDateInput] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
  );
  const [manualLabelInput, setManualLabelInput] = useState('');
  const [customPickerMonth, setCustomPickerMonth] = useState(now.getMonth() + 1);
  const [customPickerYear, setCustomPickerYear] = useState(now.getFullYear());
  const [monthGenMonth, setMonthGenMonth] = useState(now.getMonth() + 1);
  const [monthGenYear, setMonthGenYear] = useState(now.getFullYear());
  const [monthGenWeekday, setMonthGenWeekday] = useState(1);
  const [monthGenCount, setMonthGenCount] = useState(4);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dupWarningMessage, setDupWarningMessage] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState({
    teacherId: '',
    subjectId: '',
    classId: '',
    academicYearId: '',
    semester: 'Ganjil' as 'Ganjil' | 'Genap',
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    title: '',
    datePreset: 'weekly_4' as 'weekly_4' | 'manual' | 'auto' | 'custom',
    meetingWeekday: 1,
    meetingCount: 4,
    excludeWeekends: true,
    paperSize: 'F4' as SubjectPaperSize,
    orientation: 'auto' as SubjectOrientationMode,
  });

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showResetMarksConfirm, setShowResetMarksConfirm] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Seed default create form selections when master options arrive
  useEffect(() => {
    if (academicYears.length === 0 && classes.length === 0) return;
    const activeAy = academicYears.find((a) => a.is_active === 1) ?? academicYears[0];
    const defaultTeacher =
      (user.teacherStaffId ? teachers.find((t) => t.id === user.teacherStaffId) : null) ||
      teachers.find((t) => t.category === 'guru_mapel') ||
      teachers[0];
    const defaultSubj =
      (defaultTeacher?.subject_ids?.[0] ? subjects.find((s) => s.id === defaultTeacher.subject_ids?.[0]) : null) ||
      subjects[0];
    const validClasses = classes.filter((c) => c.is_archived !== 1);
    const defaultClass =
      (user.assignedClassIds.length > 0 ? validClasses.find((c) => user.assignedClassIds.includes(c.id)) : null) ||
      validClasses.find((c) => c.name === '6D' || c.name === '6A') ||
      validClasses[0];

    setCreateForm((prev) => ({
      ...prev,
      academicYearId: prev.academicYearId || (activeAy ? String(activeAy.id) : ''),
      semester: activeAy ? activeAy.active_semester : prev.semester,
      teacherId: prev.teacherId || (defaultTeacher ? String(defaultTeacher.id) : ''),
      subjectId: prev.subjectId || (defaultSubj ? String(defaultSubj.id) : ''),
      classId: prev.classId || (defaultClass ? String(defaultClass.id) : ''),
    }));
  }, [academicYears, classes, subjects, teachers, user.teacherStaffId, user.assignedClassIds]);

  const loadDocById = useCallback(
    async (id: number) => {
      setLoadingDoc(true);
      try {
        const res = await apiFetch<{ doc: SubjectAttendanceDocRecord; students: PreviewSubjectStudentRow[] }>(
          `/api/subject-student-docs/${id}`,
        );
        setDoc(res.doc);
        setStudents(res.students || []);
        setActiveDocId(res.doc.id);
        setSelectedDateISO(res.doc.datesConfig?.[0]?.date || '');
        setCustomPickerMonth(res.doc.month);
        setCustomPickerYear(res.doc.year);
        setMonthGenMonth(res.doc.month);
        setMonthGenYear(res.doc.year);
        setDirty(false);
        setLastSavedAt(res.doc.updatedAt ? res.doc.updatedAt.slice(11, 16) : null);
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setLoadingDoc(false);
      }
    },
    [notify],
  );

  const loadDocsList = useCallback(
    async (preferredId?: number | null) => {
      setLoadingList(true);
      try {
        const res = await apiFetch<{ items: SubjectAttendanceDocRecord[] }>('/api/subject-student-docs');
        const list = res.items || [];
        setDocs(list);
        const targetId =
          preferredId && list.some((d) => d.id === preferredId)
            ? preferredId
            : activeDocId && list.some((d) => d.id === activeDocId)
              ? activeDocId
              : list[0]?.id || null;
        if (targetId) {
          await loadDocById(targetId);
        } else {
          setDoc(null);
          setStudents([]);
          setActiveDocId(null);
        }
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setLoadingList(false);
      }
    },
    [activeDocId, loadDocById, notify],
  );

  useEffect(() => {
    loadDocsList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistDoc = useCallback(
    async (targetDoc: SubjectAttendanceDocRecord, silent = false) => {
      setSaving(true);
      try {
        const res = await apiFetch<{
          doc: SubjectAttendanceDocRecord;
          students: PreviewSubjectStudentRow[];
          message?: string;
        }>(`/api/subject-student-docs/${targetDoc.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            teacherId: targetDoc.teacherId,
            teacherName: targetDoc.teacherName,
            teacherNip: targetDoc.teacherNip,
            subjectId: targetDoc.subjectId,
            subjectCode: targetDoc.subjectCode,
            subjectName: targetDoc.subjectName,
            classId: targetDoc.classId,
            academicYearId: targetDoc.academicYearId,
            semester: targetDoc.semester,
            month: targetDoc.month,
            year: targetDoc.year,
            title: targetDoc.title,
            dateMode: targetDoc.dateMode,
            datesConfig: targetDoc.datesConfig,
            attendanceRecords: targetDoc.attendanceRecords,
            paperConfig: targetDoc.paperConfig,
            notes: targetDoc.notes,
          }),
        });
        setDoc(res.doc);
        if (res.students) setStudents(res.students);
        setDocs((prev) => prev.map((d) => (d.id === res.doc.id ? res.doc : d)));
        setDirty(false);
        setLastSavedAt(new Date().toTimeString().slice(0, 5));
        if (!silent) {
          notify('success', res.message || 'Data absensi siswa berhasil disimpan permanen.');
        }
      } catch (err) {
        notify('error', (err as Error).message);
      } finally {
        setSaving(false);
      }
    },
    [notify],
  );

  const scheduleAutoSave = useCallback(
    (nextDoc: SubjectAttendanceDocRecord) => {
      if (!canManage) return;
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      autoSaveTimerRef.current = setTimeout(() => {
        persistDoc(nextDoc, true);
      }, 1000);
    },
    [canManage, persistDoc],
  );

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, []);

  const updateDocState = (updater: (prev: SubjectAttendanceDocRecord) => SubjectAttendanceDocRecord, triggerAutosave = true) => {
    setDoc((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      setDirty(true);
      if (triggerAutosave) {
        scheduleAutoSave(next);
      }
      return next;
    });
  };

  const handleCellClick = (studentId: number, dateISO: string) => {
    if (!canManage || !doc) return;
    const currentMark = doc.attendanceRecords[String(studentId)]?.[dateISO] || null;
    let nextMark: AttendanceMark | null = null;
    if (brushMode === 'clear') {
      nextMark = null;
    } else if (brushMode === 'cycle') {
      nextMark = getNextCycleMark(currentMark);
    } else {
      nextMark = currentMark === brushMode ? null : brushMode;
    }
    updateDocState((prev) => ({
      ...prev,
      attendanceRecords: setStudentAttendanceMark(prev.attendanceRecords, studentId, dateISO, nextMark),
    }));
  };

  // --- Date Configuration Handlers ---
  const handleSwitchDateMode = (mode: DateConfigMode) => {
    if (!doc) return;
    if (mode === 'auto' && doc.datesConfig.length === 0) {
      const autoDates = generateAutoMonthDates(doc.year, doc.month, { excludeWeekends });
      updateDocState((prev) => ({ ...prev, dateMode: mode, datesConfig: autoDates }));
    } else {
      updateDocState((prev) => ({ ...prev, dateMode: mode }));
    }
  };

  const handleRegenerateAutoDates = (targetMonth: number, targetYear: number, skipWeekends: boolean) => {
    if (!doc) return;
    const generated = generateAutoMonthDates(targetYear, targetMonth, { excludeWeekends: skipWeekends });
    updateDocState((prev) => ({
      ...prev,
      dateMode: 'auto',
      month: targetMonth,
      year: targetYear,
      datesConfig: generated,
    }));
    setCustomPickerMonth(targetMonth);
    setCustomPickerYear(targetYear);
  };

  const handleAddManualDate = () => {
    if (!doc || !manualDateInput) return;
    if (doc.datesConfig.some((c) => c.date === manualDateInput)) {
      notify('info', `Tanggal ${manualDateInput} sudah ada pada tabel.`);
      return;
    }
    const studentIds = students.map((s) => s.student_id);
    updateDocState((prev) => {
      const nextCols = addDateColumnPreservingRecords(prev.datesConfig, manualDateInput, {
        label: manualLabelInput.trim() || undefined,
      });
      const nextRecords =
        autoMarkPresentOnAddDate && studentIds.length > 0
          ? markAllPresentForDate(prev.attendanceRecords, studentIds, manualDateInput, { onlyEmpty: true }).records
          : prev.attendanceRecords;
      return {
        ...prev,
        datesConfig: nextCols,
        attendanceRecords: nextRecords,
      };
    });
    setManualLabelInput('');
  };

  const handleToggleCustomCalendarDay = (dayNum: number) => {
    if (!doc) return;
    const dateISO = `${customPickerYear}-${String(customPickerMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const exists = doc.datesConfig.some((c) => c.date === dateISO);
    const studentIds = students.map((s) => s.student_id);
    // Adding or removing date columns NEVER alters attendanceRecords[studentId][dateISO]!
    updateDocState((prev) => {
      const nextCols = exists
        ? removeDateColumnPreservingRecords(prev.datesConfig, dateISO)
        : addDateColumnPreservingRecords(prev.datesConfig, dateISO, { sortChronological: true });
      const nextRecords =
        !exists && autoMarkPresentOnAddDate && studentIds.length > 0
          ? markAllPresentForDate(prev.attendanceRecords, studentIds, dateISO, { onlyEmpty: true }).records
          : prev.attendanceRecords;
      return {
        ...prev,
        dateMode: 'custom',
        datesConfig: nextCols,
        attendanceRecords: nextRecords,
      };
    });
  };

  const handleApplyMonthMeetings = (mergeMode: 'append' | 'replace_month') => {
    if (!doc || !canManage) return;
    const generated = generateMonthlyMeetingDates(monthGenYear, monthGenMonth, {
      weekday: monthGenWeekday,
      count: monthGenCount,
    });
    const studentIds = students.map((s) => s.student_id);
    updateDocState((prev) => {
      const mergedCols = mergeMonthDatesIntoConfig(
        prev.datesConfig,
        generated,
        mergeMode,
        monthGenYear,
        monthGenMonth,
      );
      const nextRecords =
        autoMarkPresentOnAddDate && studentIds.length > 0
          ? markAllPresentForActiveDates(prev.attendanceRecords, studentIds, generated, { onlyEmpty: true }).records
          : prev.attendanceRecords;
      return {
        ...prev,
        dateMode: 'custom',
        datesConfig: mergedCols,
        attendanceRecords: nextRecords,
      };
    });
    const monthLabel = INDONESIAN_MONTH_NAMES[monthGenMonth - 1] || String(monthGenMonth);
    notify(
      'success',
      `${generated.length} tanggal pertemuan bulan ${monthLabel} ${monthGenYear} berhasil ${
        mergeMode === 'append' ? 'ditambahkan' : 'diterapkan'
      }${autoMarkPresentOnAddDate ? ' dan semua siswa otomatis Hadir (H)' : ''}.`,
    );
  };

  const handleUpdateColumnDate = (index: number, newDateISO: string) => {
    if (!doc || !/^\d{4}-\d{2}-\d{2}$/.test(newDateISO)) return;
    if (doc.datesConfig.some((c, i) => i !== index && c.date === newDateISO)) {
      notify('error', 'Tanggal tersebut sudah ada di kolom lain.');
      return;
    }
    updateDocState((prev) => {
      const updated = prev.datesConfig.map((c, i) =>
        i === index ? { ...c, id: newDateISO, date: newDateISO, label: String(Number(newDateISO.slice(8, 10))) } : c,
      );
      return { ...prev, datesConfig: updated };
    });
  };

  const handleRemoveDateCol = (dateISO: string) => {
    // Only removes from datesConfig; saved attendanceRecords are preserved!
    updateDocState((prev) => ({
      ...prev,
      datesConfig: removeDateColumnPreservingRecords(prev.datesConfig, dateISO),
    }));
  };

  const handleMoveDateCol = (index: number, direction: -1 | 1) => {
    updateDocState((prev) => ({
      ...prev,
      datesConfig: moveDateColumn(prev.datesConfig, index, direction),
    }));
  };

  const handleSortDatesAsc = () => {
    updateDocState((prev) => ({
      ...prev,
      datesConfig: [...prev.datesConfig].sort((a, b) => a.date.localeCompare(b.date)),
    }));
  };

  // --- Create / Duplicate / Delete Document ---
  const submitCreateDoc = async (allowDuplicate = false) => {
    if (!createForm.classId || !createForm.subjectId) {
      notify('error', 'Pilih Kelas dan Mata Pelajaran terlebih dahulu.');
      return;
    }
    setCreating(true);
    try {
      const resolvedDateMode: DateConfigMode =
        createForm.datePreset === 'weekly_4' ? 'custom' : createForm.datePreset;
      const presetDates =
        createForm.datePreset === 'weekly_4'
          ? generateMonthlyMeetingDates(Number(createForm.year), Number(createForm.month), {
              weekday: createForm.meetingWeekday,
              count: createForm.meetingCount,
            })
          : undefined;

      const res = await apiFetch<{
        ok?: boolean;
        requiresConfirmation?: boolean;
        message?: string;
        doc?: SubjectAttendanceDocRecord;
        students?: PreviewSubjectStudentRow[];
      }>('/api/subject-student-docs', {
        method: 'POST',
        body: JSON.stringify({
          teacherId: createForm.teacherId ? Number(createForm.teacherId) : null,
          subjectId: Number(createForm.subjectId),
          classId: Number(createForm.classId),
          academicYearId: Number(createForm.academicYearId || 1),
          semester: createForm.semester,
          month: Number(createForm.month),
          year: Number(createForm.year),
          title: createForm.title.trim() || undefined,
          dateMode: resolvedDateMode,
          excludeWeekends: createForm.excludeWeekends,
          datesConfig: presetDates,
          paperConfig: {
            ...createDefaultSubjectPaperConfig(),
            paperSize: createForm.paperSize,
            orientation: createForm.orientation,
          },
          allowDuplicate,
        }),
      });

      if (res.requiresConfirmation) {
        setDupWarningMessage(
          res.message ||
            'Dokumen absensi untuk kombinasi Guru, Mapel, Kelas, Bulan, dan Tahun ini sudah ada. Tetap buat dokumen baru?',
        );
        return;
      }

      setDupWarningMessage(null);
      setShowCreateModal(false);
      notify('success', res.message || 'Dokumen daftar hadir dibuat (kolom kehadiran kosong secara default).');
      if (res.doc) {
        await loadDocsList(res.doc.id);
      }
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleDuplicateDoc = async () => {
    if (!doc) return;
    try {
      const res = await apiFetch<{ doc: SubjectAttendanceDocRecord; message: string }>(
        `/api/subject-student-docs/${doc.id}/duplicate`,
        { method: 'POST' },
      );
      notify('success', res.message);
      if (res.doc) {
        await loadDocsList(res.doc.id);
      }
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDeleteDoc = async () => {
    if (!doc) return;
    setDeleting(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/subject-student-docs/${doc.id}`, {
        method: 'DELETE',
      });
      setShowDeleteConfirm(false);
      notify('success', res.message);
      setActiveDocId(null);
      await loadDocsList(null);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleClearAllMarks = () => {
    updateDocState((prev) => ({ ...prev, attendanceRecords: {} }));
    setShowResetMarksConfirm(false);
    notify('info', 'Semua kolom kehadiran dikosongkan.');
  };

  const handleMarkAllPresentForAllDates = async () => {
    if (!canManage || !doc) return;
    if (students.length === 0) {
      notify('info', `Belum ada siswa aktif terdaftar di kelas ${doc.className}.`);
      return;
    }
    if (doc.datesConfig.length === 0) {
      notify('info', 'Tambahkan minimal satu kolom tanggal terlebih dahulu.');
      return;
    }
    const studentIds = students.map((s) => s.student_id);
    const res = markAllPresentForActiveDates(doc.attendanceRecords, studentIds, doc.datesConfig, {
      onlyEmpty: true,
    });
    if (res.filledCount === 0) {
      notify('info', 'Seluruh sel pada tanggal aktif sudah terisi.');
      return;
    }
    const nextDoc: SubjectAttendanceDocRecord = { ...doc, attendanceRecords: res.records };
    setDoc(nextDoc);
    setDirty(true);
    await persistDoc(nextDoc, true);
    notify('success', `Semua sel kosong (${res.filledCount} sel) otomatis ditandai Hadir (H) dan tersimpan.`);
  };

  const handleMarkAllPresentForSingleDate = async (dateISO: string, dateLabel: string) => {
    if (!canManage || !doc || !dateISO) return;
    if (students.length === 0) {
      notify('info', `Belum ada siswa aktif terdaftar di kelas ${doc.className}.`);
      return;
    }
    const studentIds = students.map((s) => s.student_id);
    const res = markAllPresentForDate(doc.attendanceRecords, studentIds, dateISO, {
      onlyEmpty: false,
    });
    if (res.filledCount === 0) {
      notify('info', `Seluruh siswa pada tanggal ${dateLabel} sudah ditandai Hadir (H).`);
      return;
    }
    const nextDoc: SubjectAttendanceDocRecord = { ...doc, attendanceRecords: res.records };
    setDoc(nextDoc);
    setDirty(true);
    await persistDoc(nextDoc, true);
    notify('success', `${res.filledCount} siswa pada tanggal ${dateLabel} otomatis ditandai Hadir (H) dan tersimpan.`);
  };

  const handleClearSingleDate = async (dateISO: string, dateLabel: string) => {
    if (!canManage || !doc || !dateISO) return;
    const studentIds = students.map((s) => s.student_id);
    const res = clearAttendanceForDate(doc.attendanceRecords, studentIds, dateISO);
    if (res.clearedCount === 0) {
      notify('info', `Kolom tanggal ${dateLabel} memang sudah kosong.`);
      return;
    }
    const nextDoc: SubjectAttendanceDocRecord = { ...doc, attendanceRecords: res.records };
    setDoc(nextDoc);
    setDirty(true);
    await persistDoc(nextDoc, true);
    notify('info', `Tanggal ${dateLabel} (${res.clearedCount} catatan) dikosongkan / direset dan tersimpan.`);
  };

  const activeSelectedDateCol = useMemo(() => {
    if (!doc || doc.datesConfig.length === 0) return null;
    return doc.datesConfig.find((c) => c.date === selectedDateISO) || doc.datesConfig[0];
  }, [doc, selectedDateISO]);

  // --- Export Actions ---
  const buildRenderPayload = () => {
    if (!doc) return null;
    return {
      academicYearName: doc.academicYearName,
      semester: doc.semester,
      className: doc.className,
      subjectName: doc.subjectName,
      subjectCode: doc.subjectCode,
      teacherName: doc.teacherName,
      teacherNip: doc.teacherNip,
      month: doc.month,
      year: doc.year,
      datesConfig: doc.datesConfig,
      students,
      attendanceRecords: doc.attendanceRecords,
      paperConfig: doc.paperConfig,
      settings,
    };
  };

  const handleExportPdf = async () => {
    if (!doc) return;
    setExportingPdf(true);
    try {
      if (dirty) await persistDoc(doc, true);
      const payload = buildRenderPayload();
      await downloadSubjectStudentDocPdf(
        payload,
        `Daftar_Hadir_${doc.subjectName.replace(/\s+/g, '_')}_${doc.className}.pdf`,
      );
      notify('success', 'Dokumen PDF berhasil diunduh.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportExcel = async () => {
    if (!doc) return;
    setExportingExcel(true);
    try {
      if (dirty) await persistDoc(doc, true);
      const payload = buildRenderPayload();
      await downloadSubjectStudentDocExcel(
        payload,
        `Daftar_Hadir_${doc.subjectName.replace(/\s+/g, '_')}_${doc.className}.xlsx`,
      );
      notify('success', 'File Excel (.xlsx) berhasil diunduh.');
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setExportingExcel(false);
    }
  };

  const layout = useMemo(() => {
    if (!doc) return null;
    const longestName = students.reduce((m, s) => Math.max(m, (s.full_name || '').length), 24);
    return resolveSubjectStudentLayout(doc.paperConfig, Math.max(1, doc.datesConfig.length), longestName);
  }, [doc, students]);

  const validClasses = useMemo(() => classes.filter((c) => c.is_archived !== 1), [classes]);
  const customCalendarDays = getDaysInCalendarMonth(customPickerYear, customPickerMonth);

  return (
    <div className="space-y-4">
      {/* Document Management & Selector Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex-1 min-w-[260px]">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Dokumen Daftar Hadir Tersimpan ({docs.length} dokumen)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Pilih dokumen absensi siswa guru mata pelajaran"
                value={activeDocId ?? ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  if (id) loadDocById(id);
                }}
                disabled={loadingList}
                className="flex-1 min-w-[240px] px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white"
              >
                {docs.length === 0 ? (
                  <option value="">Belum ada dokumen absensi — klik Buat Dokumen Baru</option>
                ) : (
                  docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.subjectName} · Kelas {d.className} · {INDONESIAN_MONTH_NAMES[d.month - 1]} {d.year} · ({d.teacherName})
                    </option>
                  ))
                )}
              </select>

              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    setDupWarningMessage(null);
                    setShowCreateModal(true);
                  }}
                  className="px-3.5 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  Buat Dokumen Baru
                </button>
              )}

              {doc && canManage && (
                <>
                  <button
                    type="button"
                    onClick={handleDuplicateDoc}
                    title="Buat salinan dokumen baru dengan kolom kehadiran kosong"
                    className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#007D99]" />
                    Duplikat
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    title="Hapus dokumen ini"
                    className="px-3 py-2 text-xs font-semibold border border-red-200 bg-white hover:bg-red-50 text-red-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus
                  </button>
                </>
              )}
            </div>
          </div>

          {doc && (
            <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-4">
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={exportingExcel}
                className="px-3 py-2 text-xs font-semibold border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {exportingExcel ? 'Mengekspor...' : 'Ekspor Excel (.xlsx)'}
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={exportingPdf}
                className="px-3 py-2 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingPdf ? 'Membuat PDF...' : 'Ekspor PDF'}
              </button>
              <button
                type="button"
                onClick={() => setShowPrintPreview(true)}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Pratinjau &amp; Cetak
              </button>
            </div>
          )}
        </div>
      </div>

      {loadingList || loadingDoc ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Memuat dokumen daftar hadir siswa guru mata pelajaran...
        </div>
      ) : !doc ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <div className="text-base font-bold text-slate-800">Belum Ada Dokumen Absensi Siswa Guru Mata Pelajaran</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Klik tombol &ldquo;Buat Dokumen Baru&rdquo; untuk memilih mata pelajaran, kelas, guru pengampu, bulan, dan pengaturan tanggal kehadiran. Semua nama siswa kelas terisi otomatis dengan kolom kehadiran kosong.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Buat Dokumen Daftar Hadir
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Date Mode & Paper Layout Configuration Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              {/* 3 Date Modes Switcher */}
              <div className="space-y-1">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#0B4EA2]" />
                  Pengaturan Bulan &amp; Tanggal Absensi ({doc.datesConfig.length} tanggal aktif)
                </div>
                <div className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { key: 'auto', label: 'A. Otomatis (Kalender Bulan)' },
                      { key: 'manual', label: 'B. Manual (Satu per Satu)' },
                      { key: 'custom', label: 'C. Custom (Pilih & Urutkan)' },
                    ] as Array<{ key: DateConfigMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      disabled={!canManage}
                      onClick={() => handleSwitchDateMode(m.key)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                        doc.dateMode === m.key
                          ? 'bg-white text-[#0B4EA2] shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Paper Quick Config */}
              <div className="flex flex-wrap items-end gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Kertas</label>
                  <select
                    aria-label="Ukuran kertas dokumen"
                    value={doc.paperConfig.paperSize}
                    onChange={(e) =>
                      updateDocState((prev) => ({
                        ...prev,
                        paperConfig: { ...prev.paperConfig, paperSize: e.target.value as SubjectPaperSize },
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium"
                  >
                    <option value="F4">F4 / Folio (215 × 330 mm)</option>
                    <option value="A4">A4 (210 × 297 mm)</option>
                    <option value="Custom">Custom ({doc.paperConfig.customWidthMm}×{doc.paperConfig.customHeightMm} mm)</option>
                  </select>
                </div>

                {doc.paperConfig.paperSize === 'Custom' && (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label="Lebar kertas custom mm"
                      min={120}
                      max={600}
                      value={doc.paperConfig.customWidthMm}
                      onChange={(e) =>
                        updateDocState((prev) => ({
                          ...prev,
                          paperConfig: { ...prev.paperConfig, customWidthMm: Number(e.target.value) || 215 },
                        }))
                      }
                      className="w-16 px-2 py-1.5 text-xs border border-slate-300 rounded-lg font-mono"
                    />
                    <span className="text-xs text-slate-400">×</span>
                    <input
                      type="number"
                      aria-label="Tinggi kertas custom mm"
                      min={120}
                      max={600}
                      value={doc.paperConfig.customHeightMm}
                      onChange={(e) =>
                        updateDocState((prev) => ({
                          ...prev,
                          paperConfig: { ...prev.paperConfig, customHeightMm: Number(e.target.value) || 330 },
                        }))
                      }
                      className="w-16 px-2 py-1.5 text-xs border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Orientasi</label>
                  <select
                    aria-label="Orientasi kertas dokumen"
                    value={doc.paperConfig.orientation}
                    onChange={(e) =>
                      updateDocState((prev) => ({
                        ...prev,
                        paperConfig: { ...prev.paperConfig, orientation: e.target.value as SubjectOrientationMode },
                      }))
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium"
                  >
                    <option value="auto">
                      Otomatis ({layout?.suggestedOrientation === 'landscape' ? 'Landscape' : 'Portrait'})
                    </option>
                    <option value="portrait">Portrait (Tegak)</option>
                    <option value="landscape">Landscape (Mendatar)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Active Date Mode Panel */}
            {doc.dateMode === 'auto' && (
              <div className="flex flex-wrap items-end gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bulan</label>
                  <select
                    value={doc.month}
                    onChange={(e) => handleRegenerateAutoDates(Number(e.target.value), doc.year, excludeWeekends)}
                    className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {INDONESIAN_MONTH_NAMES.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun</label>
                  <input
                    type="number"
                    min={2020}
                    max={2040}
                    value={doc.year}
                    onChange={(e) => handleRegenerateAutoDates(doc.month, Number(e.target.value) || now.getFullYear(), excludeWeekends)}
                    className="w-24 px-3 py-1.5 border border-slate-300 rounded-lg font-mono bg-white"
                  />
                </div>
                <label className="flex items-center gap-2 py-1.5 cursor-pointer font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={excludeWeekends}
                    onChange={(e) => {
                      setExcludeWeekends(e.target.checked);
                      handleRegenerateAutoDates(doc.month, doc.year, e.target.checked);
                    }}
                  />
                  Lewati Sabtu &amp; Minggu
                </label>
                <button
                  type="button"
                  onClick={() => handleRegenerateAutoDates(doc.month, doc.year, excludeWeekends)}
                  className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold text-[#0B4EA2] cursor-pointer"
                >
                  Perbarui Tanggal Bulan
                </button>
                <span className="text-[11px] text-slate-500">
                  Kolom kehadiran tetap kosong sampai guru mengisi status H/S/I/A.
                </span>
              </div>
            )}

            {doc.dateMode === 'manual' && (
              <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tanggal Pembelajaran</label>
                    <input
                      type="date"
                      value={manualDateInput}
                      onChange={(e) => setManualDateInput(e.target.value)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Label Kolom (Opsional)</label>
                    <input
                      type="text"
                      value={manualLabelInput}
                      onChange={(e) => setManualLabelInput(e.target.value)}
                      placeholder="otomatis angka tgl"
                      className="w-36 px-3 py-1.5 border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddManualDate}
                    className="px-3.5 py-1.5 bg-[#0B4EA2] hover:bg-[#083D82] text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Tanggal
                  </button>
                  {doc.datesConfig.length > 1 && (
                    <button
                      type="button"
                      onClick={handleSortDatesAsc}
                      className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 rounded-lg font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      Urutkan Tanggal
                    </button>
                  )}
                </div>

                {/* Editable Manual Date Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {doc.datesConfig.map((col, idx) => (
                    <div
                      key={col.id}
                      className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1 shadow-xs"
                    >
                      <input
                        type="date"
                        aria-label={`Ubah tanggal kolom ${idx + 1}`}
                        value={col.date}
                        onChange={(e) => handleUpdateColumnDate(idx, e.target.value)}
                        className="text-[11px] font-mono border-none focus:outline-none bg-transparent"
                      />
                      <button
                        type="button"
                        aria-label="Geser kiri"
                        disabled={idx === 0}
                        onClick={() => handleMoveDateCol(idx, -1)}
                        className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Geser kanan"
                        disabled={idx === doc.datesConfig.length - 1}
                        onClick={() => handleMoveDateCol(idx, 1)}
                        className="p-0.5 text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus tanggal ${col.date}`}
                        onClick={() => handleRemoveDateCol(col.date)}
                        className="p-0.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {doc.dateMode === 'custom' && (
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-700">Pilih Tanggal di Bulan:</span>
                    <select
                      aria-label="Bulan kalender custom"
                      value={customPickerMonth}
                      onChange={(e) => setCustomPickerMonth(Number(e.target.value))}
                      className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white"
                    >
                      {INDONESIAN_MONTH_NAMES.map((m, i) => (
                        <option key={m} value={i + 1}>{m}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      aria-label="Tahun kalender custom"
                      min={2020}
                      max={2040}
                      value={customPickerYear}
                      onChange={(e) => setCustomPickerYear(Number(e.target.value) || now.getFullYear())}
                      className="w-20 px-2.5 py-1 border border-slate-300 rounded-lg bg-white font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSortDatesAsc}
                      className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowUpDown className="w-3 h-3" />
                      Urutkan Tanggal
                    </button>
                    <span className="text-[11px] text-emerald-700 font-medium">
                      Menambah/menghapus kolom tanggal tidak menghapus nilai kehadiran yang tersimpan.
                    </span>
                  </div>
                </div>

                {/* Day Toggle Grid */}
                <div className="flex flex-wrap gap-1">
                  {Array.from({ length: customCalendarDays }, (_, i) => i + 1).map((dayNum) => {
                    const dateISO = `${customPickerYear}-${String(customPickerMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                    const selected = doc.datesConfig.some((c) => c.date === dateISO);
                    const dow = new Date(Date.UTC(customPickerYear, customPickerMonth - 1, dayNum)).getUTCDay();
                    const isWeekend = dow === 0 || dow === 6;
                    return (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() => handleToggleCustomCalendarDay(dayNum)}
                        className={`w-8 h-8 rounded-md font-mono font-semibold border cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                            : isWeekend
                              ? 'bg-slate-100 text-slate-400 border-slate-200 hover:bg-slate-200'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-50'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>

                {/* Reorder / Remove Active Custom Columns */}
                {doc.datesConfig.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200">
                    <span className="text-[11px] font-semibold text-slate-600 mr-1">Urutan Kolom Aktif:</span>
                    {doc.datesConfig.map((col, idx) => (
                      <div
                        key={col.id}
                        className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded px-2 py-0.5 font-mono text-[11px]"
                      >
                        <span className="font-bold text-[#0B4EA2]">{col.label}</span>
                        <span className="text-slate-400">({col.date.slice(5)})</span>
                        <button
                          type="button"
                          aria-label="Geser kiri"
                          disabled={idx === 0}
                          onClick={() => handleMoveDateCol(idx, -1)}
                          className="text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="Geser kanan"
                          disabled={idx === doc.datesConfig.length - 1}
                          onClick={() => handleMoveDateCol(idx, 1)}
                          className="text-slate-400 hover:text-slate-800 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus kolom ${col.date}`}
                          onClick={() => handleRemoveDateCol(col.date)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {/* Quick Add 1 Month = 4 Meetings or Custom */}
            {canManage && (
              <div className="flex flex-wrap items-end gap-2.5 bg-sky-50/70 border border-sky-200 rounded-lg p-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tambah Bulan</label>
                  <select
                    aria-label="Bulan tambahan pertemuan"
                    value={monthGenMonth}
                    onChange={(e) => setMonthGenMonth(Number(e.target.value))}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {INDONESIAN_MONTH_NAMES.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun</label>
                  <input
                    type="number"
                    aria-label="Tahun tambahan pertemuan"
                    min={2020}
                    max={2040}
                    value={monthGenYear}
                    onChange={(e) => setMonthGenYear(Number(e.target.value) || now.getFullYear())}
                    className="w-20 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hari Jadwal</label>
                  <select
                    aria-label="Hari jadwal pertemuan mingguan"
                    value={monthGenWeekday}
                    onChange={(e) => setMonthGenWeekday(Number(e.target.value))}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    {INDONESIAN_WEEKDAY_OPTIONS.map((w) => (
                      <option key={w.value} value={w.value}>{w.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pertemuan / Bulan</label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label="Jumlah pertemuan per bulan"
                      min={1}
                      max={31}
                      value={monthGenCount}
                      onChange={(e) => setMonthGenCount(Math.max(1, Math.min(31, Number(e.target.value) || 4)))}
                      className="w-16 px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-center bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setMonthGenCount(4)}
                      className={`px-2 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        monthGenCount === 4
                          ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      4x
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleApplyMonthMeetings('append')}
                  className="px-3 py-1.5 bg-[#0B4EA2] hover:bg-[#083D82] text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambahkan Bulan ({monthGenCount} Pertemuan)
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyMonthMeetings('replace_month')}
                  title="Ganti tanggal pada bulan terpilih dengan jumlah pertemuan ini tanpa menghapus data bulan lain"
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-lg cursor-pointer"
                >
                  Terapkan ke Bulan Ini
                </button>
                <span className="text-[11px] text-slate-600 ml-auto">
                  Default 4x pertemuan/bulan (1x seminggu), jumlah &amp; tanggal bisa dicustom kapan saja.
                </span>
              </div>
            )}
          </div>

          {/* Interactive Brush Bar & Per-Date Quick Actions */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
            {canManage && doc.datesConfig.length > 0 && activeSelectedDateCol && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-700">Tanggal Tertentu:</span>
                  <select
                    aria-label="Pilih tanggal tertentu untuk semua hadir atau reset"
                    value={activeSelectedDateCol.date}
                    onChange={(e) => setSelectedDateISO(e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono font-semibold text-slate-800"
                  >
                    {doc.datesConfig.map((c) => (
                      <option key={c.id} value={c.date}>
                        Tgl {c.label} ({c.date})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={students.length === 0 || saving}
                    onClick={() => handleMarkAllPresentForSingleDate(activeSelectedDateCol.date, activeSelectedDateCol.label)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Semua Hadir Tgl {activeSelectedDateCol.label}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleClearSingleDate(activeSelectedDateCol.date, activeSelectedDateCol.label)}
                    className="px-3 py-1.5 border border-red-200 bg-white hover:bg-red-50 text-red-700 font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Kosongkan / Reset Tgl {activeSelectedDateCol.label}
                  </button>
                </div>
                <span className="text-[11px] text-slate-500">
                  Pilih tanggal atau klik angka tanggal di tabel untuk mengisi semua Hadir / mengosongkan tanggal tersebut.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-700 mr-1">Mode Isi Sel:</span>
                {(
                  [
                    { key: 'cycle', label: 'Siklus (Kosong→H→S→I→A)', activeClass: 'bg-slate-800 text-white border-slate-800' },
                    { key: 'H', label: 'H (Hadir)', activeClass: 'bg-emerald-600 text-white border-emerald-600' },
                    { key: 'S', label: 'S (Sakit)', activeClass: 'bg-amber-600 text-white border-amber-600' },
                    { key: 'I', label: 'I (Izin)', activeClass: 'bg-sky-600 text-white border-sky-600' },
                    { key: 'A', label: 'A (Alpa)', activeClass: 'bg-red-600 text-white border-red-600' },
                    { key: 'clear', label: 'Hapus Isi', activeClass: 'bg-rose-600 text-white border-rose-600' },
                  ] as Array<{ key: BrushMode; label: string; activeClass: string }>
                ).map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    disabled={!canManage}
                    onClick={() => setBrushMode(b.key)}
                    className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      brushMode === b.key
                        ? b.activeClass
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {b.key === 'clear' && <Eraser className="w-3 h-3 inline mr-1" />}
                    {b.label}
                  </button>
                ))}
                {canManage && (
                  <label
                    title="Jika dicentang, tanggal atau bulan baru yang ditambahkan akan otomatis terisi Hadir (H)"
                    className="ml-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 text-emerald-900 font-semibold cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={autoMarkPresentOnAddDate}
                      onChange={(e) => setAutoMarkPresentOnAddDate(e.target.checked)}
                    />
                    Auto-H saat tambah tanggal
                  </label>
                )}
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-slate-500">
                    {saving
                      ? 'Menyimpan otomatis...'
                      : dirty
                        ? 'Perubahan belum tersimpan'
                        : lastSavedAt
                          ? `Tersimpan (${lastSavedAt})`
                          : 'Tersimpan'}
                  </span>
                  <button
                    type="button"
                    onClick={handleMarkAllPresentForAllDates}
                    disabled={students.length === 0 || doc.datesConfig.length === 0}
                    title="Tandai Hadir (H) otomatis pada seluruh sel kosong di semua tanggal aktif"
                    className="px-3 py-1.5 text-xs font-semibold border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Semua Hadir (Semua Tgl)
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowResetMarksConfirm(true)}
                    className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Kosongkan Semua
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => persistDoc(doc, false)}
                    className="px-4 py-1.5 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Menyimpan...' : 'Simpan Absensi'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* PDF-Format Official Interactive Document Sheet */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-7 space-y-4 overflow-x-auto">
            {/* Document Official Header */}
            <div className="text-center space-y-0.5 font-serif">
              <div className="text-base sm:text-lg font-bold tracking-wide text-black">
                DAFTAR HADIR SISWA
              </div>
              <div className="text-sm sm:text-base font-bold text-black">
                TAHUN PELAJARAN {(doc.academicYearName || '2026/2027').replace('/', '/ ')}
              </div>
              <div className="text-xs text-slate-700">
                {(settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI').toUpperCase()} · NPSN {settings.npsn || '20202080'}
              </div>
            </div>

            {/* Metadata Row */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 text-xs sm:text-sm font-serif text-black">
              <div className="space-y-0.5">
                <div className="font-bold">MATA PELAJARAN : {doc.subjectName}</div>
                <div>
                  Guru Mata Pelajaran : {doc.teacherName || '-'}
                  {doc.teacherNip ? ` (NIP. ${doc.teacherNip})` : ''}
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-base font-bold">KELAS : {formatRomanClassLabel(doc.className)}</div>
                <div className="text-xs">Semester {doc.semester}</div>
              </div>
            </div>

            {/* PDF-Structure Interactive Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs text-black" style={{ border: '2px solid #000' }}>
                <thead>
                  <tr className="bg-slate-50 font-bold">
                    <th rowSpan={2} className="border border-black px-2 py-1.5 text-center w-11 leading-tight">
                      NO<br />ABS
                    </th>
                    <th rowSpan={2} className="border border-black px-2 py-1.5 text-center w-24 leading-tight">
                      NO<br />INDUK
                    </th>
                    <th rowSpan={2} className="border border-black border-r-2 px-3 py-1.5 text-center min-w-[210px]">
                      NAMA
                    </th>
                    <th
                      colSpan={Math.max(1, doc.datesConfig.length)}
                      className="border border-black border-r-2 px-3 py-1 text-left tracking-wide"
                    >
                      BULAN : {formatMonthsSpanLabel(doc.datesConfig, doc.month, doc.year)}
                    </th>
                    <th colSpan={4} className="border border-black px-2 py-1 text-center">
                      JUMLAH
                    </th>
                  </tr>
                  <tr className="bg-slate-50 font-bold">
                    {doc.datesConfig.length === 0 ? (
                      <th className="border border-black border-r-2 px-3 py-1 text-center text-slate-400">
                        (Belum ada tanggal — tambahkan di atas)
                      </th>
                    ) : (
                      doc.datesConfig.map((col, idx) => {
                        const isSelectedCol = activeSelectedDateCol?.date === col.date;
                        return (
                          <th
                            key={col.id}
                            title={col.date}
                            className={`border border-black px-1 py-1 text-center min-w-[44px] font-mono ${
                              idx === doc.datesConfig.length - 1 ? 'border-r-2' : ''
                            } ${isSelectedCol ? 'bg-sky-100' : ''}`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedDateISO(col.date)}
                              title={`Pilih tanggal ${col.date}`}
                              className="leading-tight font-bold hover:text-[#0B4EA2] cursor-pointer w-full"
                            >
                              {col.label}
                            </button>
                            {canManage && students.length > 0 && (
                              <div className="mt-0.5 flex items-center justify-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleMarkAllPresentForSingleDate(col.date, col.label)}
                                  title={`Semua hadir tanggal ${col.date}`}
                                  aria-label={`Semua hadir tanggal ${col.date}`}
                                  className="px-1 py-0.5 text-[9px] font-bold leading-none rounded bg-emerald-100 hover:bg-emerald-600 text-emerald-800 hover:text-white transition-colors cursor-pointer"
                                >
                                  ✓H
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleClearSingleDate(col.date, col.label)}
                                  title={`Kosongkan / Reset tanggal ${col.date}`}
                                  aria-label={`Kosongkan atau reset tanggal ${col.date}`}
                                  className="px-1 py-0.5 text-[9px] font-bold leading-none rounded bg-rose-100 hover:bg-red-600 text-red-700 hover:text-white transition-colors cursor-pointer"
                                >
                                  ↺
                                </button>
                              </div>
                            )}
                          </th>
                        );
                      })
                    )}
                    <th className="border border-black px-2 py-1 text-center w-9 bg-emerald-50 text-emerald-900">H</th>
                    <th className="border border-black px-2 py-1 text-center w-9 bg-amber-50 text-amber-900">S</th>
                    <th className="border border-black px-2 py-1 text-center w-9 bg-sky-50 text-sky-900">I</th>
                    <th className="border border-black px-2 py-1 text-center w-9 bg-red-50 text-red-900">A</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7 + Math.max(1, doc.datesConfig.length)}
                        className="border border-black py-8 text-center text-slate-500"
                      >
                        Belum ada siswa aktif terdaftar di kelas {doc.className}.
                      </td>
                    </tr>
                  ) : (
                    students.map((st, idx) => {
                      const stMarks = doc.attendanceRecords[String(st.student_id)] || {};
                      const recap = computeStudentAttendanceRecap(stMarks, doc.datesConfig);
                      return (
                        <tr key={st.student_id} className="hover:bg-sky-50/40">
                          <td className="border border-black px-2 py-1.5 text-center font-mono">{idx + 1}</td>
                          <td className="border border-black px-2 py-1.5 text-center font-mono">{st.nis}</td>
                          <td className="border border-black border-r-2 px-3 py-1.5 font-medium whitespace-normal break-words">
                            {st.full_name}
                          </td>
                          {doc.datesConfig.length === 0 ? (
                            <td className="border border-black border-r-2 text-center text-slate-300">-</td>
                          ) : (
                            doc.datesConfig.map((col, cIdx) => {
                              const mark = stMarks[col.date] || null;
                              const markStyle =
                                mark === 'H'
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : mark === 'S'
                                    ? 'bg-amber-50 text-amber-800'
                                    : mark === 'I'
                                      ? 'bg-sky-50 text-sky-800'
                                      : mark === 'A'
                                        ? 'bg-red-50 text-red-800'
                                        : 'bg-white text-slate-300 hover:bg-slate-50';
                              return (
                                <td
                                  key={col.id}
                                  className={`border border-black p-0 text-center ${
                                    cIdx === doc.datesConfig.length - 1 ? 'border-r-2' : ''
                                  }`}
                                >
                                  <button
                                    type="button"
                                    disabled={!canManage}
                                    aria-label={`${st.full_name} ${col.date}: ${mark || 'kosong'}`}
                                    onClick={() => handleCellClick(st.student_id, col.date)}
                                    className={`w-full h-8 font-mono font-bold text-xs cursor-pointer transition-colors ${markStyle}`}
                                  >
                                    {mark || ''}
                                  </button>
                                </td>
                              );
                            })
                          )}
                          <td className="border border-black px-1.5 py-1 text-center font-mono font-bold text-emerald-800 bg-emerald-50/40">
                            {recap.hadir > 0 ? recap.hadir : ''}
                          </td>
                          <td className="border border-black px-1.5 py-1 text-center font-mono font-bold text-amber-800 bg-amber-50/40">
                            {recap.sakit > 0 ? recap.sakit : ''}
                          </td>
                          <td className="border border-black px-1.5 py-1 text-center font-mono font-bold text-sky-800 bg-sky-50/40">
                            {recap.izin > 0 ? recap.izin : ''}
                          </td>
                          <td className="border border-black px-1.5 py-1 text-center font-mono font-bold text-red-800 bg-red-50/40">
                            {recap.alpha > 0 ? recap.alpha : ''}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Official Signatures Footer Preview */}
            <div className="flex flex-col sm:flex-row justify-between gap-6 pt-4 px-2 font-serif text-xs sm:text-sm text-black">
              <div>
                <div>Mengetahui,</div>
                <div>{settings.signer_title || 'Kepala Sekolah'}</div>
                <div className="h-12" />
                <div className="font-bold underline">{settings.signer_name || 'SUKAESIH, S.Pd'}</div>
                <div>NIP. {settings.signer_nip || '197504081998032003'}</div>
              </div>
              <div className="sm:min-w-[230px]">
                <div>
                  {settings.city_name || 'Jakarta'},{' '}
                  {doc.datesConfig.length > 0
                    ? `${Number(doc.datesConfig[doc.datesConfig.length - 1].date.slice(8, 10))} ${
                        INDONESIAN_MONTH_NAMES[Number(doc.datesConfig[doc.datesConfig.length - 1].date.slice(5, 7)) - 1] || ''
                      } ${doc.datesConfig[doc.datesConfig.length - 1].date.slice(0, 4)}`
                    : `${getDaysInCalendarMonth(doc.year, doc.month)} ${INDONESIAN_MONTH_NAMES[doc.month - 1]} ${doc.year}`}
                </div>
                <div>Guru Mata Pelajaran</div>
                <div className="h-12" />
                <div className="font-bold underline">{doc.teacherName || '........................................'}</div>
                <div>{doc.teacherNip ? `NIP. ${doc.teacherNip}` : 'NIP. .................................'}</div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Create New Subject Attendance Document Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Buat Dokumen Absensi Siswa Guru Mapel Baru</h3>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setDupWarningMessage(null);
                }}
                className="p-1 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {dupWarningMessage && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg space-y-2.5 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong>Dokumen Serupa Sudah Ada:</strong> {dupWarningMessage}
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDupWarningMessage(null)}
                    className="px-3 py-1 bg-white border border-amber-300 rounded font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => submitCreateDoc(true)}
                    className="px-3 py-1 bg-[#0B4EA2] text-white rounded font-semibold cursor-pointer"
                  >
                    Buat Dokumen Tetap
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Guru Mata Pelajaran *</label>
                <select
                  value={createForm.teacherId}
                  onChange={(e) => setCreateForm({ ...createForm, teacherId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Pilih Guru --</option>
                  {teachers
                    .filter((t) => t.is_active !== 0)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mata Pelajaran *</label>
                <select
                  value={createForm.subjectId}
                  onChange={(e) => setCreateForm({ ...createForm, subjectId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Pilih Mapel --</option>
                  {subjects
                    .filter((s) => s.is_active !== 0)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        [{s.code}] {s.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kelas *</label>
                <select
                  value={createForm.classId}
                  onChange={(e) => setCreateForm({ ...createForm, classId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {validClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tahun Pelajaran &amp; Semester</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={createForm.academicYearId}
                    onChange={(e) => setCreateForm({ ...createForm, academicYearId: e.target.value })}
                    className="px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.id}>
                        {ay.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={createForm.semester}
                    onChange={(e) => setCreateForm({ ...createForm, semester: e.target.value as 'Ganjil' | 'Genap' })}
                    className="px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Ganjil">Ganjil</option>
                    <option value="Genap">Genap</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Bulan</label>
                <select
                  value={createForm.month}
                  onChange={(e) => setCreateForm({ ...createForm, month: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {INDONESIAN_MONTH_NAMES.map((m, i) => (
                    <option key={m} value={i + 1}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tahun</label>
                <input
                  type="number"
                  min={2020}
                  max={2040}
                  value={createForm.year}
                  onChange={(e) => setCreateForm({ ...createForm, year: Number(e.target.value) || now.getFullYear() })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mode Tanggal Awal</label>
                <select
                  value={createForm.datePreset}
                  onChange={(e) =>
                    setCreateForm({
                      ...createForm,
                      datePreset: e.target.value as 'weekly_4' | 'manual' | 'auto' | 'custom',
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="weekly_4">4x Pertemuan / Bulan (1x Seminggu / Custom)</option>
                  <option value="manual">Manual (isi tanggal sendiri)</option>
                  <option value="auto">Otomatis (kalender sebulan penuh)</option>
                  <option value="custom">Custom (pilih tanggal tertentu)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Kertas &amp; Orientasi</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={createForm.paperSize}
                    onChange={(e) => setCreateForm({ ...createForm, paperSize: e.target.value as SubjectPaperSize })}
                    className="px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="F4">F4 / Folio</option>
                    <option value="A4">A4</option>
                    <option value="Custom">Custom</option>
                  </select>
                  <select
                    value={createForm.orientation}
                    onChange={(e) => setCreateForm({ ...createForm, orientation: e.target.value as SubjectOrientationMode })}
                    className="px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="auto">Otomatis</option>
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </div>
              </div>
              {createForm.datePreset === 'weekly_4' && (
                <div className="sm:col-span-2 grid grid-cols-2 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hari Jadwal Mengajar</label>
                    <select
                      value={createForm.meetingWeekday}
                      onChange={(e) => setCreateForm({ ...createForm, meetingWeekday: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {INDONESIAN_WEEKDAY_OPTIONS.map((w) => (
                        <option key={w.value} value={w.value}>{w.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jumlah Pertemuan (Custom)</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={createForm.meetingCount}
                      onChange={(e) =>
                        setCreateForm({
                          ...createForm,
                          meetingCount: Math.max(1, Math.min(31, Number(e.target.value) || 4)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono bg-white"
                    />
                  </div>
                </div>
              )}
              {createForm.datePreset === 'auto' && (
                <div className="sm:col-span-2">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                    <input
                      type="checkbox"
                      checked={createForm.excludeWeekends}
                      onChange={(e) => setCreateForm({ ...createForm, excludeWeekends: e.target.checked })}
                    />
                    Lewati hari Sabtu &amp; Minggu saat membuat tanggal otomatis
                  </label>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Judul Dokumen (Opsional)</label>
                <input
                  type="text"
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  placeholder="Otomatis terisi berdasarkan Mapel, Kelas, Bulan & Tahun"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-[11px] text-sky-900">
              Semua nama siswa aktif pada kelas terpilih akan dimuat otomatis, dan seluruh kolom kehadiran dibiarkan{' '}
              <strong>kosong secara default</strong> hingga Anda mengisinya.
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => submitCreateDoc(false)}
                className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg cursor-pointer disabled:opacity-60"
              >
                {creating ? 'Membuat Dokumen...' : 'Buat Dokumen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Document Modal */}
      {showDeleteConfirm && doc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-900">Hapus Dokumen Absensi?</h3>
            <p className="text-xs text-slate-600">
              Dokumen <strong>{doc.title}</strong> beserta seluruh catatan kehadirannya akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="px-4 py-2 text-xs font-semibold border rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteDoc}
                className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-lg cursor-pointer"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Dokumen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear All Marks Modal */}
      {showResetMarksConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="font-bold text-slate-900">Kosongkan Semua Kolom Kehadiran?</h3>
            <p className="text-xs text-slate-600">
              Seluruh status H, S, I, dan A pada dokumen ini akan dikosongkan. Daftar siswa dan kolom tanggal tetap dipertahankan.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetMarksConfirm(false)}
                className="px-4 py-2 text-xs font-semibold border rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleClearAllMarks}
                className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-lg cursor-pointer"
              >
                Ya, Kosongkan Semua
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Preview Modal */}
      {doc && (
        <SubjectStudentPrintPreviewModal
          open={showPrintPreview}
          onClose={() => setShowPrintPreview(false)}
          academicYearName={doc.academicYearName}
          semester={doc.semester}
          className={doc.className}
          subjectName={doc.subjectName}
          subjectCode={doc.subjectCode}
          teacherName={doc.teacherName}
          teacherNip={doc.teacherNip}
          month={doc.month}
          year={doc.year}
          datesConfig={doc.datesConfig}
          students={students}
          attendanceRecords={doc.attendanceRecords}
          paperConfig={doc.paperConfig}
          onUpdatePaperConfig={async (nextPaper, persist) => {
            const updatedDoc: SubjectAttendanceDocRecord = { ...doc, paperConfig: nextPaper };
            updateDocState((prev) => ({ ...prev, paperConfig: nextPaper }), !persist);
            if (persist) {
              await persistDoc(updatedDoc, true);
            }
          }}
          settings={settings}
          notify={notify}
        />
      )}
    </div>
  );
};
