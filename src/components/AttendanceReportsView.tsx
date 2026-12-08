import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Download, Printer, SlidersHorizontal } from 'lucide-react';
import { apiFetch, downloadFileAuthenticated, formatDateId } from '../api/client';
import type { AcademicYear, AuthUser, SchoolClass, SchoolSettings } from '../types';
import { AttendancePrintPreviewModal } from './AttendancePrintPreviewModal';

interface MonthlyRow {
  student_id: number;
  nis: string;
  full_name: string;
  dayMap: Record<number, 'H' | 'S' | 'I' | 'A' | 'LIBUR' | null>;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  totalRecorded: number;
  attendanceRate: number;
}

interface ClassSummary {
  class_id: number;
  class_name: string;
  student_count: number;
  hadir: number;
  sakit: number;
  izin: number;
  alpha: number;
  totalRecorded: number;
  attendanceRate: number;
}

interface StudentOption {
  id: number;
  nis: string;
  full_name: string;
  class_id: number | null;
  class_name: string | null;
}

interface IndividualRecapData {
  student: {
    id: number;
    nis: string;
    nisn: string | null;
    full_name: string;
    gender: string;
    class_id: number | null;
    class_name: string | null;
  };
  academicYearName: string;
  semester: string;
  summary: {
    effectiveRecordedDays: number;
    holidayDays: number;
    unfilledDays: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    attendanceRate: number;
    monthlyBreakdown: Array<{
      ym: string;
      hadir: number;
      sakit: number;
      izin: number;
      alpha: number;
      effectiveDays: number;
      attendanceRate: number;
    }>;
  };
  entries: Array<{
    dateISO: string;
    semester: string;
    status: 'H' | 'S' | 'I' | 'A' | 'LIBUR' | null;
    note: string;
  }>;
}

interface SemesterSummaryData {
  academicYearName: string;
  semester: string;
  classRows: Array<{
    class_id: number;
    class_name: string;
    homeroom_teacher: string | null;
    student_count: number;
    active_days: number;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    totalRecorded: number;
    attendanceRate: number;
  }>;
  studentRows: Array<{
    student_id: number;
    nis: string;
    full_name: string;
    hadir: number;
    sakit: number;
    izin: number;
    alpha: number;
    totalRecorded: number;
    attendanceRate: number;
  }>;
}

interface AttendanceReportsViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  onOpenLeger?: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const AttendanceReportsView: React.FC<AttendanceReportsViewProps> = ({ user, settings, onOpenLeger, notify }) => {
  const isGuru = user.roleCode === 'guru';
  const [tab, setTab] = useState<'monthly' | 'per_class' | 'individual' | 'semester'>('monthly');
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [ayId, setAyId] = useState('');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [classId, setClassId] = useState('');
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(12);

  const [daysInMonth, setDaysInMonth] = useState(31);
  const [rows, setRows] = useState<MonthlyRow[]>([]);
  const [monthlyMeta, setMonthlyMeta] = useState<{
    academicYearName: string;
    className: string;
    homeroomTeacher: string;
    homeroomNip: string;
    holidays: Record<number, boolean>;
  }>({
    academicYearName: '2026/2027',
    className: '',
    homeroomTeacher: '',
    homeroomNip: '',
    holidays: {},
  });
  const [classSummaries, setClassSummaries] = useState<ClassSummary[]>([]);

  // Individual Student Recap
  const [studentOptions, setStudentOptions] = useState<StudentOption[]>([]);
  const [indStudentId, setIndStudentId] = useState('');
  const [indSemesterFilter, setIndSemesterFilter] = useState<'Ganjil' | 'Genap' | ''>('Ganjil');
  const [individualData, setIndividualData] = useState<IndividualRecapData | null>(null);

  // Semester Summary
  const [semesterClassId, setSemesterClassId] = useState('');
  const [semesterData, setSemesterData] = useState<SemesterSummaryData | null>(null);

  const [loading, setLoading] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const todayISO = new Date().toISOString().slice(0, 10);
  const [excelPeriod, setExcelPeriod] = useState<'monthly' | 'daily' | 'weekly' | 'custom_range'>('monthly');
  const [excelDate, setExcelDate] = useState(todayISO);
  const [excelStartDate, setExcelStartDate] = useState(`${todayISO.slice(0, 8)}01`);
  const [excelEndDate, setExcelEndDate] = useState(todayISO);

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
          setIndSemesterFilter(activeAy.active_semester);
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

