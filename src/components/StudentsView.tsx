import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Download,
  Edit3,
  FileSpreadsheet,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch, downloadFileAuthenticated } from '../api/client';
import type { AcademicYear, AuthUser, SchoolClass } from '../types';
import { LegerView } from './LegerView';

interface Student {
  id: number;
  nis: string;
  nisn: string | null;
  full_name: string;
  gender: 'L' | 'P';
  birth_place: string | null;
  birth_date: string | null;
  class_id: number | null;
  class_name: string | null;
  academic_year_id: number | null;
  academic_year_name: string | null;
  parent_name: string | null;
  father_name?: string | null;
  mother_name?: string | null;
  guardian_name?: string | null;
  address: string | null;
  parent_phone: string | null;
  status: string;
}

interface ParsedImportRow {
  rowNumber: number;
  nis: string;
  nisn: string;
  full_name: string;
  gender: 'L' | 'P';
  class_name: string;
  will_create_class?: boolean;
  academic_year: string;
  valid: boolean;
  errors: string[];
}

interface StudentsViewProps {
  user: AuthUser;
  initialTab?: 'students' | 'leger';
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({ user, initialTab = 'students', notify }) => {
  const canManage = user.roleCode === 'admin' || user.permissions.includes('students.manage');
  const canDelete = user.roleCode === 'admin' || user.permissions.includes('students.delete');
  const [activeTab, setActiveTab] = useState<'students' | 'leger'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [classId, setClassId] = useState('');
  const [ayId, setAyId] = useState('');
  const [statusFilter, setStatusFilter] = useState('Aktif');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState<'move' | 'promote' | 'graduate'>('promote');
  const [bulkTargetClassId, setBulkTargetClassId] = useState('');

  // Add/Edit Student Modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [form, setForm] = useState({
    nis: '',
    nisn: '',
    full_name: '',
    gender: 'L' as 'L' | 'P',
    birth_place: '',
    birth_date: '',
    class_id: '',
    academic_year_id: '',
    parent_name: '',
    father_name: '',
    mother_name: '',
    guardian_name: '',
    parent_phone: '',
    address: '',
    status: 'Aktif',
  });

  // Excel Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    headerValid: boolean;
    headerError?: string;
    rows: ParsedImportRow[];
    validCount: number;
    errorCount: number;
  } | null>(null);
  const [importParsing, setImportParsing] = useState(false);
  const [importing, setImporting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);

  const loadRefs = useCallback(async () => {
    try {
      const [ayRes, clsRes] = await Promise.all([
        apiFetch<{ academic_years: AcademicYear[] }>('/api/students/academic-years'),
        apiFetch<{ classes: SchoolClass[] }>('/api/students/classes'),
      ]);
      setAcademicYears(ayRes.academic_years);
      setClasses(clsRes.classes);
    } catch {
      // ignore
    }
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (q.trim()) params.set('q', q.trim());
      if (classId) params.set('class_id', classId);
      if (ayId) params.set('academic_year_id', ayId);
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiFetch<{ items: Student[]; total: number; totalPages: number }>(
        `/api/students?${params.toString()}`,
      );
      setStudents(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
      setSelectedIds([]);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [page, q, classId, ayId, statusFilter, notify]);

  useEffect(() => {
    loadRefs();
  }, [loadRefs]);

  useEffect(() => {
    const t = setTimeout(loadStudents, 200);
    return () => clearTimeout(t);
  }, [loadStudents]);

  useEffect(() => {
    if (!showModal || editing) return;
    setForm((prev) => {
      if (prev.academic_year_id && prev.class_id) return prev;
      const activeAy = academicYears.find((a) => a.is_active === 1) ?? academicYears[0];
      const nextAyId = prev.academic_year_id || (activeAy ? String(activeAy.id) : '');
      const matchingClass = classes.find((c) => !nextAyId || String(c.academic_year_id) === nextAyId) ?? classes[0];
      const nextClassId = prev.class_id || (matchingClass ? String(matchingClass.id) : '');
      if (nextAyId === prev.academic_year_id && nextClassId === prev.class_id) return prev;
      return { ...prev, academic_year_id: nextAyId, class_id: nextClassId };
    });
  }, [showModal, editing, academicYears, classes]);

  const openCreate = () => {
    const activeAy = academicYears.find((a) => a.is_active === 1) ?? academicYears[0];
    const defaultClass = classes.find((c) => !activeAy || c.academic_year_id === activeAy.id) ?? classes[0];
    setEditing(null);
    setForm({
      nis: '',
      nisn: '',
      full_name: '',
      gender: 'L',
      birth_place: '',
      birth_date: '',
      class_id: defaultClass ? String(defaultClass.id) : '',
      academic_year_id: activeAy ? String(activeAy.id) : '',
      parent_name: '',
      father_name: '',
      mother_name: '',
      guardian_name: '',
      parent_phone: '',
      address: '',
      status: 'Aktif',
    });
    setShowModal(true);
  };

  const openEdit = (stu: Student) => {
    setEditing(stu);
    setForm({
      nis: stu.nis,
      nisn: stu.nisn || '',
      full_name: stu.full_name,
      gender: stu.gender,
      birth_place: stu.birth_place || '',
      birth_date: stu.birth_date || '',
      class_id: stu.class_id ? String(stu.class_id) : '',
      academic_year_id: stu.academic_year_id ? String(stu.academic_year_id) : '',
      parent_name: stu.parent_name || '',
      father_name: stu.father_name || '',
      mother_name: stu.mother_name || '',
      guardian_name: stu.guardian_name || '',
      parent_phone: stu.parent_phone || '',
      address: stu.address || '',
      status: stu.status,
    });
    setShowModal(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        class_id: form.class_id ? Number(form.class_id) : null,
        academic_year_id: form.academic_year_id ? Number(form.academic_year_id) : null,
      };
      if (editing) {
        await apiFetch(`/api/students/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        notify('success', 'Data siswa berhasil diperbarui.');
      } else {
        await apiFetch('/api/students', { method: 'POST', body: JSON.stringify(payload) });
        notify('success', 'Data siswa berhasil ditambahkan.');
      }
      setShowModal(false);
      loadStudents();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleBulkAction = async () => {
    if (selectedIds.length === 0) return;
    if (bulkAction !== 'graduate' && !bulkTargetClassId) {
      notify('error', 'Pilih kelas tujuan terlebih dahulu.');
      return;
    }
    try {
      const res = await apiFetch<{ message: string }>('/api/students/bulk-action', {
        method: 'POST',
        body: JSON.stringify({
          student_ids: selectedIds,
          action_type: bulkAction,
          target_class_id: bulkTargetClassId ? Number(bulkTargetClassId) : null,
        }),
      });
      notify('success', res.message);
      loadStudents();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleImportFileSelect = async (file: File | null) => {
    if (!file) return;
    setImportParsing(true);
    setImportPreview(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{
        headerValid: boolean;
        headerError?: string;
        rows: ParsedImportRow[];
        validCount: number;
        errorCount: number;
      }>('/api/students/import-preview', { method: 'POST', body: fd });
      setImportPreview(res);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setImportParsing(false);
    }
  };

  const handleImportCommit = async () => {
    if (!importPreview) return;
    const validRows = importPreview.rows.filter((r) => r.valid);
    if (validRows.length === 0) {
      notify('error', 'Tidak ada baris valid yang dapat disimpan.');
      return;
    }
    setImporting(true);
    try {
      const res = await apiFetch<{ inserted: number; failedCount: number; message: string }>(
        '/api/students/import-commit',
        {
          method: 'POST',
          body: JSON.stringify({ rows: validRows }),
        },
      );
      notify('success', `${res.message} Baris bermasalah/dilewati: ${res.failedCount + importPreview.errorCount}.`);
      setShowImportModal(false);
      setImportPreview(null);
      await Promise.all([loadRefs(), loadStudents()]);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/students/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', 'Data siswa berhasil dihapus.');
      setDeleteTarget(null);
      loadStudents();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-view Tabs (no sidebar changes) */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 inline-flex gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('students')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            activeTab === 'students' ? 'bg-[#0B4EA2] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Data Pokok Siswa
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('leger')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            activeTab === 'leger' ? 'bg-[#0B4EA2] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Leger Nilai Rapor
        </button>
      </div>

      {activeTab === 'leger' ? (
        <LegerView user={user} notify={notify} />
      ) : (
        <>
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Master Data Siswa</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Sumber data peserta didik terintegrasi untuk kelas, absensi harian/bulanan, dan laporan resmi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFileAuthenticated('/api/students/import-template', 'template_impor_siswa_sddk04.xlsx').catch(
                (e) => notify('error', (e as Error).message),
              )
            }
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Template Excel
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFileAuthenticated(
                `/api/students/export-excel?class_id=${classId}&academic_year_id=${ayId}&status=${statusFilter}`,
                'data_siswa_sddk04.xlsx',
              ).catch((e) => notify('error', (e as Error).message))
            }
            className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => {
                  setImportPreview(null);
                  setShowImportModal(true);
                }}
                className="px-3 py-2 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Excel
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Tambah Siswa
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Cari nama siswa, NIS, NISN, atau kelas..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          aria-label="Filter tahun ajaran"
          value={ayId}
          onChange={(e) => {
            setPage(1);
            setAyId(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">Semua Tahun Ajaran</option>
          {academicYears.map((ay) => (
            <option key={ay.id} value={ay.id}>
              TA {ay.name} {ay.is_active ? '(Aktif)' : ''}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter kelas"
          value={classId}
          onChange={(e) => {
            setPage(1);
            setClassId(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">Semua Kelas</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              Kelas {c.name} ({c.academic_year_name})
            </option>
          ))}
        </select>
        <select
          aria-label="Filter status siswa"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">Semua Status</option>
          <option value="Aktif">Aktif</option>
          <option value="Pindah">Pindah</option>
          <option value="Lulus">Lulus</option>
          <option value="Nonaktif">Nonaktif</option>
        </select>
      </div>

      {/* Bulk Action Bar */}
      {canManage && selectedIds.length > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 text-sm">
          <span className="font-semibold text-[#0B4EA2]">{selectedIds.length} siswa dipilih</span>
          <select
            value={bulkAction}
            onChange={(e) => setBulkAction(e.target.value as 'move' | 'promote' | 'graduate')}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
          >
            <option value="promote">Naik Kelas ke</option>
            <option value="move">Pindah Kelas ke</option>
            <option value="graduate">Luluskan Siswa</option>
          </select>
          {bulkAction !== 'graduate' && (
            <select
              value={bulkTargetClassId}
              onChange={(e) => setBulkTargetClassId(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
            >
              <option value="">-- Pilih Kelas Tujuan --</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  Kelas {c.name} ({c.academic_year_name})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleBulkAction}
            className="px-3 py-1.5 text-xs font-semibold bg-[#0B4EA2] text-white rounded flex items-center gap-1 cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            Terapkan
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data siswa...</div>
        ) : students.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Belum ada data siswa yang cocok.</div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                {canManage && (
                  <th className="py-3 px-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua siswa di halaman ini"
                      checked={selectedIds.length === students.length && students.length > 0}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? students.map((s) => s.id) : [])
                      }
                    />
                  </th>
                )}
                <th className="py-3 px-4">NIS / NISN</th>
                <th className="py-3 px-4">Nama Lengkap</th>
                <th className="py-3 px-4">L/P</th>
                <th className="py-3 px-4">Kelas</th>
                <th className="py-3 px-4">Orang Tua / Wali</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  {canManage && (
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id),
                          )
                        }
                      />
                    </td>
                  )}
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">
                    <div className="font-semibold text-slate-900">{s.nis}</div>
                    <div className="text-slate-500">{s.nisn || '-'}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{s.full_name}</div>
                    <div className="text-xs text-slate-500">
                      {s.birth_place || '-'} {s.birth_date ? `, ${s.birth_date}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono">{s.gender}</td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-semibold text-slate-800">{s.class_name || '-'}</div>
                    <div className="text-slate-400">{s.academic_year_name || '-'}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">
                    <div>{s.parent_name || s.father_name || s.mother_name || s.guardian_name || '-'}</div>
                    {(s.father_name || s.mother_name) && (
                      <div className="text-[11px] text-slate-500">
                        {[s.father_name ? `Ayah: ${s.father_name}` : '', s.mother_name ? `Ibu: ${s.mother_name}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    <div className="font-mono text-slate-500">{s.parent_phone || '-'}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-slate-700">{s.status}</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {canManage && (
                        <button
                          type="button"
                          title="Edit siswa"
                          onClick={() => openEdit(s)}
                          className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          title="Hapus siswa"
                          onClick={() => setDeleteTarget(s)}
                          className="p-1.5 text-slate-600 hover:text-red-600 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600">
        <span>Total: <strong className="font-mono">{total}</strong> siswa</span>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border rounded disabled:opacity-40">Sebelumnya</button>
            <span>Hal {page}/{totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border rounded disabled:opacity-40">Berikutnya</button>
          </div>
        )}
      </div>

      {/* Add/Edit Student Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStudent} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="student-nis" className="block text-xs font-semibold text-slate-700 mb-1">NIS *</label>
                  <input id="student-nis" type="text" required value={form.nis} onChange={(e) => setForm({ ...form, nis: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg font-mono" />
                </div>
                <div>
                  <label htmlFor="student-nisn" className="block text-xs font-semibold text-slate-700 mb-1">NISN (10 digit)</label>
                  <input id="student-nisn" type="text" value={form.nisn} onChange={(e) => setForm({ ...form, nisn: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg font-mono" />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="student-full-name" className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                  <input id="student-full-name" type="text" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label htmlFor="student-gender" className="block text-xs font-semibold text-slate-700 mb-1">Jenis Kelamin</label>
                  <select id="student-gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'L' | 'P' })} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="student-status" className="block text-xs font-semibold text-slate-700 mb-1">Status Siswa</label>
                  <select id="student-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                    <option value="Aktif">Aktif</option>
                    <option value="Pindah">Pindah</option>
                    <option value="Lulus">Lulus</option>
                    <option value="Nonaktif">Nonaktif</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="student-birth-place" className="block text-xs font-semibold text-slate-700 mb-1">Tempat Lahir</label>
                  <input id="student-birth-place" type="text" value={form.birth_place} onChange={(e) => setForm({ ...form, birth_place: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label htmlFor="student-birth-date" className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Lahir</label>
                  <input id="student-birth-date" type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label htmlFor="student-academic-year" className="block text-xs font-semibold text-slate-700 mb-1">Tahun Ajaran</label>
                  <select id="student-academic-year" value={form.academic_year_id} onChange={(e) => setForm({ ...form, academic_year_id: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                    <option value="">-- Pilih Tahun Ajaran --</option>
                    {academicYears.map((ay) => (
                      <option key={ay.id} value={ay.id}>{ay.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="student-class" className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
                  <select id="student-class" value={form.class_id} onChange={(e) => setForm({ ...form, class_id: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                    <option value="">-- Pilih Kelas --</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>Kelas {c.name} ({c.academic_year_name})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="student-parent-name" className="block text-xs font-semibold text-slate-700 mb-1">Nama Orang Tua / Wali (Utama)</label>
                  <input id="student-parent-name" type="text" value={form.parent_name} onChange={(e) => setForm({ ...form, parent_name: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label htmlFor="student-parent-phone" className="block text-xs font-semibold text-slate-700 mb-1">No. HP Orang Tua / Wali</label>
                  <input id="student-parent-phone" type="text" value={form.parent_phone} onChange={(e) => setForm({ ...form, parent_phone: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg font-mono" />
                </div>
                <div>
                  <label htmlFor="student-father-name" className="block text-xs font-semibold text-slate-700 mb-1">Nama Ayah Kandung</label>
                  <input id="student-father-name" type="text" value={form.father_name} onChange={(e) => setForm({ ...form, father_name: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div>
                  <label htmlFor="student-mother-name" className="block text-xs font-semibold text-slate-700 mb-1">Nama Ibu Kandung</label>
                  <input id="student-mother-name" type="text" value={form.mother_name} onChange={(e) => setForm({ ...form, mother_name: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="student-guardian-name" className="block text-xs font-semibold text-slate-700 mb-1">Nama Wali Murid (jika berbeda)</label>
                  <input id="student-guardian-name" type="text" value={form.guardian_name} onChange={(e) => setForm({ ...form, guardian_name: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
                </div>
              </div>
              <div>
                <label htmlFor="student-address" className="block text-xs font-semibold text-slate-700 mb-1">Alamat</label>
                <textarea id="student-address" rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">Simpan Data Siswa</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Excel Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Import Data Siswa dari Excel</h2>
              <button type="button" onClick={() => setShowImportModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Unggah file Excel (.xlsx) sesuai template. Sistem akan memeriksa kelengkapan kolom, format NIS/NISN, mencegah data ganda, serta membuat kelas baru secara otomatis bila belum terdaftar.
            </p>
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                e.target.value = '';
                handleImportFileSelect(file);
              }}
              className="text-sm"
            />
            {importParsing && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                Sedang memeriksa dan memvalidasi file Excel...
              </div>
            )}

            {importPreview && (
              <div className="space-y-3">
                {!importPreview.headerValid ? (
                  <div className="p-3 bg-red-50 border border-red-200 text-sm text-red-700 rounded-lg">
                    {importPreview.headerError}
                  </div>
                ) : (
                  <>
                    <div className="flex gap-4 text-xs font-semibold">
                      <span className="text-emerald-700">Baris Valid: {importPreview.validCount}</span>
                      <span className="text-red-600">Baris Bermasalah: {importPreview.errorCount}</span>
                    </div>
                    <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b">
                            <th className="py-2 px-3">Baris</th>
                            <th className="py-2 px-3">NIS</th>
                            <th className="py-2 px-3">Nama</th>
                            <th className="py-2 px-3">Kelas</th>
                            <th className="py-2 px-3">Validasi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {importPreview.rows.map((r) => (
                            <tr key={r.rowNumber} className={r.valid ? '' : 'bg-red-50/50'}>
                              <td className="py-2 px-3 font-mono">{r.rowNumber}</td>
                              <td className="py-2 px-3 font-mono">{r.nis}</td>
                              <td className="py-2 px-3">{r.full_name}</td>
                              <td className="py-2 px-3">{r.class_name || '-'}</td>
                              <td className="py-2 px-3">
                                {r.valid ? (
                                  <span className="text-emerald-700 font-semibold">
                                    {r.will_create_class
                                      ? `Siap disimpan (Kelas ${r.class_name} dibuat otomatis)`
                                      : 'Siap disimpan'}
                                  </span>
                                ) : (
                                  <span className="text-red-600">{r.errors.join(' ')}</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowImportModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">
                Tutup
              </button>
              {importPreview?.headerValid && importPreview.validCount > 0 && (
                <button
                  type="button"
                  disabled={importing}
                  onClick={handleImportCommit}
                  className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer"
                >
                  {importing ? 'Menyimpan...' : `Simpan ${importPreview.validCount} Baris Valid`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6">
            <h3 className="font-bold text-slate-900">Hapus Data Siswa</h3>
            <p className="text-sm text-slate-600 mt-2">
              Hapus <strong>{deleteTarget.full_name}</strong> (NIS: {deleteTarget.nis})?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">Batal</button>
              <button type="button" onClick={confirmDelete} className="px-4 py-2 text-sm font-semibold bg-red-600 text-white rounded-lg cursor-pointer">Hapus</button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
