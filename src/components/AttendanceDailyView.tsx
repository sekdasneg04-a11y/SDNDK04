import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarOff, CheckCheck, Download, Eraser, Printer, RotateCcw, Save, SlidersHorizontal, UserPlus, X } from 'lucide-react';
import { apiFetch, downloadFileAuthenticated } from '../api/client';
import type { AcademicYear, AuthUser, SchoolClass, SchoolSettings } from '../types';
import { AttendancePrintPreviewModal } from './AttendancePrintPreviewModal';

type CellMark = 'H' | 'S' | 'I' | 'A' | null;
type BrushMode = 'cycle' | 'H' | 'S' | 'I' | 'A' | 'clear';

interface MonthlyStudentGridRow {
  student_id: number;
  nis: string;
  full_name: string;
  gender: 'L' | 'P';
  dayMap: Record<number, 'H' | 'S' | 'I' | 'A' | 'LIBUR' | null>;
}

interface AttendanceDailyViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  viewMode?: 'daily' | 'homeroom';
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

function toRomanClass(name: string): string {
  const m = /^(\d+)\s*(.*)$/.exec((name || '').trim());
  if (!m) return name;
  const g = Number(m[1]);
  const sec = m[2].trim().toUpperCase();
  if (g >= 1 && g <= 12) {
    return sec ? `${ROMANS[g - 1]} ${sec}` : ROMANS[g - 1];
  }
  return name;
}

function getNextCycleStatus(current: CellMark): CellMark {
  if (current === null) return 'H';
  if (current === 'H') return 'S';
  if (current === 'S') return 'I';
  if (current === 'I') return 'A';
  return null;
}