  useEffect(() => {
    if (tab !== 'individual') return;
    const qs = new URLSearchParams({ limit: '100', status: 'Aktif' });
    if (classId) qs.set('class_id', classId);
    if (ayId) qs.set('academic_year_id', ayId);
    apiFetch<{ items: StudentOption[] }>(`/api/students?${qs.toString()}`)
      .then((res) => {
        setStudentOptions(res.items);
        if (res.items.length > 0 && !res.items.some((s) => String(s.id) === indStudentId)) {
          setIndStudentId(String(res.items[0].id));
        } else if (res.items.length === 0) {
          setIndStudentId('');
          setIndividualData(null);
        }
      })
      .catch(() => {});
  }, [tab, classId, ayId, indStudentId]);

  const loadReports = useCallback(async () => {
    if (!ayId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        academic_year_id: ayId,
        semester,
        year: String(year),
        month: String(month),
      });
      if (tab === 'monthly' && classId) {
        qs.set('class_id', classId);
        const res = await apiFetch<{
          daysInMonth: number;
          academicYearName: string;
          classInfo: { name: string; homeroom_teacher: string | null; homeroom_nip: string | null } | null;
          holidays: Record<number, { is_holiday: boolean }>;
          rows: MonthlyRow[];
        }>(`/api/attendance/monthly?${qs.toString()}`);
        setDaysInMonth(res.daysInMonth);
        setRows(res.rows);
        const holMap: Record<number, boolean> = {};
        for (let d = 1; d <= res.daysInMonth; d++) {
          if (res.holidays?.[d]?.is_holiday) holMap[d] = true;
        }
        setMonthlyMeta({
          academicYearName: res.academicYearName || '2026/2027',
          className: res.classInfo?.name || '',
          homeroomTeacher: res.classInfo?.homeroom_teacher || '',
          homeroomNip: res.classInfo?.homeroom_nip || '',
          holidays: holMap,
        });
      } else if (tab === 'per_class') {
        const res = await apiFetch<{ summaries: ClassSummary[] }>(
          `/api/attendance/summary-classes?${qs.toString()}`,
        );
        setClassSummaries(res.summaries);
      } else if (tab === 'individual') {
        if (!indStudentId) {
          setIndividualData(null);
          return;
        }
        const iqs = new URLSearchParams({
          student_id: indStudentId,
          academic_year_id: ayId,
        });
        if (indSemesterFilter) iqs.set('semester', indSemesterFilter);
        const res = await apiFetch<IndividualRecapData>(`/api/attendance/individual?${iqs.toString()}`);
        setIndividualData(res);
      } else if (tab === 'semester') {
        const sqs = new URLSearchParams({
          academic_year_id: ayId,
          semester,
        });
        if (semesterClassId) sqs.set('class_id', semesterClassId);
        const res = await apiFetch<SemesterSummaryData>(`/api/attendance/semester-summary?${sqs.toString()}`);
        setSemesterData(res);
      }
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [ayId, classId, semester, year, month, tab, indStudentId, indSemesterFilter, semesterClassId, notify]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportExcel = (
    mode: 'daily' | 'weekly' | 'monthly' | 'custom_range' | 'per_student' | 'per_class' | 'all_classes',
  ) => {
    const qs = new URLSearchParams({
      mode,
      class_id: classId,
      academic_year_id: ayId,
      semester,
      year: String(year),
      month: String(month),
    });
    if (mode === 'daily' || mode === 'weekly') {
      qs.set('date', excelDate);
    } else if (mode === 'custom_range') {
      qs.set('start_date', excelStartDate);
      qs.set('end_date', excelEndDate);
    }
    downloadFileAuthenticated(
      `/api/attendance/export-excel?${qs.toString()}`,
      `laporan_absensi_${mode}_${year}_${month}_F4.xlsx`,
    )
      .then(() => notify('success', 'Laporan Excel F4 Landscape berhasil diunduh.'))
      .catch((e) => notify('error', (e as Error).message));
  };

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
      `Daftar_Hadir_${year}_${String(month).padStart(2, '0')}.pdf`,
    ).catch((e) => notify('error', (e as Error).message));
  };

  const exportIndividual = (format: 'pdf' | 'excel') => {
    if (!indStudentId || !ayId) return;
    const iqs = new URLSearchParams({
      student_id: indStudentId,
      academic_year_id: ayId,
      format,
    });
    if (indSemesterFilter) iqs.set('semester', indSemesterFilter);
    downloadFileAuthenticated(
      `/api/attendance/individual?${iqs.toString()}`,
      `rekap_individu_${individualData?.student.nis || indStudentId}.${format === 'pdf' ? 'pdf' : 'xlsx'}`,
    )
      .then(() => notify('success', `Rekap individual (${format.toUpperCase()}) berhasil diunduh.`))
      .catch((e) => notify('error', (e as Error).message));
  };

  const exportSemester = (format: 'pdf' | 'excel') => {
    if (!ayId) return;
    const sqs = new URLSearchParams({
      academic_year_id: ayId,
      semester,
      format,
    });
    if (semesterClassId) sqs.set('class_id', semesterClassId);
    downloadFileAuthenticated(
      `/api/attendance/semester-summary?${sqs.toString()}`,
      `rekap_semester_${semester}.${format === 'pdf' ? 'pdf' : 'xlsx'}`,
    )
      .then(() => notify('success', `Rekapitulasi semester (${format.toUpperCase()}) berhasil diunduh.`))
      .catch((e) => notify('error', (e as Error).message));
  };

  const filteredClasses = classes.filter((c) => !ayId || String(c.academic_year_id) === ayId);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Laporan &amp; Rekapitulasi Absensi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {settings.school_name} · NPSN {settings.npsn} · Daftar Hadir bulanan resmi (F4 Landscape), rekap individual siswa, dan rekapitulasi semester.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenLeger && (
            <button
              type="button"
              onClick={onOpenLeger}
              className="px-3 py-2 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Buka Leger Nilai Rapor
            </button>
          )}
          {tab === 'monthly' && (
            <button
              type="button"
              disabled={!classId || !ayId || rows.length === 0}
              onClick={() => setShowPrintModal(true)}
              className="px-3 py-2 text-xs font-semibold border border-[#0B4EA2]/40 bg-sky-50 hover:bg-sky-100 text-[#0B4EA2] rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Pratinjau &amp; Cetak F4
            </button>
          )}
          <button
            type="button"
            disabled={!classId || !ayId}
            onClick={exportPdf}
            className="px-3 py-2 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            PDF Daftar Hadir
          </button>
          <button
            type="button"
            onClick={() => exportExcel('monthly')}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Excel Bulanan
          </button>
          <button
            type="button"
            onClick={() => exportExcel('per_student')}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Rekap Per Siswa
          </button>
          <button
            type="button"
            onClick={() => exportExcel('per_class')}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Rekap Per Kelas
          </button>
          {!isGuru && (
            <button
              type="button"
              onClick={() => exportExcel('all_classes')}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Seluruh Kelas
            </button>
          )}
        </div>
      </div>

      {/* Mode Tabs + Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setTab('monthly')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'monthly' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Matriks Bulanan
          </button>
          <button
            type="button"
            onClick={() => setTab('per_class')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'per_class' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {isGuru ? 'Rekap Kelas Saya' : 'Rekap Seluruh Kelas'}
          </button>
          <button
            type="button"
            onClick={() => setTab('individual')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'individual' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Rekap Individual Siswa
          </button>
          <button
            type="button"
            onClick={() => setTab('semester')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              tab === 'semester' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Rekapitulasi Semester
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select value={ayId} onChange={(e) => setAyId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
            {academicYears.map((ay) => (
              <option key={ay.id} value={ay.id}>TA {ay.name}</option>
            ))}
          </select>

          {tab === 'individual' ? (
            <select
              value={indSemesterFilter}
              onChange={(e) => setIndSemesterFilter(e.target.value as 'Ganjil' | 'Genap' | '')}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
              <option value="">Semua Semester (1 Tahun)</option>
            </select>
          ) : (
            <select value={semester} onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
              <option value="Ganjil">Semester Ganjil</option>
              <option value="Genap">Semester Genap</option>
            </select>
          )}

          {(tab === 'monthly' || tab === 'individual') && (
            isGuru && filteredClasses.length === 1 ? (
              <div className="px-3 py-2 text-sm border border-sky-200 bg-sky-50 text-[#0B4EA2] font-semibold rounded-lg truncate">
                Kelas {filteredClasses[0].name} (Otomatis)
              </div>
            ) : (
              <select
                value={classId}
                disabled={isGuru && filteredClasses.length === 0}
                onChange={(e) => setClassId(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
              >
                {filteredClasses.length === 0 ? (
                  <option value="">Belum ada kelas ditugaskan</option>
                ) : (
                  filteredClasses.map((c) => (
                    <option key={c.id} value={c.id}>Kelas {c.name}</option>
                  ))
                )}
              </select>
            )
          )}

          {tab === 'individual' && (
            <select
              value={indStudentId}
              onChange={(e) => setIndStudentId(e.target.value)}
              className="lg:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              {studentOptions.length === 0 ? (
                <option value="">-- Tidak ada siswa di kelas ini --</option>
              ) : (
                studentOptions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} (NIS {s.nis})
                  </option>
                ))
              )}
            </select>
          )}

          {tab === 'semester' && (
            <select
              value={semesterClassId}
              onChange={(e) => setSemesterClassId(e.target.value)}
              className="lg:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Semua Kelas</option>
              {filteredClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name} (Detail Per Siswa)
                </option>
              ))}
            </select>
          )}

          {(tab === 'monthly' || tab === 'per_class') && (
            <>
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx + 1}>{m}</option>
                ))}
              </select>
              <input
                type="number"
                min={2020}
                max={2040}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </>
          )}
        </div>

        {/* Context Export Bar */}
        {tab === 'individual' && (
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-600">
              Cetak atau unduh ringkasan kehadiran tahunan/semester untuk satu siswa terpilih.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!indStudentId}
                onClick={() => exportIndividual('pdf')}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                PDF Rekap Individu (F4)
              </button>
              <button
                type="button"
                disabled={!indStudentId}
                onClick={() => exportIndividual('excel')}
                className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Excel Rekap Individu
              </button>
            </div>
          </div>
        )}

        {tab === 'semester' && (
          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-600">
              Ekspor rekapitulasi semester seluruh kelas atau rincian per siswa untuk kelas yang dipilih.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!ayId}
                onClick={() => exportSemester('pdf')}
                className="px-3 py-1.5 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-3.5 h-3.5" />
                PDF Rekap Semester (F4)
              </button>
              <button
                type="button"
                disabled={!ayId}
                onClick={() => exportSemester('excel')}
                className="px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                Excel Rekap Semester
              </button>
            </div>
          </div>
        )}

        {(tab === 'monthly' || tab === 'per_class') && (
          <div className="pt-3 border-t border-slate-200 flex flex-col lg:flex-row lg:items-end gap-3 justify-between">
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Periode Export Excel (F4 Landscape)
                </label>
                <select
                  aria-label="Periode Export Excel"
                  value={excelPeriod}
                  onChange={(e) => setExcelPeriod(e.target.value as 'monthly' | 'daily' | 'weekly' | 'custom_range')}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg bg-white"
                >
                  <option value="monthly">Bulanan (1–31 + Rekap H/S/I/A)</option>
                  <option value="daily">Harian (1 Tanggal)</option>
                  <option value="weekly">Mingguan (Senin–Minggu)</option>
                  <option value="custom_range">Rentang Tanggal Tertentu</option>
                </select>
              </div>

              {(excelPeriod === 'daily' || excelPeriod === 'weekly') && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    {excelPeriod === 'daily' ? 'Tanggal' : 'Tanggal Acuan Minggu'}
                  </label>
                  <input
                    type="date"
                    value={excelDate}
                    onChange={(e) => setExcelDate(e.target.value)}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              {excelPeriod === 'custom_range' && (
                <>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Dari Tanggal</label>
                    <input
                      type="date"
                      value={excelStartDate}
                      onChange={(e) => setExcelStartDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Sampai Tanggal</label>
                    <input
                      type="date"
                      value={excelEndDate}
                      onChange={(e) => setExcelEndDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={!classId || !ayId}
              onClick={() => exportExcel(excelPeriod)}
              className="px-3.5 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel ({excelPeriod === 'daily' ? 'Harian' : excelPeriod === 'weekly' ? 'Mingguan' : excelPeriod === 'custom_range' ? 'Rentang Tanggal' : 'Bulanan'} · F4)
            </button>
          </div>
        )}
      </div>

      {isGuru && !loading && classes.length === 0 && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 font-medium"
        >
          Akun Guru Anda belum terhubung dengan kelas mana pun. Silakan hubungi Administrator sekolah untuk menetapkan kelas tanggung jawab Anda.
        </div>
      )}

      {/* Calculation Rules Info */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Aturan Perhitungan:</strong> Persentase Kehadiran = (Hadir / Total Hari Efektif Tercatat) × 100%. Tanggal belum diinput (<code className="font-mono">-</code>) dan hari libur (<code className="font-mono">L</code>) tidak dihitung sebagai Alpha (<code className="font-mono">A</code>).
        </span>
      </div>

      {/* Report Content */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Menghitung rekap absensi...</div>
        ) : tab === 'monthly' ? (
          rows.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">Belum ada siswa di kelas yang dipilih.</div>
          ) : (
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100 text-slate-800 font-bold">
                  <th rowSpan={2} className="border-r border-slate-200 py-1.5 px-0.5 text-center w-[34px] min-w-[34px] max-w-[34px] sticky left-0 z-20 bg-slate-100 text-[10px] leading-tight">NO<br />ABS</th>
                  <th rowSpan={2} className="border-r border-slate-200 py-1.5 px-1 text-center w-[64px] min-w-[64px] max-w-[64px] sticky left-[34px] z-20 bg-slate-100 text-[10px] leading-tight">NO<br />INDUK</th>
                  <th rowSpan={2} className="border-r border-slate-200 py-1.5 px-2 w-[166px] min-w-[154px] sticky left-[98px] z-20 bg-slate-100">NAMA</th>
                  <th colSpan={daysInMonth} className="border-r border-slate-200 py-1.5 px-2 text-left uppercase">
                    BULAN : {MONTHS[month - 1]?.toUpperCase()} {year}
                  </th>
                  <th colSpan={5} className="py-1.5 px-1 text-center">JUMLAH</th>
                </tr>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 font-semibold">
                  {Array.from({ length: daysInMonth }, (_, i) => (
                    <th key={i + 1} className="py-1.5 px-0 text-center font-mono w-[19px] min-w-[19px] text-[10px]">
                      {i + 1}
                    </th>
                  ))}
                  <th className="py-1.5 px-1 text-center font-mono bg-amber-50 text-amber-800 w-[22px]">S</th>
                  <th className="py-1.5 px-1 text-center font-mono bg-sky-50 text-sky-800 w-[22px]">I</th>
                  <th className="py-1.5 px-1 text-center font-mono bg-red-50 text-red-800 w-[22px]">A</th>
                  <th className="py-1.5 px-1 text-center font-mono bg-emerald-50 text-emerald-800 w-[24px]">H</th>
                  <th className="py-1.5 px-2 text-right font-mono whitespace-nowrap">% Hadir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, idx) => (
                  <tr key={r.student_id} className="hover:bg-slate-50/70">
                    <td className="py-1.5 px-0.5 text-center font-mono text-slate-500 border-r border-slate-100 w-[34px] min-w-[34px] max-w-[34px] sticky left-0 z-10 bg-white">{idx + 1}</td>
                    <td className="py-1.5 px-1 text-center font-mono text-[10px] text-slate-700 border-r border-slate-100 w-[64px] min-w-[64px] max-w-[64px] sticky left-[34px] z-10 bg-white">{r.nis}</td>
                    <td className="py-1.5 px-2 font-medium text-slate-900 whitespace-nowrap max-w-[190px] truncate sticky left-[98px] z-10 bg-white border-r border-slate-100">
                      {r.full_name}
                    </td>
                    {Array.from({ length: daysInMonth }, (_, i) => {
                      const val = r.dayMap[i + 1];
                      const cls =
                        val === 'H'
                          ? 'text-emerald-700 font-semibold'
                          : val === 'S'
                            ? 'text-amber-700 font-semibold'
                            : val === 'I'
                              ? 'text-sky-700 font-semibold'
                              : val === 'A'
                                ? 'text-red-700 font-bold'
                                : val === 'LIBUR'
                                  ? 'text-slate-400 italic'
                                  : 'text-slate-300';
                      return (
                        <td key={i + 1} className={`py-1.5 px-0 text-center font-mono text-[10px] ${cls}`}>
                          {val === 'LIBUR' ? 'L' : val || ''}
                        </td>
                      );
                    })}
                    <td className="py-1.5 px-1 text-center font-mono font-semibold text-amber-700">{r.sakit}</td>
                    <td className="py-1.5 px-1 text-center font-mono font-semibold text-sky-700">{r.izin}</td>
                    <td className="py-1.5 px-1 text-center font-mono font-semibold text-red-700">{r.alpha}</td>
                    <td className="py-1.5 px-1 text-center font-mono font-semibold text-emerald-700">{r.hadir}</td>
                    <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900">
                      {r.attendanceRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : tab === 'per_class' ? (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4 text-right">Siswa Aktif</th>
                <th className="py-3 px-4 text-right">Hadir (H)</th>
                <th className="py-3 px-4 text-right">Sakit (S)</th>
                <th className="py-3 px-4 text-right">Izin (I)</th>
                <th className="py-3 px-4 text-right">Alpha (A)</th>
                <th className="py-3 px-4 text-right">Persentase Kehadiran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classSummaries.map((c) => (
                <tr key={c.class_id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900">Kelas {c.class_name}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{c.student_count}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{c.hadir}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-amber-700">{c.sakit}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-sky-700">{c.izin}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">{c.alpha}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                    {c.attendanceRate}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 'individual' ? (
          !individualData ? (
            <div className="p-10 text-center text-sm text-slate-500">Pilih kelas dan siswa untuk melihat rekap individual.</div>
          ) : (
            <div className="p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{individualData.student.full_name}</h3>
                  <p className="text-xs text-slate-500 font-mono">
                    NIS {individualData.student.nis}
                    {individualData.student.nisn ? ` · NISN ${individualData.student.nisn}` : ''} · Kelas{' '}
                    {individualData.student.class_name || '-'} · TA {individualData.academicYearName} (
                    {individualData.semester})
                  </p>
                </div>
                <div className="text-sm font-bold font-mono text-[#0B4EA2]">
                  Kehadiran: {individualData.summary.attendanceRate}%
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-medium">Hari Efektif Tercatat</div>
                  <div className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                    {individualData.summary.effectiveRecordedDays}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] text-emerald-800 font-medium">Hadir (H)</div>
                  <div className="text-xl font-bold font-mono text-emerald-700 mt-0.5">
                    {individualData.summary.hadir}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="text-[11px] text-amber-800 font-medium">Sakit (S)</div>
                  <div className="text-xl font-bold font-mono text-amber-700 mt-0.5">
                    {individualData.summary.sakit}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200">
                  <div className="text-[11px] text-sky-800 font-medium">Izin (I)</div>
                  <div className="text-xl font-bold font-mono text-sky-700 mt-0.5">
                    {individualData.summary.izin}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                  <div className="text-[11px] text-red-800 font-medium">Alpha (A)</div>
                  <div className="text-xl font-bold font-mono text-red-700 mt-0.5">
                    {individualData.summary.alpha}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-medium">Libur (L)</div>
                  <div className="text-xl font-bold font-mono text-slate-700 mt-0.5">
                    {individualData.summary.holidayDays}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
                  Rincian Bulanan
                </h4>
                {individualData.summary.monthlyBreakdown.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">Belum ada catatan sesi absensi untuk siswa ini.</p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs border border-slate-200 rounded-lg overflow-hidden">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                        <th className="py-2.5 px-3">Bulan</th>
                        <th className="py-2.5 px-3 text-right">Hari Efektif</th>
                        <th className="py-2.5 px-3 text-right">Hadir</th>
                        <th className="py-2.5 px-3 text-right">Sakit</th>
                        <th className="py-2.5 px-3 text-right">Izin</th>
                        <th className="py-2.5 px-3 text-right">Alpha</th>
                        <th className="py-2.5 px-3 text-right">% Hadir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {individualData.summary.monthlyBreakdown.map((m) => (
                        <tr key={m.ym}>
                          <td className="py-2 px-3 font-mono font-semibold text-slate-800">{m.ym}</td>
                          <td className="py-2 px-3 text-right font-mono">{m.effectiveDays}</td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-700">{m.hadir}</td>
                          <td className="py-2 px-3 text-right font-mono text-amber-700">{m.sakit}</td>
                          <td className="py-2 px-3 text-right font-mono text-sky-700">{m.izin}</td>
                          <td className="py-2 px-3 text-right font-mono text-red-700">{m.alpha}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            {m.attendanceRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {individualData.entries.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
                    Riwayat Harian Terbaru (Maks. 60 Entri)
                  </h4>
                  <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 sticky top-0">
                          <th className="py-2 px-3">Tanggal</th>
                          <th className="py-2 px-3">Semester</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {individualData.entries.map((e, i) => (
                          <tr key={`${e.dateISO}-${i}`}>
                            <td className="py-1.5 px-3 font-mono text-slate-700">{formatDateId(e.dateISO)}</td>
                            <td className="py-1.5 px-3 text-slate-600">{e.semester}</td>
                            <td className="py-1.5 px-3 font-mono font-bold">
                              {e.status === 'LIBUR' ? 'Libur (L)' : e.status || '-'}
                            </td>
                            <td className="py-1.5 px-3 text-slate-500">{e.note || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )
        ) : !semesterData ? (
          <div className="p-10 text-center text-sm text-slate-500">Memuat rekapitulasi semester...</div>
        ) : (
          <div className="p-5 space-y-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                Rekapitulasi Per Kelas · TA {semesterData.academicYearName} (Semester {semesterData.semester})
              </h3>
              <table className="w-full text-left border-collapse text-xs border border-slate-200 rounded-lg overflow-hidden">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Kelas</th>
                    <th className="py-2.5 px-3">Wali Kelas</th>
                    <th className="py-2.5 px-3 text-right">Siswa</th>
                    <th className="py-2.5 px-3 text-right">Hari KBM</th>
                    <th className="py-2.5 px-3 text-right">Hadir (H)</th>
                    <th className="py-2.5 px-3 text-right">Sakit (S)</th>
                    <th className="py-2.5 px-3 text-right">Izin (I)</th>
                    <th className="py-2.5 px-3 text-right">Alpha (A)</th>
                    <th className="py-2.5 px-3 text-right">% Hadir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {semesterData.classRows.map((c) => (
                    <tr key={c.class_id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">Kelas {c.class_name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{c.homeroom_teacher || '-'}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{c.student_count}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{c.active_days}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700">{c.hadir}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-amber-700">{c.sakit}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-sky-700">{c.izin}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-red-700">{c.alpha}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                        {c.attendanceRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {semesterClassId && semesterData.studentRows.length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-slate-900 mb-3">Rincian Per Siswa</h4>
                <table className="w-full text-left border-collapse text-xs border border-slate-200 rounded-lg overflow-hidden">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                      <th className="py-2.5 px-3">No</th>
                      <th className="py-2.5 px-3">NIS</th>
                      <th className="py-2.5 px-3">Nama Siswa</th>
                      <th className="py-2.5 px-3 text-right">Hadir (H)</th>
                      <th className="py-2.5 px-3 text-right">Sakit (S)</th>
                      <th className="py-2.5 px-3 text-right">Izin (I)</th>
                      <th className="py-2.5 px-3 text-right">Alpha (A)</th>
                      <th className="py-2.5 px-3 text-right">Tercatat</th>
                      <th className="py-2.5 px-3 text-right">% Hadir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {semesterData.studentRows.map((s, idx) => (
                      <tr key={s.student_id}>
                        <td className="py-2 px-3 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2 px-3 font-mono">{s.nis}</td>
                        <td className="py-2 px-3 font-medium text-slate-900">{s.full_name}</td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-700">{s.hadir}</td>
                        <td className="py-2 px-3 text-right font-mono text-amber-700">{s.sakit}</td>
                        <td className="py-2 px-3 text-right font-mono text-sky-700">{s.izin}</td>
                        <td className="py-2 px-3 text-right font-mono text-red-700">{s.alpha}</td>
                        <td className="py-2 px-3 text-right font-mono">{s.totalRecorded}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          {s.attendanceRate}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <AttendancePrintPreviewModal
        open={showPrintModal}
        onClose={() => setShowPrintModal(false)}
        classId={classId}
        className={monthlyMeta.className}
        academicYearId={ayId}
        academicYearName={monthlyMeta.academicYearName}
        semester={semester}
        year={year}
        month={month}
        monthName={MONTHS[month - 1] || ''}
        daysInMonth={daysInMonth}
        homeroomTeacher={monthlyMeta.homeroomTeacher}
        homeroomNip={monthlyMeta.homeroomNip}
        students={rows.map((r) => ({
          student_id: r.student_id,
          nis: r.nis,
          full_name: r.full_name,
          S: r.sakit,
          I: r.izin,
          A: r.alpha,
          dayMap: r.dayMap,
        }))}
        holidays={monthlyMeta.holidays}
        settings={settings}
        notify={notify}
      />
    </div>
  );
};

