import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Edit3,
  LayoutGrid,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type {
  AcademicYear,
  AuthUser,
  ModuleKey,
  SchoolClass,
  SubjectItem,
  TeacherStaff,
  TeacherSubjectAssignment,
} from '../types';

interface MasterDataViewProps {
  user: AuthUser;
  initialTab?: MasterTab;
  onNavigate: (mod: ModuleKey) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ParentOverviewRow {
  student_id: number;
  nis: string;
  student_name: string;
  class_id: number | null;
  class_name: string | null;
  parent_name: string | null;
  father_name: string | null;
  mother_name: string | null;
  guardian_name: string | null;
  parent_phone: string | null;
  address: string | null;
}

export type MasterTab = 'teachers' | 'homerooms' | 'subjects' | 'assignments' | 'parents' | 'academic';

const CATEGORY_LABELS: Record<TeacherStaff['category'], string> = {
  kepala_sekolah: 'Kepala Sekolah',
  guru_kelas: 'Guru Kelas',
  guru_mapel: 'Guru Mata Pelajaran',
  tendik: 'Tenaga Kependidikan',
};

export const MasterDataView: React.FC<MasterDataViewProps> = ({ user, initialTab, onNavigate, notify }) => {
  const canManage = user.roleCode === 'admin' || user.permissions.includes('settings.manage') || user.permissions.includes('users.manage');

  const [tab, setTab] = useState<MasterTab>(initialTab || 'teachers');
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);
  const [loading, setLoading] = useState(false);

  const [teachers, setTeachers] = useState<TeacherStaff[]>([]);
  const [teacherQ, setTeacherQ] = useState('');
  const [teacherCat, setTeacherCat] = useState('');

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [assignments, setAssignments] = useState<TeacherSubjectAssignment[]>([]);
  const [parents, setParents] = useState<ParentOverviewRow[]>([]);
  const [parentQ, setParentQ] = useState('');
  const [parentClassId, setParentClassId] = useState('');

  // Teacher modal
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherStaff | null>(null);
  const [teacherForm, setTeacherForm] = useState({
    full_name: '',
    category: 'guru_kelas' as TeacherStaff['category'],
    nip: '',
    nuptk: '',
    nrk: '',
    position: '',
    employment_status: 'PNS',
    subject_ids: [] as number[],
    assigned_class_ids: [] as number[],
    notes: '',
    email: '',
    phone: '',
    is_active: true,
    auto_create_user: false,
    username: '',
    password: '',
    sync_to_user: true,
  });

  // Homeroom edit state
  const [homeroomSavingId, setHomeroomSavingId] = useState<number | null>(null);

  // Subject modal
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectItem | null>(null);
  const [subjectForm, setSubjectForm] = useState({
    code: '',
    name: '',
    category: 'Wajib',
    is_active: true,
  });