export const AttendanceDailyView: React.FC<AttendanceDailyViewProps> = ({
  user,
  settings,
  viewMode = 'daily',
  notify,
}) => {
  const canManage = user.roleCode === 'admin' || user.permissions.includes('attendance.manage');

  const nowDate = new Date();
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [ayId, setAyId] = useState('');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [classId, setClassId] = useState('');
  const [year, setYear] = useState(nowDate.getFullYear());
  const [month, setMonth] = useState(nowDate.getMonth() + 1);

  const [daysInMonth, setDaysInMonth] = useState(31);
  const [academicYearName, setAcademicYearName] = useState('2026/2027');
  const [className, setClassName] = useState('');
  const [homeroomTeacher, setHomeroomTeacher] = useState('');
  const [homeroomNip, setHomeroomNip] = useState('');

  const [students, setStudents] = useState<Array<{ student_id: number; nis: string; full_name: string; gender: 'L' | 'P' }>>([]);
  // marks[studentId][day] = 'H' | 'S' | 'I' | 'A' | null
  const [marks, setMarks] = useState<Record<number, Record<number, CellMark>>>({});
  const [holidays, setHolidays] = useState<Record<number, boolean>>({});
  const [holidayNotes, setHolidayNotes] = useState<Record<number, string>>({});
  const [dirtyDays, setDirtyDays] = useState<Set<number>>(new Set());
  const [metaDirty, setMetaDirty] = useState(false);

  const [selectedDay, setSelectedDay] = useState<number>(nowDate.getDate());
  const [brushMode, setBrushMode] = useState<BrushMode>('cycle');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const todayISO = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportPeriod, setExportPeriod] = useState<'monthly' | 'daily' | 'weekly' | 'custom_range'>('monthly');
  const [exportDate, setExportDate] = useState(todayISO);
  const [exportStartDate, setExportStartDate] = useState(todayISO);
  const [exportEndDate, setExportEndDate] = useState(todayISO);

  // Reset Daily Attendance Modal
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetDate, setResetDate] = useState(todayISO);
  const [resetReason, setResetReason] = useState('');
  const [resetting, setResetting] = useState(false);

  // Kelola Anggota Kelas (Roster Action) Modal
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [rosterAction, setRosterAction] = useState<'add_to_class' | 'remove_from_class' | 'transfer_class'>('add_to_class');
  const [allSchoolStudents, setAllSchoolStudents] = useState<Array<{ id: number; nis: string; full_name: string; class_id: number | null; class_name: string | null }>>([]);
  const [rosterStudentId, setRosterStudentId] = useState('');
  const [rosterTargetClassId, setRosterTargetClassId] = useState('');
  const [rosterEffectiveDate, setRosterEffectiveDate] = useState(todayISO);
  const [rosterReason, setRosterReason] = useState('');
  const [savingRoster, setSavingRoster] = useState(false);

  const isGuru = user.roleCode === 'guru';

  useEffect(() => {
    Promise.all([
      apiFetch<{ academic_years: AcademicYear[] }>('/api/students/academic-years'),
      apiFetch<{ classes: SchoolClass[] }>('/api/students/classes'),
    ])
      .then(([ayRes, clsRes]) => {
        setAcademicYears(ayRes.academic_years);
        setClasses(clsRes.classes);
        const activeAy = ayRes.academic_years.find((a) => a.is_active === 1) ?? ayRes.academic_years[0];
        if (activeAy) {
          setAyId(String(activeAy.id));
          setSemester(activeAy.active_semester);
          const firstClass = clsRes.classes.find((c) => c.academic_year_id === activeAy.id) ?? clsRes.classes[0];
          if (firstClass) setClassId(String(firstClass.id));
        } else if (clsRes.classes[0]) {
          setClassId(String(clsRes.classes[0].id));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!ayId || classes.length === 0) return;
    const inAy = classes.filter((c) => String(c.academic_year_id) === ayId);
    if (inAy.length > 0 && !inAy.some((c) => String(c.id) === classId)) {
      setClassId(String(inAy[0].id));
    }
  }, [ayId, classes, classId]);

  const loadMonthlySheet = useCallback(async () => {
    if (!classId || !ayId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        class_id: classId,
        academic_year_id: ayId,
        semester,
        year: String(year),
        month: String(month),
      });
      const res = await apiFetch<{
        daysInMonth: number;
        academicYearName: string;
        classInfo: {
          id: number;
          name: string;
          roman_name: string;
          homeroom_teacher: string | null;
          homeroom_nip: string | null;
        } | null;
        holidays: Record<number, { is_holiday: boolean; notes: string | null }>;
        rows: MonthlyStudentGridRow[];
      }>(`/api/attendance/monthly?${qs.toString()}`);

      setDaysInMonth(res.daysInMonth);
      setAcademicYearName(res.academicYearName || '2026/2027');
      setClassName(res.classInfo?.name || '');

      const rawTeacher = (res.classInfo?.homeroom_teacher || '').trim();
      setHomeroomTeacher(/^wali kelas\s+/i.test(rawTeacher) ? '' : rawTeacher);
      setHomeroomNip((res.classInfo?.homeroom_nip || '').trim());

      const holMap: Record<number, boolean> = {};
      const noteMap: Record<number, string> = {};
      for (let d = 1; d <= res.daysInMonth; d++) {
        if (res.holidays?.[d]?.is_holiday) {
          holMap[d] = true;
          if (res.holidays[d].notes) noteMap[d] = String(res.holidays[d].notes);
        }
      }

      const markMap: Record<number, Record<number, CellMark>> = {};
      const stuList: Array<{ student_id: number; nis: string; full_name: string; gender: 'L' | 'P' }> = [];

      for (const r of res.rows) {
        stuList.push({ student_id: r.student_id, nis: r.nis, full_name: r.full_name, gender: r.gender });
        const stuDays: Record<number, CellMark> = {};
        for (let d = 1; d <= res.daysInMonth; d++) {
          const v = r.dayMap?.[d];
          if (v === 'LIBUR') {
            holMap[d] = true;
            stuDays[d] = null;
          } else if (v === 'H' || v === 'S' || v === 'I' || v === 'A') {
            stuDays[d] = v;
          } else {
            stuDays[d] = null;
          }
        }
        markMap[r.student_id] = stuDays;
      }

      setStudents(stuList);
      setMarks(markMap);
      setHolidays(holMap);
      setHolidayNotes(noteMap);
      setDirtyDays(new Set());
      setMetaDirty(false);
      setSelectedDay((prev) => Math.min(Math.max(1, prev), res.daysInMonth));
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [classId, ayId, semester, year, month, notify]);

  useEffect(() => {
    loadMonthlySheet();
  }, [loadMonthlySheet]);

  const markDayDirty = (d: number) => {
    setDirtyDays((prev) => {
      const next = new Set(prev);
      next.add(d);
      return next;
    });
  };

  const handleCellClick = (studentId: number, day: number) => {
    if (!canManage || day > daysInMonth || holidays[day]) return;
    setSelectedDay(day);
    setMarks((prev) => {
      const cur = prev[studentId]?.[day] ?? null;
      const nextVal: CellMark =
        brushMode === 'cycle'
          ? getNextCycleStatus(cur)
          : brushMode === 'clear'
            ? null
            : cur === brushMode
              ? null
              : brushMode;
      return {
        ...prev,
        [studentId]: {
          ...(prev[studentId] || {}),
          [day]: nextVal,
        },
      };
    });
    markDayDirty(day);
  };

  const handleMarkAllPresentForDay = (day: number) => {
    if (!canManage || day > daysInMonth) return;
    setHolidays((prev) => ({ ...prev, [day]: false }));
    setMarks((prev) => {
      const next = { ...prev };
      for (const s of students) {
        next[s.student_id] = { ...(next[s.student_id] || {}), [day]: 'H' };
      }
      return next;
    });
    markDayDirty(day);
  };

  const handleToggleHolidayForDay = (day: number) => {
    if (!canManage || day > daysInMonth) return;
    const nextHol = !holidays[day];
    setHolidays((prev) => ({ ...prev, [day]: nextHol }));
    if (nextHol) {
      setMarks((prev) => {
        const next = { ...prev };
        for (const s of students) {
          next[s.student_id] = { ...(next[s.student_id] || {}), [day]: null };
        }
        return next;
      });
    }
    markDayDirty(day);
  };

  const handleClearDay = (day: number) => {
    if (!canManage || day > daysInMonth) return;
    setHolidays((prev) => ({ ...prev, [day]: false }));
    setMarks((prev) => {
      const next = { ...prev };
      for (const s of students) {
        next[s.student_id] = { ...(next[s.student_id] || {}), [day]: null };
      }
      return next;
    });
    markDayDirty(day);
  };

  const handlePrefillWeekdaysPresent = () => {
    if (!canManage || students.length === 0) return;
    const touched: number[] = [];
    const next: Record<number, Record<number, CellMark>> = { ...marks };
    for (const s of students) {
      next[s.student_id] = { ...(next[s.student_id] || {}) };
    }
    for (let d = 1; d <= daysInMonth; d++) {
      if (holidays[d]) continue;
      const dow = new Date(year, month - 1, d).getDay(); // 0=Sun, 6=Sat
      if (dow === 0 || dow === 6) continue;
      let dayModified = false;
      for (const s of students) {
        if (!next[s.student_id]?.[d]) {
          next[s.student_id][d] = 'H';
          dayModified = true;
        }
      }
      if (dayModified) touched.push(d);
    }
    if (touched.length > 0) {
      setMarks(next);
      setDirtyDays((prev) => {
        const nextDirty = new Set(prev);
        touched.forEach((d) => nextDirty.add(d));
        return nextDirty;
      });
      notify('info', `Sel kosong pada ${touched.length} hari sekolah (Senin–Jumat) ditandai Hadir (H). Klik Simpan Daftar Hadir untuk menyimpan.`);
    } else {
      notify('info', 'Seluruh hari sekolah pada bulan ini sudah terisi.');
    }
  };

  const handleSaveMonthly = async () => {
    if (!classId || !ayId) return;
    const daysToSave = new Set<number>(dirtyDays);
    // Include any day that currently has marks or holiday if nothing specifically tracked yet
    if (daysToSave.size === 0 && metaDirty) {
      // Saving teacher name/NIP only
    }

    const dayPayloads = Array.from(daysToSave).map((d) => ({
      day: d,
      is_holiday: Boolean(holidays[d]),
      records: students.map((s) => ({
        student_id: s.student_id,
        status: marks[s.student_id]?.[d] ?? null,
      })),
    }));

    setSaving(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/attendance/monthly', {
        method: 'POST',
        body: JSON.stringify({
          class_id: Number(classId),
          academic_year_id: Number(ayId),
          semester,
          year,
          month,
          homeroom_teacher: homeroomTeacher.trim() || `Wali Kelas ${className}`,
          homeroom_nip: homeroomNip.trim() || null,
          days: dayPayloads,
        }),
      });
      notify('success', res.message);
      await loadMonthlySheet();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const rowTotals = useMemo(() => {
    const map: Record<number, { H: number; S: number; I: number; A: number }> = {};
    for (const s of students) {
      let H = 0, S = 0, I = 0, A = 0;
      const row = marks[s.student_id] || {};
      for (let d = 1; d <= daysInMonth; d++) {
        if (holidays[d]) continue;
        const v = row[d];
        if (v === 'H') H++;
        else if (v === 'S') S++;
        else if (v === 'I') I++;
        else if (v === 'A') A++;
      }
      map[s.student_id] = { H, S, I, A };
    }
    return map;
  }, [students, marks, holidays, daysInMonth]);

  const anyActivity = useMemo(() => {
    return Object.values(rowTotals).some((t) => t.H + t.S + t.I + t.A > 0);
  }, [rowTotals]);

  const filteredClasses = classes.filter((c) => !ayId || String(c.academic_year_id) === ayId);
  const hasUnsaved = dirtyDays.size > 0 || metaDirty;
  const monthNameUpper = MONTHS[month - 1]?.toUpperCase() || '';
  const romanClassLabel = toRomanClass(className);

  const exportPdf = () => {
    const qs = new URLSearchParams({
      class_id: classId,
      academic_year_id: ayId,
      semester,
      year: String(year),
      month: String(month),
    });
    downloadFileAuthenticated(
      `/api/attendance/export-pdf?${qs.toString()}`,
      `Daftar_Hadir_Kelas_${className}_${year}_${String(month).padStart(2, '0')}.pdf`,
    ).catch((e) => notify('error', (e as Error).message));
  };

  const openExportModal = () => {
    const selectedISO = `${year}-${String(month).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`;
    const firstISO = `${year}-${String(month).padStart(2, '0')}-01`;
    setExportDate(selectedISO);
    setExportStartDate(firstISO);
    setExportEndDate(selectedISO);
    setShowExportModal(true);
  };

  const handleExportExcel = () => {
    const qs = new URLSearchParams({
      mode: exportPeriod,
      class_id: classId,
      academic_year_id: ayId,
      semester,
      year: String(year),
      month: String(month),
    });
    if (exportPeriod === 'daily' || exportPeriod === 'weekly') {
      qs.set('date', exportDate);
    } else if (exportPeriod === 'custom_range') {
      qs.set('start_date', exportStartDate);
      qs.set('end_date', exportEndDate);
    }
    downloadFileAuthenticated(
      `/api/attendance/export-excel?${qs.toString()}`,
      `Daftar_Hadir_Kelas_${className}_${exportPeriod}_F4.xlsx`,
    )
      .then(() => {
        setShowExportModal(false);
        notify('success', 'Laporan Excel F4 Landscape berhasil diunduh.');
      })
      .catch((e) => notify('error', (e as Error).message));
  };

  const openResetModal = () => {
    const dayStr = String(selectedDay).padStart(2, '0');
    const monthStr = String(month).padStart(2, '0');
    setResetDate(`${year}-${monthStr}-${dayStr}`);
    setResetReason('');
    setShowResetModal(true);
  };

  const handleResetDaily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classId || !ayId || !resetDate) return;
    if (resetReason.trim().length < 3) {
      notify('error', 'Alasan reset minimal 3 karakter.');
      return;
    }
    setResetting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/attendance/daily/reset', {
        method: 'POST',
        body: JSON.stringify({
          class_id: Number(classId),
          academic_year_id: Number(ayId),
          semester,
          session_date: resetDate,
          reason: resetReason.trim(),
        }),
      });
      notify('success', res.message || 'Data absensi harian berhasil direset.');
      setShowResetModal(false);
      await loadMonthlySheet();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setResetting(false);
    }
  };

  const openRosterModal = async () => {
    setRosterAction('add_to_class');
    setRosterStudentId('');
    setRosterTargetClassId('');
    setRosterEffectiveDate(todayISO);
    setRosterReason('');
    setShowRosterModal(true);
    try {
      const res = await apiFetch<{ items: Array<{ id: number; nis: string; full_name: string; class_id: number | null; class_name: string | null }> }>(
        '/api/students?limit=400&status=Aktif',
      );
      setAllSchoolStudents(res.items || []);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleRosterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rosterStudentId) {
      notify('error', 'Pilih siswa terlebih dahulu.');
      return;
    }
    setSavingRoster(true);
    try {
      const payload = {
        action: rosterAction,
        student_id: Number(rosterStudentId),
        source_class_id: Number(classId),
        target_class_id:
          rosterAction === 'add_to_class'
            ? Number(classId)
            : rosterAction === 'transfer_class'
              ? Number(rosterTargetClassId)
              : undefined,
        effective_date: rosterEffectiveDate,
        reason: rosterReason.trim() || 'Penyesuaian anggota kelas',
      };
      const res = await apiFetch<{ message: string }>('/api/students/roster-action', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      notify('success', res.message || 'Anggota kelas berhasil diperbarui.');
      setShowRosterModal(false);
      await loadMonthlySheet();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSavingRoster(false);
    }
  };

  return (
    <div className="space-y-4 min-w-0">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-slate-900">
              {viewMode === 'homeroom'
                ? 'Absensi Wali Kelas (Daftar Hadir Bulanan)'
                : 'Absensi Harian Siswa (Daftar Hadir Bulanan)'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Daftar hadir otomatis per bulan sesuai format resmi sekolah · Total <code className="font-mono">H / S / I / A</code> dihitung otomatis.
            </p>
          </div>
          {className && (
            <div className="text-xs font-semibold text-[#0B4EA2] bg-sky-50 border border-sky-200 rounded-lg px-3 py-1.5 self-start whitespace-nowrap">
              Kelas {className} · {MONTHS[month - 1]} {year}
            </div>
          )}
        </div>

        <div className="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!classId || !ayId || students.length === 0}
              onClick={() => setShowPrintModal(true)}
              className="px-3 py-2 text-xs font-semibold border border-[#0B4EA2]/40 bg-sky-50 hover:bg-sky-100 text-[#0B4EA2] rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Pratinjau &amp; Cetak F4
            </button>
            <button
              type="button"
              disabled={!classId || !ayId}
              onClick={exportPdf}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5 text-red-700" />
              Unduh PDF
            </button>
            <button
              type="button"
              disabled={!classId || !ayId}
              onClick={openExportModal}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              Export Excel
            </button>
          </div>

          {canManage && students.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {(user.roleCode === 'admin' || user.permissions.includes('students.manage')) && (
                <button
                  type="button"
                  onClick={openRosterModal}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#0B4EA2]" />
                  Kelola Anggota Kelas
                </button>
              )}
              <button
                type="button"
                onClick={openResetModal}
                className="px-3 py-2 text-xs font-semibold border border-red-300 bg-white hover:bg-red-50 text-red-700 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Absensi
              </button>
              <button
                type="button"
                onClick={handlePrefillWeekdaysPresent}
                className="px-3 py-2 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Isi H Hari Sekolah
              </button>
              <button
                type="button"
                disabled={saving || !hasUnsaved}
                onClick={handleSaveMonthly}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  hasUnsaved
                    ? 'bg-[#0B4EA2] hover:bg-[#083D82] text-white'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : hasUnsaved ? 'Simpan Daftar Hadir' : 'Tersimpan'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Period & Class Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-2 min-w-0">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Tahun Ajaran</label>
          <select
            aria-label="Tahun Ajaran"
            value={ayId}
            onChange={(e) => setAyId(e.target.value)}
            className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {academicYears.map((ay) => (
              <option key={ay.id} value={ay.id}>
                {ay.name} {ay.is_active ? '(Aktif)' : ''}
              </option>
            ))}
          </select>
        </div>
        <div className="xl:col-span-2 min-w-0">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Semester</label>
          <select
            aria-label="Semester"
            value={semester}
            onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
            className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="Ganjil">Ganjil</option>
            <option value="Genap">Genap</option>
          </select>
        </div>
        <div className="xl:col-span-2 min-w-0">
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Kelas {isGuru ? '(Otomatis Wali Kelas)' : ''}
          </label>
          {isGuru && filteredClasses.length === 1 ? (
            <div className="w-full px-3 py-2 text-sm border border-sky-200 bg-sky-50 text-[#0B4EA2] font-semibold rounded-lg truncate">
              Kelas {filteredClasses[0].name} ({toRomanClass(filteredClasses[0].name)})
            </div>
          ) : (
            <select
              aria-label="Kelas"
              value={classId}
              disabled={isGuru && filteredClasses.length === 0}
              onChange={(e) => setClassId(e.target.value)}
              className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
            >
              {filteredClasses.length === 0 ? (
                <option value="">Tidak ada kelas ditugaskan</option>
              ) : (
                filteredClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kelas {c.name} ({toRomanClass(c.name)})
                  </option>
                ))
              )}
            </select>
          )}
        </div>
        <div className="xl:col-span-2 min-w-0">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Bulan</label>
          <select
            aria-label="Bulan"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx + 1}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="xl:col-span-1 min-w-0">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Tahun</label>
          <input
            type="number"
            aria-label="Tahun"
            min={2020}
            max={2040}
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
          />
        </div>
        <div className="xl:col-span-3 min-w-0">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Wali Kelas</label>
          <input
            type="text"
            disabled={!canManage}
            value={homeroomTeacher}
            onChange={(e) => {
              setHomeroomTeacher(e.target.value);
              setMetaDirty(true);
            }}
            placeholder="Nama Wali Kelas..."
            className="w-full min-w-0 px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {isGuru && !loading && classes.length === 0 && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 font-medium"
        >
          Akun Guru Anda belum terhubung dengan kelas mana pun. Silakan hubungi Administrator sekolah untuk menetapkan kelas tanggung jawab Anda.
        </div>
      )}

      {/* Interactive Quick Tools */}
      {canManage && students.length > 0 && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700 mr-1">Aksi Cepat Tanggal:</span>
            <select
              aria-label="Pilih tanggal aksi cepat"
              value={selectedDay}
              onChange={(e) => setSelectedDay(Number(e.target.value))}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-mono font-semibold"
            >
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>
                  Tgl {d} {holidays[d] ? '(Libur)' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleMarkAllPresentForDay(selectedDay)}
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Semua Hadir Tgl {selectedDay}
            </button>
            <button
              type="button"
              onClick={() => handleToggleHolidayForDay(selectedDay)}
              className={`px-2.5 py-1.5 font-semibold rounded-lg border flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                holidays[selectedDay]
                  ? 'bg-slate-700 text-white border-slate-700'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              <CalendarOff className="w-3.5 h-3.5" />
              {holidays[selectedDay] ? `Batal Libur Tgl ${selectedDay}` : `Libur (L) Tgl ${selectedDay}`}
            </button>
            <button
              type="button"
              onClick={() => handleClearDay(selectedDay)}
              className="px-2.5 py-1.5 bg-white hover:bg-red-50 text-slate-700 hover:text-red-700 font-semibold rounded-lg border border-slate-300 flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              Kosongkan
            </button>
          </div>

          <div className="pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-700 mr-1">Mode Klik Sel:</span>
            {(
              [
                { id: 'cycle', label: 'Putar (H/S/I/A)' },
                { id: 'H', label: 'Hadir (H)' },
                { id: 'S', label: 'Sakit (S)' },
                { id: 'I', label: 'Izin (I)' },
                { id: 'A', label: 'Alpha (A)' },
                { id: 'clear', label: 'Hapus' },
              ] as Array<{ id: BrushMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setBrushMode(m.id)}
                className={`px-2.5 py-1 rounded-md font-semibold border whitespace-nowrap cursor-pointer ${
                  brushMode === m.id
                    ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {holidays[selectedDay] && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
          <CalendarOff className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Tanggal {selectedDay} {MONTHS[month - 1]} {year} berstatus <strong>Hari Libur (L)</strong>
            {holidayNotes[selectedDay] ? ` — ${holidayNotes[selectedDay]}` : ''}. Hari libur tidak dihitung sebagai ketidakhadiran/Alpha.
          </span>
        </div>
      )}

      {/* Official Daftar Hadir Sheet Container */}
      <div className="bg-white border border-slate-300 rounded-xl p-4 sm:p-6 space-y-4 min-w-0">
        {/* Official Title Block matching PDF Reference */}
        <div className="text-center space-y-0.5">
          <h2 className="text-base sm:text-lg font-bold tracking-wide text-slate-900">
            DAFTAR HADIR SISWA
          </h2>
          <p className="text-sm sm:text-base font-semibold text-slate-800">
            TAHUN PELAJARAN {academicYearName.replace('/', '/ ')}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500">
            Klik angka tanggal di kepala tabel untuk memilih tanggal, lalu klik sel siswa untuk mengisi{' '}
            <strong className="text-slate-700">H / S / I / A</strong>.
          </span>
          <div className="font-bold text-sm sm:text-base text-slate-900 font-serif">
            KELAS : {romanClassLabel || '-'}
          </div>
        </div>

        {/* Monthly 31-Day Table */}
        <div className="overflow-x-auto max-w-full border border-slate-800 rounded-sm">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">Memuat daftar hadir siswa...</div>
          ) : students.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Belum ada siswa aktif terdaftar di kelas ini.
            </div>
          ) : (
            <table className="w-full border-collapse text-[11px] select-none">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-bold">
                  <th
                    rowSpan={2}
                    className="border border-slate-700 px-0.5 py-1 text-center w-[34px] min-w-[34px] max-w-[34px] sm:sticky sm:left-0 z-20 bg-slate-100 text-[10px] leading-tight"
                  >
                    NO
                    <br />
                    ABS
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-700 px-1 py-1 text-center w-[66px] min-w-[66px] max-w-[66px] sm:sticky sm:left-[34px] z-20 bg-slate-100 text-[10px] leading-tight"
                  >
                    NO
                    <br />
                    INDUK
                  </th>
                  <th
                    rowSpan={2}
                    className="border border-slate-700 px-2 py-1 text-center w-[180px] min-w-[180px] max-w-[180px] sm:sticky sm:left-[100px] z-20 bg-slate-100"
                  >
                    NAMA
                  </th>
                  <th
                    colSpan={31}
                    className="border border-slate-700 px-2 py-1 text-left uppercase tracking-wide"
                  >
                    BULAN : {monthNameUpper} {year}
                  </th>
                  <th colSpan={3} className="border border-slate-700 px-1 py-1 text-center">
                    JUMLAH
                  </th>
                </tr>
                <tr className="bg-slate-50 text-slate-800 font-semibold">
                  {Array.from({ length: 31 }, (_, idx) => {
                    const d = idx + 1;
                    const disabledDay = d > daysInMonth;
                    const isHol = Boolean(holidays[d]);
                    const dow = !disabledDay ? new Date(year, month - 1, d).getDay() : -1;
                    const isWeekend = dow === 0 || dow === 6;
                    const isSelected = d === selectedDay;
                    return (
                      <th
                        key={d}
                        onClick={() => !disabledDay && setSelectedDay(d)}
                        title={
                          disabledDay
                            ? 'Tanggal tidak berlaku di bulan ini'
                            : isHol
                              ? `Tgl ${d} (Hari Libur)`
                              : `Klik untuk pilih Tanggal ${d}`
                        }
                        className={`border border-slate-700 p-0 text-center w-[21px] min-w-[21px] font-mono text-[10px] ${
                          disabledDay
                            ? 'bg-slate-200 text-slate-400'
                            : isSelected
                              ? 'bg-[#0B4EA2] text-white cursor-pointer'
                              : isHol
                                ? 'bg-slate-300 text-slate-700 cursor-pointer'
                                : isWeekend
                                  ? 'bg-rose-50 text-rose-700 cursor-pointer hover:bg-rose-100'
                                  : 'cursor-pointer hover:bg-sky-100'
                        }`}
                      >
                        <div className="py-1">{d}</div>
                      </th>
                    );
                  })}
                  <th className="border border-slate-700 px-1 py-1 text-center w-[22px] min-w-[22px] bg-amber-50 text-amber-900">
                    S
                  </th>
                  <th className="border border-slate-700 px-1 py-1 text-center w-[22px] min-w-[22px] bg-sky-50 text-sky-900">
                    I
                  </th>
                  <th className="border border-slate-700 px-1 py-1 text-center w-[22px] min-w-[22px] bg-red-50 text-red-900">
                    A
                  </th>
                </tr>
              </thead>
              <tbody>
                {students.map((s, idx) => {
                  const tot = rowTotals[s.student_id] || { H: 0, S: 0, I: 0, A: 0 };
                  return (
                    <tr key={s.student_id} className="hover:bg-sky-50/40">
                      <td className="border border-slate-600 px-0.5 py-1 text-center font-mono text-slate-700 w-[34px] min-w-[34px] max-w-[34px] sm:sticky sm:left-0 z-10 bg-white">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-600 px-1 py-1 text-center font-mono text-[10px] text-slate-800 w-[66px] min-w-[66px] max-w-[66px] sm:sticky sm:left-[34px] z-10 bg-white">
                        {s.nis}
                      </td>
                      <td
                        title={s.full_name}
                        className="border border-slate-600 px-2 py-1 font-medium text-slate-900 whitespace-nowrap w-[180px] min-w-[180px] max-w-[180px] truncate sm:sticky sm:left-[100px] z-10 bg-white"
                      >
                        {s.full_name}
                      </td>
                      {Array.from({ length: 31 }, (_, dIdx) => {
                        const d = dIdx + 1;
                        const disabledDay = d > daysInMonth;
                        const isHol = Boolean(holidays[d]);
                        const val = marks[s.student_id]?.[d] ?? null;
                        const isSelectedCol = d === selectedDay && !disabledDay;

                        if (disabledDay) {
                          return (
                            <td key={d} className="border border-slate-500 bg-slate-200 p-0 text-center" />
                          );
                        }
                        if (isHol) {
                          return (
                            <td
                              key={d}
                              title="Hari Libur"
                              className="border border-slate-500 bg-slate-200 text-slate-600 font-mono text-[10px] text-center p-0"
                            >
                              L
                            </td>
                          );
                        }

                        const colorClass =
                          val === 'H'
                            ? 'text-emerald-700 font-bold bg-emerald-50/50'
                            : val === 'S'
                              ? 'text-amber-800 font-bold bg-amber-100/70'
                              : val === 'I'
                                ? 'text-sky-800 font-bold bg-sky-100/70'
                                : val === 'A'
                                  ? 'text-red-700 font-bold bg-red-100/80'
                                  : isSelectedCol
                                    ? 'bg-sky-50/40'
                                    : '';

                        return (
                          <td
                            key={d}
                            className={`border border-slate-500 p-0 text-center ${colorClass}`}
                          >
                            <button
                              type="button"
                              disabled={!canManage}
                              onClick={() => handleCellClick(s.student_id, d)}
                              aria-label={`${s.full_name} tanggal ${d}`}
                              className="w-full h-6 flex items-center justify-center font-mono text-[10px] hover:bg-sky-100/60 cursor-pointer disabled:cursor-default"
                            >
                              {val || ''}
                            </button>
                          </td>
                        );
                      })}
                      <td className="border border-slate-600 px-0.5 py-1 text-center font-mono font-bold text-amber-800 bg-amber-50/40">
                        {anyActivity || tot.S > 0 ? tot.S : ''}
                      </td>
                      <td className="border border-slate-600 px-0.5 py-1 text-center font-mono font-bold text-sky-800 bg-sky-50/40">
                        {anyActivity || tot.I > 0 ? tot.I : ''}
                      </td>
                      <td className="border border-slate-600 px-0.5 py-1 text-center font-mono font-bold text-red-700 bg-red-50/40">
                        {anyActivity || tot.A > 0 ? tot.A : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Official Signature Footer Preview matching PDF Reference */}
        {students.length > 0 && (
          <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs text-slate-800 px-2 sm:px-8">
            <div>
              <div>Mengetahui,</div>
              <div>Kepala Sekolah</div>
              <div className="h-10" />
              <div className="font-bold underline">
                {(() => {
                  const raw = (settings.signer_name || 'Sukaesih, S.Pd').trim();
                  const comma = raw.indexOf(',');
                  return comma >= 0
                    ? `${raw.slice(0, comma).toUpperCase()}, ${raw.slice(comma + 1).trim()}`
                    : raw.toUpperCase();
                })()}
              </div>
              <div className="font-mono">NIP. {settings.signer_nip || '197504081998032003'}</div>
            </div>
            <div className="sm:justify-self-end sm:min-w-[260px]">
              <div>
                {settings.city_name || 'Jakarta'},{' '}
                {anyActivity ? `${daysInMonth} ${MONTHS[month - 1]} ${year}` : '.............................'}
              </div>
              <div>Wali Kelas</div>
              <div className="h-10" />
              <div className={homeroomTeacher ? 'font-bold' : 'text-slate-400'}>
                {homeroomTeacher || '..................................................'}
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <span className="font-mono">NIP.</span>
                {canManage ? (
                  <input
                    type="text"
                    value={homeroomNip}
                    onChange={(e) => {
                      setHomeroomNip(e.target.value);
                      setMetaDirty(true);
                    }}
                    placeholder="Isi NIP Wali Kelas (opsional)"
                    className="px-2 py-0.5 text-xs border border-slate-200 rounded font-mono w-full max-w-[224px]"
                  />
                ) : (
                  <span className="font-mono">{homeroomNip || '........................................'}</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Export Excel F4 Landscape Period Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Export Absensi ke Excel (.xlsx)</h3>
              <button type="button" onClick={() => setShowExportModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Pilih Periode Laporan</label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'monthly', label: 'Bulanan (1–31)' },
                      { id: 'daily', label: 'Harian' },
                      { id: 'weekly', label: 'Mingguan (Sen–Min)' },
                      { id: 'custom_range', label: 'Rentang Tanggal' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setExportPeriod(p.id)}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border text-left cursor-pointer ${
                        exportPeriod === p.id
                          ? 'bg-sky-50 border-[#0B4EA2] text-[#0B4EA2]'
                          : 'bg-white border-slate-300 text-slate-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {(exportPeriod === 'daily' || exportPeriod === 'weekly') && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {exportPeriod === 'daily' ? 'Tanggal Absensi' : 'Pilih Tanggal dalam Minggu'}
                  </label>
                  <input
                    type="date"
                    value={exportDate}
                    onChange={(e) => setExportDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              {exportPeriod === 'custom_range' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Mulai</label>
                    <input
                      type="date"
                      value={exportStartDate}
                      onChange={(e) => setExportStartDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Akhir</label>
                    <input
                      type="date"
                      value={exportEndDate}
                      onChange={(e) => setExportEndDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              )}

              {exportPeriod === 'monthly' && (
                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  Mengekspor Daftar Hadir Kelas <strong>{className}</strong> bulan <strong>{MONTHS[month - 1]} {year}</strong> lengkap dengan rekap Hadir, Sakit, Izin, dan Alpha.
                </div>
              )}

              <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                Pengaturan cetak otomatis: <strong>Kertas F4/Folio (21,5 × 33 cm) Landscape</strong>, <em>Fit 1 Page Wide</em>, <em>Print Titles</em> berulang di tiap halaman, dan nomor halaman siap cetak.
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-4 py-2 text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Unduh Excel (.xlsx)
              </button>
            </div>
          </div>
        </div>
      )}

      <AttendancePrintPreviewModal
        open={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        classId={classId}
        className={className}
        academicYearId={ayId}
        academicYearName={academicYearName}
        semester={semester}
        year={year}
        month={month}
        monthName={MONTHS[month - 1] || ''}
        daysInMonth={daysInMonth}
        homeroomTeacher={homeroomTeacher}
        homeroomNip={homeroomNip}
        students={students.map((s) => {
          const tot = rowTotals[s.student_id] || { H: 0, S: 0, I: 0, A: 0 };
          const dayMap: Record<number, 'H' | 'S' | 'I' | 'A' | 'LIBUR' | null> = {};
          for (let d = 1; d <= daysInMonth; d++) {
            dayMap[d] = holidays[d] ? 'LIBUR' : (marks[s.student_id]?.[d] ?? null);
          }
          return {
            student_id: s.student_id,
            nis: s.nis,
            full_name: s.full_name,
            S: tot.S,
            I: tot.I,
            A: tot.A,
            dayMap,
          };
        })}
        holidays={holidays}
        settings={settings}
        notify={notify}
      />

      {/* Reset Daily Attendance Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Reset Absensi Harian Kelas {className}</h3>
              <button type="button" onClick={() => setShowResetModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Menghapus catatan kehadiran harian pada tanggal yang dipilih agar dapat diinput ulang. Setiap reset tercatat di riwayat audit.
            </p>
            <form onSubmit={handleResetDaily} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Absensi *</label>
                <input
                  type="date"
                  required
                  value={resetDate}
                  onChange={(e) => setResetDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alasan Reset *</label>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  value={resetReason}
                  onChange={(e) => setResetReason(e.target.value)}
                  placeholder="Contoh: Salah input status satu kelas"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowResetModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">Batal</button>
                <button type="submit" disabled={resetting} className="px-4 py-2 text-sm font-semibold bg-red-600 text-white rounded-lg cursor-pointer">
                  {resetting ? 'Mereset...' : 'Ya, Reset Tanggal Ini'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Kelola Anggota Kelas Modal */}
      {showRosterModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Kelola Anggota Kelas {className}</h3>
              <button type="button" onClick={() => setShowRosterModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setRosterAction('add_to_class');
                  setRosterStudentId('');
                }}
                className={`py-1.5 rounded-md cursor-pointer ${rosterAction === 'add_to_class' ? 'bg-white text-[#0B4EA2] shadow-sm' : 'text-slate-600'}`}
              >
                Tambah Siswa
              </button>
              <button
                type="button"
                onClick={() => {
                  setRosterAction('transfer_class');
                  setRosterStudentId('');
                }}
                className={`py-1.5 rounded-md cursor-pointer ${rosterAction === 'transfer_class' ? 'bg-white text-[#0B4EA2] shadow-sm' : 'text-slate-600'}`}
              >
                Pindah Kelas
              </button>
              <button
                type="button"
                onClick={() => {
                  setRosterAction('remove_from_class');
                  setRosterStudentId('');
                }}
                className={`py-1.5 rounded-md cursor-pointer ${rosterAction === 'remove_from_class' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'}`}
              >
                Keluarkan
              </button>
            </div>
            <form onSubmit={handleRosterSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Siswa *</label>
                <select
                  required
                  value={rosterStudentId}
                  onChange={(e) => setRosterStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Pilih Siswa --</option>
                  {rosterAction === 'add_to_class'
                    ? allSchoolStudents
                        .filter((s) => String(s.class_id || '') !== classId)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.full_name} (NIS: {s.nis} · {s.class_name ? `Kelas ${s.class_name}` : 'Tanpa Kelas'})
                          </option>
                        ))
                    : students.map((s) => (
                        <option key={s.student_id} value={s.student_id}>
                          {s.full_name} (NIS: {s.nis})
                        </option>
                      ))}
                </select>
              </div>
              {rosterAction === 'transfer_class' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas Tujuan *</label>
                  <select
                    required
                    value={rosterTargetClassId}
                    onChange={(e) => setRosterTargetClassId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Pilih Kelas Tujuan --</option>
                    {classes
                      .filter((c) => String(c.id) !== classId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          Kelas {c.name} ({c.academic_year_name})
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Efektif</label>
                  <input
                    type="date"
                    value={rosterEffectiveDate}
                    onChange={(e) => setRosterEffectiveDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Alasan / Keterangan *</label>
                  <input
                    type="text"
                    required
                    value={rosterReason}
                    onChange={(e) => setRosterReason(e.target.value)}
                    placeholder="mis. Mutasi rombel / siswa baru"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowRosterModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">Batal</button>
                <button type="submit" disabled={savingRoster} className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">
                  {savingRoster ? 'Memproses...' : 'Simpan Perubahan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
