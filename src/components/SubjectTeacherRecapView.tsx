import React, { useCallback, useEffect, useState } from 'react';
import { Printer, RotateCcw } from 'lucide-react';
import { apiFetch, formatDateId } from '../api/client';
import type { AcademicYear, AuthUser, SchoolClass, SchoolSettings, SubjectItem, TeacherStaff } from '../types';
import {
  SUBJECT_MEETING_STATUSES,
  type SubjectMeetingStatus,
  type SubjectRecapResult,
} from '../utils/subjectTeacherLogic';
import { SubjectTeacherPrintPreviewModal } from './SubjectTeacherPrintPreviewModal';

interface SubjectTeacherRecapViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

export const SubjectTeacherRecapView: React.FC<SubjectTeacherRecapViewProps> = ({ settings, notify }) => {
  const now = new Date();
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherStaff[]>([]);

  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [classId, setClassId] = useState('');
  const [ayId, setAyId] = useState('');
  const [month, setMonth] = useState<number>(0);
  const [year, setYear] = useState<number>(now.getFullYear());
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dayName, setDayName] = useState('');
  const [status, setStatus] = useState<SubjectMeetingStatus | ''>('');

  const [recap, setRecap] = useState<SubjectRecapResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPrint, setShowPrint] = useState(false);

  useEffect(() => {
    apiFetch<{
      academic_years: AcademicYear[];
      classes: SchoolClass[];
      subjects: SubjectItem[];
      teachers: TeacherStaff[];
    }>('/api/subject-attendance/options')
      .then((res) => {
        setAcademicYears(res.academic_years);
        setClasses(res.classes);
        setSubjects(res.subjects);
        setTeachers(res.teachers);
      })
      .catch(() => {});
  }, []);

  const loadRecap = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (teacherId) qs.set('teacher_id', teacherId);
      if (subjectId) qs.set('subject_id', subjectId);
      if (classId) qs.set('class_id', classId);
      if (ayId) qs.set('academic_year_id', ayId);
      if (month > 0) qs.set('month', String(month));
      if (year > 0) qs.set('year', String(year));
      if (dateFrom) qs.set('date_from', dateFrom);
      if (dateTo) qs.set('date_to', dateTo);
      if (dayName) qs.set('day_name', dayName);
      if (status) qs.set('status', status);

      const res = await apiFetch<SubjectRecapResult>(`/api/subject-teacher-meetings?${qs.toString()}`);
      setRecap(res);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [teacherId, subjectId, classId, ayId, month, year, dateFrom, dateTo, dayName, status, notify]);

  useEffect(() => {
    loadRecap();
  }, [loadRecap]);

  const resetFilters = () => {
    setTeacherId('');
    setSubjectId('');
    setClassId('');
    setAyId('');
    setMonth(0);
    setYear(now.getFullYear());
    setDateFrom('');
    setDateTo('');
    setDayName('');
    setStatus('');
  };

  const selectedTeacher = teacherId ? teachers.find((t) => String(t.id) === teacherId) : undefined;
  const selectedSubject = subjectId ? subjects.find((s) => String(s.id) === subjectId) : undefined;
  const activeAy =
    (ayId ? academicYears.find((a) => String(a.id) === ayId) : null) ||
    academicYears.find((a) => a.is_active === 1);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Rekapitulasi Absensi Guru Mata Pelajaran</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Rekap otomatis jumlah pertemuan, total Jam Pelajaran (JP), realisasi per kelas, dan cetak dokumen resmi sesuai template referensi PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filter
          </button>
          <button
            type="button"
            onClick={() => setShowPrint(true)}
            className="px-3.5 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Pratinjau &amp; Cetak PDF
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Guru Mata Pelajaran</label>
          <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">Semua Guru</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Mata Pelajaran</label>
          <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">Semua Mata Pelajaran</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>[{s.code}] {s.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Kelas</label>
          <select value={classId} onChange={(e) => setClassId(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">Semua Kelas</option>
            {classes.filter((c) => c.is_archived !== 1).map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Bulan</label>
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
            <option value={0}>Semua Bulan</option>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Tahun</label>
          <input type="number" min={2020} max={2040} value={year} onChange={(e) => setYear(Number(e.target.value) || 0)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Tahun Ajaran</label>
          <select value={ayId} onChange={(e) => setAyId(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">Semua Tahun Ajaran</option>
            {academicYears.map((ay) => <option key={ay.id} value={ay.id}>TA {ay.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Hari</label>
          <select value={dayName} onChange={(e) => setDayName(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">Semua Hari</option>
            {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Status Kehadiran</label>
          <select value={status} onChange={(e) => setStatus(e.target.value as SubjectMeetingStatus | '')} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white">
            <option value="">Semua Status</option>
            {SUBJECT_MEETING_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Dari Tanggal</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Sampai Tanggal</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono" />
        </div>
      </div>

      {/* KPI Metrics (Pertemuan vs JP separated clearly) */}
      {recap && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Pertemuan</div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {recap.summary.totalMeetings}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Terlaksana: {recap.summary.executedMeetings} · Rencana: {recap.summary.plannedMeetings}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Total Jam Pelajaran</div>
            <div className="text-2xl font-bold text-[#0B4EA2] font-mono tabular-nums mt-1">
              {recap.summary.totalJp} JP
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Terlaksana: {recap.summary.executedJp} JP
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Hadir</div>
            <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
              {recap.summary.hadirMeetings}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {recap.summary.hadirJp} JP hadir
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Sakit / Izin / Alpa</div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {recap.summary.sakitMeetings + recap.summary.izinMeetings + recap.summary.alpaMeetings}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
              S:{recap.summary.sakitMeetings} · I:{recap.summary.izinMeetings} · A:{recap.summary.alpaMeetings}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Dinas / Digantikan</div>
            <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums mt-1">
              {recap.summary.dinasMeetings + recap.summary.digantikanMeetings}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Dinas: {recap.summary.dinasMeetings} · Pengganti: {recap.summary.digantikanMeetings}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">Kelas Diajar</div>
            <div className="text-2xl font-bold text-[#007D99] font-mono tabular-nums mt-1">
              {recap.summary.uniqueClassesCount}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Rombongan belajar aktif</div>
          </div>
        </div>
      )}

      {/* Per-Class Summary Breakdown */}
      {recap && recap.byClass.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-800">
            Rekapitulasi Pertemuan &amp; Jam Pelajaran Per Kelas
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 font-semibold text-slate-700">
                  <th className="py-2.5 px-4">Kelas</th>
                  <th className="py-2.5 px-4 text-center">Jumlah Pertemuan</th>
                  <th className="py-2.5 px-4 text-center">Total JP</th>
                  <th className="py-2.5 px-4 text-center text-emerald-700">Hadir</th>
                  <th className="py-2.5 px-4 text-center text-amber-700">Sakit</th>
                  <th className="py-2.5 px-4 text-center text-sky-700">Izin</th>
                  <th className="py-2.5 px-4 text-center text-red-700">Alpa</th>
                  <th className="py-2.5 px-4 text-center">Dinas</th>
                  <th className="py-2.5 px-4 text-center">Digantikan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {recap.byClass.map((c) => (
                  <tr key={c.classId} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4 font-sans font-bold text-slate-900">Kelas {c.className}</td>
                    <td className="py-2.5 px-4 text-center font-bold">{c.meetingsCount}</td>
                    <td className="py-2.5 px-4 text-center font-bold text-[#0B4EA2]">{c.totalJp} JP</td>
                    <td className="py-2.5 px-4 text-center text-emerald-700">{c.hadir}</td>
                    <td className="py-2.5 px-4 text-center text-amber-700">{c.sakit}</td>
                    <td className="py-2.5 px-4 text-center text-sky-700">{c.izin}</td>
                    <td className="py-2.5 px-4 text-center text-red-700">{c.alpa}</td>
                    <td className="py-2.5 px-4 text-center">{c.dinas}</td>
                    <td className="py-2.5 px-4 text-center">{c.digantikan}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Recap Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Menghitung rekapitulasi pertemuan...</div>
        ) : !recap || recap.items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Tidak ada data pertemuan yang sesuai dengan filter.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <th className="py-2.5 px-3 text-center w-10">No</th>
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Hari</th>
                <th className="py-2.5 px-3">Guru &amp; Mapel</th>
                <th className="py-2.5 px-3 text-center">Kelas</th>
                <th className="py-2.5 px-3 text-center">Jam Ke</th>
                <th className="py-2.5 px-3 text-center">Jumlah JP</th>
                <th className="py-2.5 px-3 text-center">Waktu</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recap.items.map((m, idx) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 text-center font-mono text-slate-500">{idx + 1}</td>
                  <td className="py-2 px-3 font-mono">{formatDateId(m.sessionDate)}</td>
                  <td className="py-2 px-3">{m.dayName}</td>
                  <td className="py-2 px-3">
                    <div className="font-semibold text-slate-900">{m.teacherName}</div>
                    <div className="text-[#0B4EA2]">{m.subjectName}</div>
                  </td>
                  <td className="py-2 px-3 text-center font-bold">{m.className}</td>
                  <td className="py-2 px-3 text-center font-mono">{m.teachingHour}</td>
                  <td className="py-2 px-3 text-center font-mono font-bold text-[#007D99]">{m.jpCount}</td>
                  <td className="py-2 px-3 text-center font-mono">{m.startTime}–{m.endTime}</td>
                  <td className="py-2 px-3 font-semibold">{m.status}</td>
                  <td className="py-2 px-3 text-slate-600">
                    {m.status === 'Digantikan Guru Lain' && m.substituteTeacherName
                      ? `Pengganti: ${m.substituteTeacherName}${m.notes ? ` (${m.notes})` : ''}`
                      : m.notes || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <SubjectTeacherPrintPreviewModal
        open={showPrint}
        onClose={() => setShowPrint(false)}
        meetings={recap?.items || []}
        academicYearName={activeAy?.name || '2026/2027'}
        teacherId={teacherId ? Number(teacherId) : null}
        teacherName={selectedTeacher?.full_name}
        teacherNip={selectedTeacher?.nip || undefined}
        subjectId={subjectId ? Number(subjectId) : null}
        subjectName={selectedSubject?.name}
        classId={classId ? Number(classId) : null}
        month={month > 0 ? month : null}
        year={year > 0 ? year : null}
        monthLabel={month > 0 ? MONTHS[month - 1] : 'Semua Bulan'}
        yearLabel={year > 0 ? String(year) : String(now.getFullYear())}
        settings={settings}
        notify={notify}
      />
    </div>
  );
};