  // Assignment form
  const [assignAyId, setAssignAyId] = useState('');
  const [assignSemester, setAssignSemester] = useState<'Ganjil' | 'Genap'>('Ganjil');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignSubjectId, setAssignSubjectId] = useState('');
  const [assignClassIds, setAssignClassIds] = useState<number[]>([]);
  const [assignDay, setAssignDay] = useState('');
  const [assignStartPeriod, setAssignStartPeriod] = useState('1');
  const [assignEndPeriod, setAssignEndPeriod] = useState('2');
  const [assignStartTime, setAssignStartTime] = useState('07:00');
  const [assignEndTime, setAssignEndTime] = useState('08:10');
  const [assignConflicts, setAssignConflicts] = useState<Array<{ message?: string; teacherName?: string; className?: string }>>([]);
  const [showWeeklyModal, setShowWeeklyModal] = useState(false);
  const [weeklyByDay, setWeeklyByDay] = useState<Record<string, TeacherSubjectAssignment[]>>({});

  const loadCoreRefs = useCallback(async () => {
    try {
      const [ayRes, clsRes, tRes, sRes] = await Promise.all([
        apiFetch<{ academic_years: AcademicYear[] }>('/api/students/academic-years'),
        apiFetch<{ classes: SchoolClass[] }>('/api/students/classes'),
        apiFetch<{ items: TeacherStaff[] }>('/api/master/teachers'),
        apiFetch<{ items: SubjectItem[] }>('/api/master/subjects'),
      ]);
      setAcademicYears(ayRes.academic_years);
      setClasses(clsRes.classes);
      setTeachers(tRes.items);
      setSubjects(sRes.items);
      const activeAy = ayRes.academic_years.find((a) => a.is_active === 1) ?? ayRes.academic_years[0];
      if (activeAy && !assignAyId) {
        setAssignAyId(String(activeAy.id));
        setAssignSemester(activeAy.active_semester);
      }
    } catch (err) {
      notify('error', (err as Error).message);
    }
  }, [notify, assignAyId]);

  useEffect(() => {
    loadCoreRefs();
  }, [loadCoreRefs]);

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (teacherQ.trim()) qs.set('q', teacherQ.trim());
      if (teacherCat) qs.set('category', teacherCat);
      const res = await apiFetch<{ items: TeacherStaff[] }>(`/api/master/teachers?${qs.toString()}`);
      setTeachers(res.items);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [teacherQ, teacherCat, notify]);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (assignAyId) qs.set('academic_year_id', assignAyId);
      if (assignSemester) qs.set('semester', assignSemester);
      const res = await apiFetch<{ items: TeacherSubjectAssignment[] }>(`/api/master/assignments?${qs.toString()}`);
      setAssignments(res.items);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [assignAyId, assignSemester, notify]);

  const loadParents = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (parentQ.trim()) qs.set('q', parentQ.trim());
      if (parentClassId) qs.set('class_id', parentClassId);
      const res = await apiFetch<{ items: ParentOverviewRow[] }>(`/api/master/parents-overview?${qs.toString()}`);
      setParents(res.items);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [parentQ, parentClassId, notify]);

  useEffect(() => {
    if (tab === 'teachers') {
      const t = setTimeout(loadTeachers, 180);
      return () => clearTimeout(t);
    }
    if (tab === 'assignments') {
      loadAssignments();
    }
    if (tab === 'parents') {
      const t = setTimeout(loadParents, 180);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [tab, loadTeachers, loadAssignments, loadParents]);

  const openCreateTeacher = () => {
    setEditingTeacher(null);
    setTeacherForm({
      full_name: '',
      category: 'guru_mapel',
      nip: '',
      nuptk: '',
      nrk: '',
      position: '',
      employment_status: 'PNS',
      subject_ids: [],
      assigned_class_ids: [],
      notes: '',
      email: '',
      phone: '',
      is_active: true,
      auto_create_user: false,
      username: '',
      password: '',
      sync_to_user: true,
    });
    setShowTeacherModal(true);
  };

  const openEditTeacher = (t: TeacherStaff) => {
    setEditingTeacher(t);
    setTeacherForm({
      full_name: t.full_name,
      category: t.category,
      nip: t.nip || '',
      nuptk: t.nuptk || '',
      nrk: t.nrk || '',
      position: t.position || '',
      employment_status: t.employment_status || 'PNS',
      subject_ids: Array.isArray(t.subject_ids) ? t.subject_ids : [],
      assigned_class_ids: Array.isArray(t.assigned_class_ids) ? t.assigned_class_ids : [],
      notes: t.notes || '',
      email: t.email || '',
      phone: t.phone || '',
      is_active: t.is_active === 1,
      auto_create_user: false,
      username: '',
      password: '',
      sync_to_user: true,
    });
    setShowTeacherModal(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTeacher) {
        const res = await apiFetch<{ message: string }>(`/api/master/teachers/${editingTeacher.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            ...teacherForm,
            is_active: teacherForm.is_active ? 1 : 0,
          }),
        });
        notify('success', res.message);
      } else {
        const res = await apiFetch<{ message: string }>('/api/master/teachers', {
          method: 'POST',
          body: JSON.stringify({
            ...teacherForm,
            is_active: teacherForm.is_active ? 1 : 0,
          }),
        });
        notify('success', res.message);
      }
      setShowTeacherModal(false);
      loadCoreRefs();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDeleteTeacher = async (t: TeacherStaff) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/master/teachers/${t.id}`, { method: 'DELETE' });
      notify('success', res.message);
      loadCoreRefs();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleAssignHomeroom = async (cls: SchoolClass, teacherIdStr: string) => {
    setHomeroomSavingId(cls.id);
    try {
      const teacher = teachers.find((t) => String(t.id) === teacherIdStr);
      const res = await apiFetch<{ message: string }>(`/api/master/classes/${cls.id}/homeroom`, {
        method: 'PUT',
        body: JSON.stringify(
          teacher
            ? { teacher_id: teacher.id, homeroom_teacher: teacher.full_name, homeroom_nip: teacher.nip || null }
            : { teacher_id: null, homeroom_teacher: null, homeroom_nip: null },
        ),
      });
      notify('success', res.message);
      loadCoreRefs();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setHomeroomSavingId(null);
    }
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingSubject) {
        const res = await apiFetch<{ message: string }>(`/api/master/subjects/${editingSubject.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...subjectForm, is_active: subjectForm.is_active ? 1 : 0 }),
        });
        notify('success', res.message);
      } else {
        const res = await apiFetch<{ message: string }>('/api/master/subjects', {
          method: 'POST',
          body: JSON.stringify({ ...subjectForm, is_active: subjectForm.is_active ? 1 : 0 }),
        });
        notify('success', res.message);
      }
      setShowSubjectModal(false);
      loadCoreRefs();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDeleteSubject = async (s: SubjectItem) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/master/subjects/${s.id}`, { method: 'DELETE' });
      notify('success', res.message);
      loadCoreRefs();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  useEffect(() => {
    if (tab !== 'assignments' || !assignAyId || !assignDay || assignClassIds.length === 0) {
      setAssignConflicts([]);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch<{ conflicts: Array<{ message?: string; teacherName?: string; className?: string }> }>(
        '/api/master/assignments/check-conflict',
        {
          method: 'POST',
          body: JSON.stringify({
            teacher_id: assignTeacherId ? Number(assignTeacherId) : 0,
            subject_id: assignSubjectId ? Number(assignSubjectId) : 0,
            academic_year_id: Number(assignAyId),
            semester: assignSemester,
            class_ids: assignClassIds,
            day_of_week: assignDay,
            start_period: assignStartPeriod ? Number(assignStartPeriod) : null,
            end_period: assignEndPeriod ? Number(assignEndPeriod) : null,
            start_time: assignStartTime || null,
            end_time: assignEndTime || null,
          }),
        },
      )
        .then((res) => setAssignConflicts(res.conflicts || []))
        .catch(() => setAssignConflicts([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [
    tab,
    assignAyId,
    assignSemester,
    assignTeacherId,
    assignSubjectId,
    assignClassIds,
    assignDay,
    assignStartPeriod,
    assignEndPeriod,
    assignStartTime,
    assignEndTime,
  ]);

  const openWeeklySchedule = async () => {
    try {
      const qs = new URLSearchParams();
      if (assignAyId) qs.set('academic_year_id', assignAyId);
      if (assignSemester) qs.set('semester', assignSemester);
      const res = await apiFetch<{ byDay: Record<string, TeacherSubjectAssignment[]> }>(
        `/api/master/assignments/weekly?${qs.toString()}`,
      );
      setWeeklyByDay(res.byDay || {});
      setShowWeeklyModal(true);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleCreateAssignments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTeacherId || !assignSubjectId || !assignAyId || assignClassIds.length === 0) {
      notify('error', 'Pilih guru, mata pelajaran, tahun ajaran, dan minimal satu kelas.');
      return;
    }
    try {
      const computedSlot = assignStartPeriod && assignEndPeriod
        ? `JP ${assignStartPeriod}-${assignEndPeriod}${assignStartTime && assignEndTime ? ` (${assignStartTime}-${assignEndTime})` : ''}`
        : null;
      const res = await apiFetch<{ message: string }>('/api/master/assignments', {
        method: 'POST',
        body: JSON.stringify({
          teacher_id: Number(assignTeacherId),
          subject_id: Number(assignSubjectId),
          academic_year_id: Number(assignAyId),
          semester: assignSemester,
          class_ids: assignClassIds,
          day_of_week: assignDay.trim() || null,
          time_slot: computedSlot,
          start_period: assignStartPeriod ? Number(assignStartPeriod) : null,
          end_period: assignEndPeriod ? Number(assignEndPeriod) : null,
          start_time: assignStartTime || null,
          end_time: assignEndTime || null,
        }),
      });
      notify('success', res.message);
      setAssignClassIds([]);
      setAssignDay('');
      setAssignConflicts([]);
      loadAssignments();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDeleteAssignment = async (id: number) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/master/assignments/${id}`, { method: 'DELETE' });
      notify('success', res.message);
      loadAssignments();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const mapelTeachers = teachers.filter((t) => t.is_active === 1);
  const activeClassesInAy = classes.filter((c) => !assignAyId || String(c.academic_year_id) === assignAyId);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pusat Data Master Sekolah</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Sumber data terpadu Guru &amp; Tendik, Wali Kelas, Mata Pelajaran, Penugasan Guru Mapel, Orang Tua/Wali, serta Tahun Ajaran.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#0B4EA2]" />
            Kelola Data Siswa
          </button>
          <button
            type="button"
            onClick={() => onNavigate('users')}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5 text-[#007D99]" />
            Kelola Pengguna &amp; Hak Akses
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap gap-1">
        {(
          [
            { id: 'teachers', label: 'Guru & Tendik' },
            { id: 'homerooms', label: 'Wali Kelas' },
            { id: 'subjects', label: 'Mata Pelajaran' },
            { id: 'assignments', label: 'Penugasan Guru Mapel' },
            { id: 'parents', label: 'Orang Tua / Wali Murid' },
            { id: 'academic', label: 'Tahun Ajaran & Kelas' },
          ] as Array<{ id: MasterTab; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              tab === t.id ? 'bg-[#0B4EA2] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. GURU & TENDIK */}
      {tab === 'teachers' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={teacherQ}
                  onChange={(e) => setTeacherQ(e.target.value)}
                  placeholder="Cari nama, NIP, NUPTK, NRK, jabatan..."
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={teacherCat}
                onChange={(e) => setTeacherCat(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Semua Kategori</option>
                <option value="kepala_sekolah">Kepala Sekolah</option>
                <option value="guru_kelas">Guru Kelas</option>
                <option value="guru_mapel">Guru Mapel</option>
                <option value="tendik">Tenaga Kependidikan</option>
              </select>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={openCreateTeacher}
                className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Tambah Guru / Tendik
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Memuat data guru &amp; tendik...</div>
            ) : teachers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Belum ada data guru atau tenaga kependidikan.</div>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Nama Lengkap</th>
                    <th className="py-3 px-4">NIP / NUPTK / NRK</th>
                    <th className="py-3 px-4">Kategori &amp; Jabatan</th>
                    <th className="py-3 px-4">Status Kepegawaian</th>
                    <th className="py-3 px-4">Kontak</th>
                    <th className="py-3 px-4">Status</th>
                    {canManage && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{t.full_name}</div>
                        <div className="text-xs text-slate-500">
                          {t.user_id ? `Terhubung Akun Login (#${t.user_id})` : 'Belum terhubung akun login'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        <div>NIP: {t.nip || '-'}</div>
                        <div className="text-slate-500">
                          {t.nuptk ? `NUPTK ${t.nuptk}` : ''} {t.nrk ? `· NRK ${t.nrk}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="font-semibold text-[#0B4EA2]">{CATEGORY_LABELS[t.category]}</div>
                        <div className="text-slate-600">{t.position || '-'}</div>
                        {(t.subject_ids && t.subject_ids.length > 0) && (
                          <div className="text-[11px] text-slate-700 mt-0.5">
                            Mapel:{' '}
                            {t.subject_ids
                              .map((sid) => subjects.find((s) => s.id === sid)?.code)
                              .filter(Boolean)
                              .join(', ')}
                          </div>
                        )}
                        {(t.assigned_class_ids && t.assigned_class_ids.length > 0) && (
                          <div className="text-[11px] text-slate-500">
                            Kelas: {t.assigned_class_ids.length} rombel (
                            {t.assigned_class_ids
                              .slice(0, 6)
                              .map((cid) => classes.find((c) => c.id === cid)?.name)
                              .filter(Boolean)
                              .join(', ')}
                            {t.assigned_class_ids.length > 6 ? ', ...' : ''})
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">{t.employment_status || '-'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{t.email || '-'}</div>
                        <div className="font-mono text-slate-500">{t.phone || '-'}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        {t.is_active === 1 ? <span className="text-emerald-700">Aktif</span> : <span className="text-slate-400">Nonaktif</span>}
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTeacher(t)}
                              title="Edit Guru/Tendik"
                              className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteTeacher(t)}
                              title="Nonaktifkan / Hapus"
                              className="p-1.5 text-slate-600 hover:text-red-600 rounded cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* 2. WALI KELAS */}
      {tab === 'homerooms' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="p-4 border-b border-slate-200 text-xs text-slate-600">
            Tetapkan wali kelas dari daftar Guru &amp; Tendik resmi. Perubahan wali kelas otomatis muncul pada Daftar Hadir Bulanan dan cetak PDF.
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Tahun Ajaran</th>
                <th className="py-3 px-4">Wali Kelas Saat Ini</th>
                <th className="py-3 px-4">NIP Wali Kelas</th>
                {canManage && <th className="py-3 px-4">Pilih / Ubah Wali Kelas</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {classes.map((cls) => {
                const matchedTeacher = teachers.find(
                  (t) => t.full_name.toLowerCase() === (cls.homeroom_teacher || '').trim().toLowerCase(),
                );
                return (
                  <tr key={cls.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      Kelas {cls.name} <span className="text-xs font-normal text-slate-500">({cls.student_count ?? 0} siswa)</span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">TA {cls.academic_year_name}</td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-900">{cls.homeroom_teacher || '-'}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{cls.homeroom_nip || '-'}</td>
                    {canManage && (
                      <td className="py-3 px-4">
                        <select
                          disabled={homeroomSavingId === cls.id}
                          value={matchedTeacher ? String(matchedTeacher.id) : ''}
                          onChange={(e) => handleAssignHomeroom(cls, e.target.value)}
                          className="w-full max-w-xs px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">-- Pilih Guru Wali Kelas --</option>
                          {teachers
                            .filter((t) => t.is_active === 1)
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.full_name} {t.nip ? `(${t.nip})` : ''}
                              </option>
                            ))}
                        </select>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 3. MATA PELAJARAN */}
      {tab === 'subjects' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
            <div className="text-xs text-slate-600">
              Daftar mata pelajaran resmi untuk modul Absensi Guru Mata Pelajaran &amp; Penugasan Guru Mapel.
            </div>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingSubject(null);
                  setSubjectForm({ code: '', name: '', category: 'Wajib', is_active: true });
                  setShowSubjectModal(true);
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Mata Pelajaran
              </button>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Nama Mata Pelajaran</th>
                  <th className="py-3 px-4">Kelompok</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B4EA2]">{s.code}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                      {s.name}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{s.category}</td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      {s.is_active === 1 ? <span className="text-emerald-700">Aktif</span> : <span className="text-slate-400">Nonaktif</span>}
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubject(s);
                              setSubjectForm({ code: s.code, name: s.name, category: s.category, is_active: s.is_active === 1 });
                              setShowSubjectModal(true);
                            }}
                            className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSubject(s)}
                            className="p-1.5 text-slate-600 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. PENUGASAN GURU MAPEL */}
      {tab === 'assignments' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600">
              Atur penugasan mengajar guru mata pelajaran ke seluruh rombel secara massal lengkap dengan pengecekan bentrok jadwal.
            </div>
            <button
              type="button"
              onClick={openWeeklySchedule}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#0B4EA2]" />
              Jadwal Mingguan Mapel
            </button>
          </div>
          {canManage && (
            <form onSubmit={handleCreateAssignments} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="text-sm font-bold text-slate-900">Tambah Penugasan Mengajar Guru Mata Pelajaran</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Ajaran</label>
                  <select
                    value={assignAyId}
                    onChange={(e) => setAssignAyId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.id}>TA {ay.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
                  <select
                    value={assignSemester}
                    onChange={(e) => setAssignSemester(e.target.value as 'Ganjil' | 'Genap')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Ganjil">Ganjil</option>
                    <option value="Genap">Genap</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Guru Pengajar *</label>
                  <select
                    required
                    value={assignTeacherId}
                    onChange={(e) => setAssignTeacherId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Pilih Guru --</option>
                    {mapelTeachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({CATEGORY_LABELS[t.category]})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Pelajaran *</label>
                  <select
                    required
                    value={assignSubjectId}
                    onChange={(e) => setAssignSubjectId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Pilih Mata Pelajaran --</option>
                    {subjects
                      .filter((s) => s.is_active === 1)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.code}] {s.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    Pilih Kelas yang Diajar * ({assignClassIds.length}/{activeClassesInAy.length} kelas)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAssignClassIds(activeClassesInAy.map((c) => c.id))}
                      className="px-2.5 py-1 text-[11px] font-semibold border border-sky-300 bg-sky-50 text-[#0B4EA2] hover:bg-sky-100 rounded-md cursor-pointer"
                    >
                      Pilih Semua Kelas Aktif
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignClassIds([])}
                      className="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 rounded-md cursor-pointer"
                    >
                      Batalkan Semua Pilihan
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 p-3 border border-slate-200 rounded-lg bg-slate-50/70">
                  {activeClassesInAy.map((c) => {
                    const checked = assignClassIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                          checked ? 'bg-sky-50 border-[#0B4EA2] text-[#0B4EA2]' : 'bg-white border-slate-300 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setAssignClassIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                            )
                          }
                        />
                        Kelas {c.name}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hari Jadwal</label>
                  <select
                    value={assignDay}
                    onChange={(e) => setAssignDay(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Opsional --</option>
                    {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">JP Mulai</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={assignStartPeriod}
                    onChange={(e) => setAssignStartPeriod(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">JP Selesai</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={assignEndPeriod}
                    onChange={(e) => setAssignEndPeriod(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Mulai</label>
                  <input
                    type="text"
                    value={assignStartTime}
                    onChange={(e) => setAssignStartTime(e.target.value)}
                    placeholder="07:00"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Selesai</label>
                  <input
                    type="text"
                    value={assignEndTime}
                    onChange={(e) => setAssignEndTime(e.target.value)}
                    placeholder="08:10"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="w-full px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Simpan Penugasan
                  </button>
                </div>
              </div>

              {assignConflicts.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 text-xs text-amber-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    Peringatan Potensi Bentrok Jadwal ({assignConflicts.length})
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {assignConflicts.slice(0, 5).map((c, i) => (
                      <li key={i}>{c.message || `${c.teacherName || 'Guru'} — Kelas ${c.className || ''}`}</li>
                    ))}
                  </ul>
                </div>
              )}
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            {assignments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada penugasan guru mata pelajaran untuk periode yang dipilih.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Guru</th>
                    <th className="py-3 px-4">Mata Pelajaran</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Jadwal</th>
                    <th className="py-3 px-4">Periode</th>
                    {canManage && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{a.teacher_name}</div>
                        <div className="text-xs font-mono text-slate-500">{a.teacher_nip || '-'}</div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-[#0B4EA2]">
                        [{a.subject_code}] {a.subject_name}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-800">Kelas {a.class_name}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {a.day_of_week || '-'} {a.time_slot ? `· ${a.time_slot}` : ''}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        TA {a.academic_year_name} · {a.semester}
                      </td>
                      {canManage && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteAssignment(a.id)}
                            className="p-1.5 text-slate-500 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* 5. ORANG TUA / WALI MURID */}
      {tab === 'parents' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={parentQ}
                onChange={(e) => setParentQ(e.target.value)}
                placeholder="Cari nama siswa, nama orang tua, ayah, ibu, wali, atau nomor HP..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <select
              value={parentClassId}
              onChange={(e) => setParentClassId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>Kelas {c.name}</option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Memuat data orang tua / wali murid...</div>
            ) : parents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Tidak ada data orang tua / wali murid ditemukan.</div>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">Siswa &amp; Kelas</th>
                    <th className="py-3 px-4">Wali Utama / Ortu</th>
                    <th className="py-3 px-4">Ayah / Ibu / Wali</th>
                    <th className="py-3 px-4">No. HP / WhatsApp</th>
                    <th className="py-3 px-4">Alamat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {parents.map((p) => (
                    <tr key={p.student_id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{p.student_name}</div>
                        <div className="text-xs font-mono text-slate-500">
                          NIS {p.nis} · Kelas {p.class_name || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-800">{p.parent_name || '-'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>Ayah: {p.father_name || '-'}</div>
                        <div>Ibu: {p.mother_name || '-'}</div>
                        {p.guardian_name && <div>Wali: {p.guardian_name}</div>}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{p.parent_phone || '-'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">{p.address || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* 6. TAHUN AJARAN & KELAS OVERVIEW */}
      {tab === 'academic' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Ringkasan Tahun Ajaran, Semester &amp; Rombongan Belajar</h2>
              <p className="text-xs text-slate-500">
                Pengaktifan tahun ajaran dan penambahan kelas baru tersedia langsung di menu Pengaturan Sistem.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              Kelola Tahun Ajaran &amp; Semester
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
              {academicYears.map((ay) => (
                <div key={ay.id} className="p-3 flex items-center justify-between">
                  <span className="font-semibold text-slate-900">TA {ay.name}</span>
                  <span className="text-slate-600">
                    Semester {ay.active_semester} {ay.is_active === 1 ? '· Aktif' : ''}
                  </span>
                </div>
              ))}
            </div>
            <div className="border border-slate-200 rounded-lg max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
              {classes.map((c) => (
                <div key={c.id} className="p-3 flex items-center justify-between">
                  <span className="font-semibold text-slate-900">Kelas {c.name}</span>
                  <span className="text-slate-600">
                    TA {c.academic_year_name} · {c.student_count ?? 0} siswa · {c.homeroom_teacher || 'Belum ada wali'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Teacher Modal */}
      {showTeacherModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingTeacher ? 'Edit Data Guru / Tendik' : 'Tambah Guru / Tenaga Kependidikan'}
              </h2>
              <button type="button" onClick={() => setShowTeacherModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap &amp; Gelar *</label>
                  <input
                    type="text"
                    required
                    value={teacherForm.full_name}
                    onChange={(e) => setTeacherForm({ ...teacherForm, full_name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori *</label>
                  <select
                    value={teacherForm.category}
                    onChange={(e) =>
                      setTeacherForm({ ...teacherForm, category: e.target.value as TeacherStaff['category'] })
                    }
                    className="w-full px-3 py-2 text-sm border rounded-lg bg-white"
                  >
                    <option value="guru_kelas">Guru Kelas</option>
                    <option value="guru_mapel">Guru Mata Pelajaran</option>
                    <option value="tendik">Tenaga Kependidikan</option>
                    <option value="kepala_sekolah">Kepala Sekolah</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Kepegawaian</label>
                  <select
                    value={teacherForm.employment_status}
                    onChange={(e) => setTeacherForm({ ...teacherForm, employment_status: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg bg-white"
                  >
                    <option value="PNS">PNS</option>
                    <option value="PPPK">PPPK</option>
                    <option value="KKI">KKI</option>
                    <option value="Honorer">Honorer / Non-ASN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NIP</label>
                  <input
                    type="text"
                    value={teacherForm.nip}
                    onChange={(e) => setTeacherForm({ ...teacherForm, nip: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NUPTK</label>
                  <input
                    type="text"
                    value={teacherForm.nuptk}
                    onChange={(e) => setTeacherForm({ ...teacherForm, nuptk: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">NRK (DKI Jakarta)</label>
                  <input
                    type="text"
                    value={teacherForm.nrk}
                    onChange={(e) => setTeacherForm({ ...teacherForm, nrk: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan</label>
                  <input
                    type="text"
                    value={teacherForm.position}
                    onChange={(e) => setTeacherForm({ ...teacherForm, position: e.target.value })}
                    placeholder="mis. Guru PAI / Operator Sekolah"
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={teacherForm.email}
                    onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">No. Telepon / HP</label>
                  <input
                    type="text"
                    value={teacherForm.phone}
                    onChange={(e) => setTeacherForm({ ...teacherForm, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Multi-Subject Assignment (Unrestricted) */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Mata Pelajaran yang Diampu ({teacherForm.subject_ids.length} dipilih · dapat lebih dari 1)
                  </span>
                  <button
                    type="button"
                    onClick={() => setTeacherForm((f) => ({ ...f, subject_ids: [] }))}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {subjects
                    .filter((s) => s.is_active !== 0)
                    .map((s) => {
                      const checked = teacherForm.subject_ids.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`px-2.5 py-1 rounded-md border text-xs flex items-center gap-1.5 cursor-pointer ${
                            checked ? 'bg-sky-50 border-[#0B4EA2] text-[#0B4EA2] font-semibold' : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setTeacherForm((f) => ({
                                ...f,
                                subject_ids: e.target.checked
                                  ? [...f.subject_ids, s.id]
                                  : f.subject_ids.filter((id) => id !== s.id),
                              }))
                            }
                          />
                          [{s.code}] {s.name}
                        </label>
                      );
                    })}
                </div>
              </div>

              {/* Multi-Class Assignment (Unrestricted 1A–6D) */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Kelas yang Diajar ({teacherForm.assigned_class_ids.length}/{classes.length} kelas · tanpa batas jumlah)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setTeacherForm((f) => ({
                          ...f,
                          assigned_class_ids: classes.filter((c) => c.is_archived !== 1).map((c) => c.id),
                        }))
                      }
                      className="text-[11px] font-semibold text-[#0B4EA2] hover:underline cursor-pointer"
                    >
                      Pilih Semua (1A–6D)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTeacherForm((f) => ({ ...f, assigned_class_ids: [] }))}
                      className="text-[11px] font-semibold text-slate-600 hover:underline cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                  {classes
                    .filter((c) => c.is_archived !== 1)
                    .map((c) => {
                      const checked = teacherForm.assigned_class_ids.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`px-2 py-1 rounded-md border text-xs flex items-center gap-1 cursor-pointer ${
                            checked ? 'bg-sky-50 border-[#0B4EA2] text-[#0B4EA2] font-semibold' : 'bg-white border-slate-300 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setTeacherForm((f) => ({
                                ...f,
                                assigned_class_ids: e.target.checked
                                  ? [...f.assigned_class_ids, c.id]
                                  : f.assigned_class_ids.filter((id) => id !== c.id),
                              }))
                            }
                          />
                          {c.name}
                        </label>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan Tambahan</label>
                <input
                  type="text"
                  value={teacherForm.notes}
                  onChange={(e) => setTeacherForm({ ...teacherForm, notes: e.target.value })}
                  placeholder="mis. Mengajar PAI seluruh kelas 1–6 / Guru PJOK"
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>

              {!editingTeacher && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={teacherForm.auto_create_user}
                      onChange={(e) => setTeacherForm({ ...teacherForm, auto_create_user: e.target.checked })}
                    />
                    Buat Akun Login Aplikasi Otomatis untuk Guru/Tendik ini
                  </label>
                  {teacherForm.auto_create_user && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Username *</label>
                        <input
                          type="text"
                          required={teacherForm.auto_create_user}
                          value={teacherForm.username}
                          onChange={(e) => setTeacherForm({ ...teacherForm, username: e.target.value })}
                          placeholder="huruf kecil tanpa spasi"
                          className="w-full px-3 py-2 text-sm border rounded-lg font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi (min 8 kar.)</label>
                        <input
                          type="password"
                          minLength={8}
                          value={teacherForm.password}
                          onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                          className="w-full px-3 py-2 text-sm border rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {editingTeacher && editingTeacher.user_id && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={teacherForm.sync_to_user}
                    onChange={(e) => setTeacherForm({ ...teacherForm, sync_to_user: e.target.checked })}
                  />
                  Sinkronkan Nama, NIP, Jabatan, dan Status ke Akun Login Terhubung
                </label>
              )}

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={teacherForm.is_active}
                  onChange={(e) => setTeacherForm({ ...teacherForm, is_active: e.target.checked })}
                />
                Status Aktif Bertugas
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTeacherModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">
                  Simpan Data
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject Modal */}
      {showSubjectModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingSubject ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
              </h2>
              <button type="button" onClick={() => setShowSubjectModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSubject} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Mapel *</label>
                <input
                  type="text"
                  required
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                  placeholder="mis. PJOK"
                  className="w-full px-3 py-2 text-sm border rounded-lg font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Mata Pelajaran *</label>
                <input
                  type="text"
                  required
                  value={subjectForm.name}
                  onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kelompok</label>
                <select
                  value={subjectForm.category}
                  onChange={(e) => setSubjectForm({ ...subjectForm, category: e.target.value })}
                  className="w-full px-3 py-2 text-sm border rounded-lg bg-white"
                >
                  <option value="Wajib">Wajib</option>
                  <option value="Muatan Lokal">Muatan Lokal</option>
                  <option value="Kokurikuler">Kokurikuler / P5</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={subjectForm.is_active}
                  onChange={(e) => setSubjectForm({ ...subjectForm, is_active: e.target.checked })}
                />
                Mata Pelajaran Aktif
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowSubjectModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Weekly Subject Schedule Modal */}
      {showWeeklyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Jadwal Mingguan Guru Mata Pelajaran ({assignSemester})
                </h2>
                <p className="text-xs text-slate-500">
                  Ringkasan jadwal mengajar per hari Senin–Sabtu beserta jam pelajaran dan kelas aktif.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup jadwal mingguan"
                onClick={() => setShowWeeklyModal(false)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((dayName) => {
                const dayRows = weeklyByDay[dayName] || [];
                return (
                  <div key={dayName} className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50/50">
                    <div className="px-3 py-2 bg-[#0B4EA2] text-white font-bold flex items-center justify-between">
                      <span>{dayName}</span>
                      <span className="text-[11px] font-normal opacity-90">{dayRows.length} jadwal</span>
                    </div>
                    {dayRows.length === 0 ? (
                      <div className="p-3 text-slate-400 italic">Belum ada jadwal pada hari {dayName}.</div>
                    ) : (
                      <div className="divide-y divide-slate-200 bg-white">
                        {dayRows.map((item) => (
                          <div key={item.id} className="p-2.5 space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900">Kelas {item.class_name}</span>
                              <span className="font-mono text-[11px] text-[#0B4EA2]">
                                {item.time_slot || (item.start_period ? `JP ${item.start_period}-${item.end_period || item.start_period}` : '-')}
                              </span>
                            </div>
                            <div className="font-semibold text-slate-700">{item.subject_name}</div>
                            <div className="text-slate-500">{item.teacher_name}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
