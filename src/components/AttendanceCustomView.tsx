import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Download, Edit3, Plus, Printer, Save, Trash2, Users, X } from 'lucide-react';
import { apiFetch, downloadFileAuthenticated, formatDateId } from '../api/client';
import type {
  AcademicYear,
  AuthUser,
  CustomAttendanceColumn,
  CustomAttendanceSheet,
  CustomAttendanceTemplate,
  Letterhead,
  SchoolClass,
} from '../types';

interface AttendanceCustomViewProps {
  user: AuthUser;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface SourceStudent {
  id: number;
  nis: string;
  nisn: string | null;
  full_name: string;
  gender: 'L' | 'P';
  class_id: number | null;
  class_name: string | null;
}

const DEFAULT_COLUMNS: CustomAttendanceColumn[] = [
  { key: 'full_name', label: 'Nama Peserta', widthPercent: 30, align: 'left', sourceField: 'full_name' },
  { key: 'nis', label: 'NIS / NISN', widthPercent: 18, align: 'center', sourceField: 'nis' },
  { key: 'class_name', label: 'Kelas', widthPercent: 12, align: 'center', sourceField: 'class_name' },
  { key: 'status', label: 'Kehadiran', widthPercent: 15, align: 'center', sourceField: 'status' },
  { key: 'signature', label: 'Tanda Tangan', widthPercent: 25, align: 'center', sourceField: 'signature' },
];

export const AttendanceCustomView: React.FC<AttendanceCustomViewProps> = ({ user, notify }) => {
  const canManage =
    user.roleCode === 'admin' ||
    user.permissions.includes('attendance.custom.manage') ||
    user.permissions.includes('attendance.manage');
  const todayISO = new Date().toISOString().slice(0, 10);

  const [templates, setTemplates] = useState<CustomAttendanceTemplate[]>([]);
  const [sheets, setSheets] = useState<CustomAttendanceSheet[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [letterheads, setLetterheads] = useState<Letterhead[]>([]);
  const [loading, setLoading] = useState(true);

  const [mode, setMode] = useState<'list' | 'builder'>('list');
  const [editingId, setEditingId] = useState<number | null>(null);

  const [form, setForm] = useState({
    template_id: '' as string,
    title: '',
    activity_type: 'Ujian',
    activity_date: todayISO,
    location: 'Ruang Kelas',
    subject_name: '',
    examiner_name: '',
    academic_year_id: '',
    semester: 'Ganjil',
    class_ids: [] as number[],
    entry_mode: 'auto' as 'auto' | 'manual',
    use_letterhead: true,
    letterhead_id: '' as string,
    paper_size: 'F4' as 'F4' | 'A4',
    orientation: 'landscape' as 'landscape' | 'portrait',
    start_time: '07:30',
    end_time: '09:30',
    show_signature_column: true,
    notes: '',
  });
  const [columns, setColumns] = useState<CustomAttendanceColumn[]>(DEFAULT_COLUMNS);
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [saving, setSaving] = useState(false);

  const [showTplModal, setShowTplModal] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, sheetRes, clsRes, ayRes, lhRes] = await Promise.all([
        apiFetch<{ items: CustomAttendanceTemplate[] }>('/api/custom-attendance/templates'),
        apiFetch<{ items: CustomAttendanceSheet[] }>('/api/custom-attendance/sheets'),
        apiFetch<{ classes: SchoolClass[] }>('/api/students/classes'),
        apiFetch<{ academic_years: AcademicYear[] }>('/api/students/academic-years'),
        apiFetch<{ items: Letterhead[] }>('/api/master/letterheads').catch(() => ({ items: [] as Letterhead[] })),
      ]);
      setTemplates(tplRes.items);
      setSheets(sheetRes.items);
      setClasses(clsRes.classes);
      setAcademicYears(ayRes.academic_years);
      setLetterheads(lhRes.items || []);
      const activeAy = ayRes.academic_years.find((a) => a.is_active === 1) ?? ayRes.academic_years[0];
      const defLh = (lhRes.items || []).find((l) => l.is_default === 1) ?? (lhRes.items || [])[0];
      if (activeAy && !form.academic_year_id) {
        setForm((prev) => ({
          ...prev,
          academic_year_id: String(activeAy.id),
          semester: activeAy.active_semester,
          letterhead_id: prev.letterhead_id || (defLh ? String(defLh.id) : ''),
        }));
      }
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [notify, form.academic_year_id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const startFromTemplate = (tpl?: CustomAttendanceTemplate) => {
    const activeAy = academicYears.find((a) => a.is_active === 1) ?? academicYears[0];
    const defLh = letterheads.find((l) => l.is_default === 1) ?? letterheads[0];
    setEditingId(null);
    setForm({
      template_id: tpl ? String(tpl.id) : '',
      title: tpl ? `Daftar Hadir ${tpl.name}` : 'Daftar Hadir Kegiatan Sekolah',
      activity_type: tpl?.activity_type || 'Ujian',
      activity_date: todayISO,
      location: 'SDN Duri Kosambi 04 Pagi',
      subject_name: '',
      examiner_name: '',
      academic_year_id: activeAy ? String(activeAy.id) : '',
      semester: activeAy?.active_semester || 'Ganjil',
      class_ids: [],
      entry_mode: 'auto',
      use_letterhead: true,
      letterhead_id: defLh ? String(defLh.id) : '',
      paper_size: 'F4',
      orientation: 'landscape',
      start_time: '07:30',
      end_time: '09:30',
      show_signature_column: true,
      notes: '',
    });
    const nextCols = tpl?.columns?.length ? tpl.columns : DEFAULT_COLUMNS;
    setColumns(nextCols);
    setRows(Array.from({ length: 5 }, () => Object.fromEntries(nextCols.map((c) => [c.key, '']))));
    setMode('builder');
  };

  const openEditSheet = (sheet: CustomAttendanceSheet) => {
    setEditingId(sheet.id);
    setForm({
      template_id: sheet.template_id ? String(sheet.template_id) : '',
      title: sheet.title,
      activity_type: sheet.activity_type,
      activity_date: sheet.activity_date,
      location: sheet.location || '',
      subject_name: sheet.subject_name || '',
      examiner_name: sheet.examiner_name || '',
      academic_year_id: sheet.academic_year_id ? String(sheet.academic_year_id) : '',
      semester: sheet.semester || 'Ganjil',
      class_ids: sheet.class_ids || [],
      entry_mode: sheet.entry_mode || 'auto',
      use_letterhead: sheet.use_letterhead !== 0,
      letterhead_id: sheet.letterhead_id ? String(sheet.letterhead_id) : '',
      paper_size: sheet.paper_size || 'F4',
      orientation: sheet.orientation || 'landscape',
      start_time: sheet.start_time || '',
      end_time: sheet.end_time || '',
      show_signature_column: sheet.show_signature_column !== 0,
      notes: sheet.notes || '',
    });
    setColumns(sheet.columns?.length ? sheet.columns : DEFAULT_COLUMNS);
    setRows(sheet.rows || []);
    setMode('builder');
  };

  const handleImportStudentsFromClasses = async () => {
    if (form.class_ids.length === 0) {
      notify('error', 'Centang minimal satu kelas terlebih dahulu.');
      return;
    }
    try {
      const res = await apiFetch<{ students: SourceStudent[] }>(
        `/api/custom-attendance/students-source?class_ids=${form.class_ids.join(',')}`,
      );
      if (res.students.length === 0) {
        notify('info', 'Tidak ada siswa aktif pada kelas terpilih.');
        return;
      }
      const mapped = res.students.map((s) => {
        const obj: Record<string, string> = {};
        for (const col of columns) {
          if (col.sourceField === 'full_name') obj[col.key] = s.full_name;
          else if (col.sourceField === 'nis') obj[col.key] = s.nis;
          else if (col.sourceField === 'nisn') obj[col.key] = s.nisn || s.nis;
          else if (col.sourceField === 'class_name') obj[col.key] = s.class_name || '-';
          else if (col.sourceField === 'gender') obj[col.key] = s.gender;
          else obj[col.key] = '';
        }
        return obj;
      });
      setRows(mapped);
      notify('success', `${mapped.length} siswa dimasukkan ke daftar hadir.`);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleAddColumn = () => {
    const key = `col_${Date.now().toString().slice(-4)}`;
    const nextCol: CustomAttendanceColumn = {
      key,
      label: 'Kolom Baru',
      widthPercent: 15,
      align: 'left',
      sourceField: 'custom',
    };
    setColumns((prev) => [...prev, nextCol]);
    setRows((prev) => prev.map((r) => ({ ...r, [key]: '' })));
  };

  const handleRemoveColumn = (idx: number) => {
    if (columns.length <= 2) {
      notify('info', 'Minimal 2 kolom pada daftar hadir.');
      return;
    }
    const key = columns[idx].key;
    setColumns((prev) => prev.filter((_, i) => i !== idx));
    setRows((prev) =>
      prev.map((r) => {
        const clone = { ...r };
        delete clone[key];
        return clone;
      }),
    );
  };

  const handleSaveSheet = async () => {
    if (!form.title.trim()) {
      notify('error', 'Judul daftar hadir wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        template_id: form.template_id ? Number(form.template_id) : null,
        academic_year_id: form.academic_year_id ? Number(form.academic_year_id) : null,
        letterhead_id: form.use_letterhead && form.letterhead_id ? Number(form.letterhead_id) : null,
        use_letterhead: form.use_letterhead ? 1 : 0,
        show_signature_column: form.show_signature_column ? 1 : 0,
        columns,
        rows,
      };
      if (editingId) {
        const res = await apiFetch<{ message: string }>(`/api/custom-attendance/sheets/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        notify('success', res.message);
      } else {
        const res = await apiFetch<{ id: number; message: string }>('/api/custom-attendance/sheets', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setEditingId(res.id);
        notify('success', res.message);
      }
      loadAll();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim()) return;
    try {
      const res = await apiFetch<{ message: string }>('/api/custom-attendance/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: tplName.trim(),
          activity_type: form.activity_type,
          description: tplDesc.trim() || null,
          columns,
          default_row_height: 24,
        }),
      });
      notify('success', res.message);
      setShowTplModal(false);
      setTplName('');
      setTplDesc('');
      loadAll();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDeleteSheet = async (sheet: CustomAttendanceSheet) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/custom-attendance/sheets/${sheet.id}`, {
        method: 'DELETE',
      });
      notify('success', res.message);
      loadAll();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDuplicateSheet = async (sheet: CustomAttendanceSheet) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/custom-attendance/sheets/${sheet.id}/duplicate`, {
        method: 'POST',
      });
      notify('success', res.message);
      loadAll();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const exportSheet = (id: number, title: string, fmt: 'pdf' | 'excel') => {
    const ext = fmt === 'pdf' ? 'pdf' : 'xlsx';
    downloadFileAuthenticated(
      `/api/custom-attendance/sheets/${id}/export-${fmt}`,
      `${title.replace(/[^a-z0-9-_]+/gi, '_')}_F4.${ext}`,
    ).catch((e) => notify('error', (e as Error).message));
  };

  if (mode === 'builder') {
    return (
      <div className="space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {editingId ? `Edit Daftar Hadir: ${form.title}` : 'Buat Daftar Hadir Khusus / Ujian'}
            </h1>
            <p className="text-sm text-slate-500">
              Atur kolom dinamis, impor peserta didik lintas kelas, lalu simpan atau ekspor F4 Landscape.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('list')}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white rounded-lg cursor-pointer"
            >
              ← Kembali ke Daftar
            </button>
            <button
              type="button"
              onClick={() => setShowTplModal(true)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Simpan Jadi Template
            </button>
            {editingId && (
              <>
                <button
                  type="button"
                  onClick={() => exportSheet(editingId, form.title, 'pdf')}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-red-700" />
                  PDF F4
                </button>
                <button
                  type="button"
                  onClick={() => exportSheet(editingId, form.title, 'excel')}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  Excel F4
                </button>
              </>
            )}
            {canManage && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveSheet}
                className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Menyimpan...' : 'Simpan Daftar Hadir'}
              </button>
            )}
          </div>
        </div>

        {/* Metadata */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Daftar Hadir *</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Kegiatan</label>
            <select
              value={form.activity_type}
              onChange={(e) => setForm({ ...form, activity_type: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="Ujian">Ujian Sekolah / Sumatif</option>
              <option value="Ujian Praktik">Ujian Praktik</option>
              <option value="Try Out TKA">Try Out / TKA</option>
              <option value="Rapat">Rapat / Koordinasi</option>
              <option value="Kegiatan">Kegiatan Khusus</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Pelaksanaan</label>
            <input
              type="date"
              value={form.activity_date}
              onChange={(e) => setForm({ ...form, activity_date: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi / Ruang</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mata Pelajaran / Materi</label>
            <input
              type="text"
              value={form.subject_name}
              onChange={(e) => setForm({ ...form, subject_name: e.target.value })}
              placeholder="mis. Bahasa Indonesia"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pengawas / Penguji</label>
            <input
              type="text"
              value={form.examiner_name}
              onChange={(e) => setForm({ ...form, examiner_name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Waktu Mulai</label>
            <input
              type="text"
              value={form.start_time}
              onChange={(e) => setForm({ ...form, start_time: e.target.value })}
              placeholder="07:30"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Waktu Selesai</label>
            <input
              type="text"
              value={form.end_time}
              onChange={(e) => setForm({ ...form, end_time: e.target.value })}
              placeholder="09:30"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mode Pengisian</label>
            <select
              value={form.entry_mode}
              onChange={(e) => setForm({ ...form, entry_mode: e.target.value as 'auto' | 'manual' })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="auto">Otomatis (Ambil Data Kelas)</option>
              <option value="manual">Manual (Input Bebas)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ukuran &amp; Orientasi Kertas</label>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                aria-label="Ukuran Kertas Absensi Khusus"
                value={form.paper_size}
                onChange={(e) => setForm({ ...form, paper_size: e.target.value as 'F4' | 'A4' })}
                className="px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="F4">F4 (Folio)</option>
                <option value="A4">A4</option>
              </select>
              <select
                aria-label="Orientasi Kertas Absensi Khusus"
                value={form.orientation}
                onChange={(e) => setForm({ ...form, orientation: e.target.value as 'landscape' | 'portrait' })}
                className="px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </select>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kop Surat Resmi</label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.use_letterhead}
                  onChange={(e) => setForm({ ...form, use_letterhead: e.target.checked })}
                />
                Sertakan Kop Surat
              </label>
              {form.use_letterhead && (
                <select
                  aria-label="Pilih Profil Kop Surat"
                  value={form.letterhead_id}
                  onChange={(e) => setForm({ ...form, letterhead_id: e.target.value })}
                  className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Kop Default Sekolah</option>
                  {letterheads.map((lh) => (
                    <option key={lh.id} value={lh.id}>{lh.name}</option>
                  ))}
                </select>
              )}
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={form.show_signature_column}
                  onChange={(e) => setForm({ ...form, show_signature_column: e.target.checked })}
                />
                Kolom Tanda Tangan
              </label>
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Class Import & Column Config */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-800">
              {form.entry_mode === 'manual' ? 'Mode Manual (Tambah Baris Bebas / Opsional Impor Kelas)' : 'Impor Peserta Didik Berdasarkan Kelas (Mode Otomatis)'}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, class_ids: classes.map((c) => c.id) }))}
                className="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Pilih Semua Kelas
              </button>
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, class_ids: [] }))}
                className="px-2.5 py-1 text-[11px] font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Kosongkan
              </button>
              <button
                type="button"
                onClick={handleImportStudentsFromClasses}
                className="px-3 py-1.5 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                Muat Siswa dari Kelas Terpilih
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {classes.map((c) => {
              const checked = form.class_ids.includes(c.id);
              return (
                <label
                  key={c.id}
                  className={`px-2.5 py-1 rounded border text-xs cursor-pointer flex items-center gap-1.5 ${
                    checked ? 'bg-sky-50 border-[#0B4EA2] text-[#0B4EA2] font-semibold' : 'border-slate-300 text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        class_ids: e.target.checked
                          ? [...prev.class_ids, c.id]
                          : prev.class_ids.filter((id) => id !== c.id),
                      }))
                    }
                  />
                  Kelas {c.name}
                </label>
              );
            })}
          </div>

          {/* Columns */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Susunan Kolom Tabel ({columns.length})</span>
              <button
                type="button"
                onClick={handleAddColumn}
                className="px-2.5 py-1 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                + Tambah Kolom
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {columns.map((col, idx) => (
                <div key={col.key} className="p-2 border border-slate-200 rounded-lg bg-slate-50 flex items-center gap-1.5 text-xs">
                  <input
                    type="text"
                    value={col.label}
                    onChange={(e) =>
                      setColumns((prev) => prev.map((c, i) => (i === idx ? { ...c, label: e.target.value } : c)))
                    }
                    className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white"
                  />
                  <select
                    value={col.sourceField || 'custom'}
                    onChange={(e) =>
                      setColumns((prev) =>
                        prev.map((c, i) =>
                          i === idx ? { ...c, sourceField: e.target.value as CustomAttendanceColumn['sourceField'] } : c,
                        ),
                      )
                    }
                    className="px-1.5 py-1 border border-slate-300 rounded bg-white"
                    title="Sumber Data"
                  >
                    <option value="full_name">Nama</option>
                    <option value="nis">NIS</option>
                    <option value="nisn">NISN</option>
                    <option value="class_name">Kelas</option>
                    <option value="gender">L/P</option>
                    <option value="status">Kehadiran</option>
                    <option value="score">Nilai</option>
                    <option value="signature">TTD</option>
                    <option value="custom">Kustom</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRemoveColumn(idx)}
                    className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Editable Table Rows */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <span className="text-xs font-bold text-slate-800">Isi Baris Daftar Hadir ({rows.length} baris)</span>
            <button
              type="button"
              onClick={() => setRows((prev) => [...prev, Object.fromEntries(columns.map((c) => [c.key, '']))])}
              className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              + Tambah Baris Kosong
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-700">
                  <th className="py-2 px-3 text-center w-10">No</th>
                  {columns.map((col) => (
                    <th key={col.key} className="py-2 px-3 min-w-[110px]">{col.label}</th>
                  ))}
                  <th className="py-2 px-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    <td className="py-1.5 px-3 text-center font-mono text-slate-500">{rIdx + 1}</td>
                    {columns.map((col) => (
                      <td key={col.key} className="py-1 px-2">
                        <input
                          type="text"
                          value={r[col.key] || ''}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((row, idx) => (idx === rIdx ? { ...row, [col.key]: e.target.value } : row)),
                            )
                          }
                          className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                        />
                      </td>
                    ))}
                    <td className="py-1 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== rIdx))}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {showTplModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Simpan Sebagai Template Baru</h3>
                <button type="button" onClick={() => setShowTplModal(false)} className="p-1 text-slate-500 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <form onSubmit={handleSaveAsTemplate} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Template *</label>
                  <input
                    type="text"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="mis. Daftar Hadir Ujian Praktik PJOK"
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi</label>
                  <textarea
                    rows={2}
                    value={tplDesc}
                    onChange={(e) => setTplDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowTplModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">
                    Batal
                  </button>
                  <button type="submit" className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">
                    Simpan Template
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Absensi Khusus &amp; Daftar Hadir Ujian / Kegiatan</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Buat daftar hadir ujian tertulis, ujian praktik, try out TKA, atau rapat sekolah dengan kolom kustom &amp; cetak F4 Landscape.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => startFromTemplate()}
            className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Daftar Hadir Baru
          </button>
        )}
      </div>

      {/* Template Gallery */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="text-sm font-bold text-slate-900">Template Siap Pakai</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {templates.map((tpl) => (
            <div key={tpl.id} className="border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-[#007D99] font-semibold">{tpl.activity_type}</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{tpl.name}</div>
                {tpl.description && <p className="text-xs text-slate-500 mt-1">{tpl.description}</p>}
                <div className="text-[11px] text-slate-400 mt-2">
                  {tpl.columns.length} kolom: {tpl.columns.map((c) => c.label).join(', ')}
                </div>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => startFromTemplate(tpl)}
                  className="w-full py-1.5 text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-[#0B4EA2] border border-sky-200 rounded-lg cursor-pointer"
                >
                  Gunakan Template Ini
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Saved Sheets */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Daftar Hadir Khusus Tersimpan</h2>
          <span className="text-xs font-mono text-slate-500">{sheets.length} dokumen</span>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat daftar hadir...</div>
        ) : sheets.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada daftar hadir khusus tersimpan. Pilih salah satu template di atas untuk memulai.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Judul &amp; Jenis</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Lokasi / Mapel</th>
                <th className="py-3 px-4">Peserta</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sheets.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{s.title}</div>
                    <div className="text-xs text-slate-500">{s.activity_type} · Dibuat: {s.created_by_name}</div>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {formatDateId(s.activity_date)}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div>{s.location || '-'}</div>
                    {s.subject_name && <div className="text-slate-500">{s.subject_name}</div>}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-700">{s.rows?.length || 0} baris</td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        title="Download PDF F4 Landscape"
                        onClick={() => exportSheet(s.id, s.title, 'pdf')}
                        className="p-1.5 text-slate-600 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Download Excel F4 Landscape"
                        onClick={() => exportSheet(s.id, s.title, 'excel')}
                        className="p-1.5 text-slate-600 hover:text-emerald-700 rounded cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            title="Duplikat Daftar Hadir"
                            onClick={() => handleDuplicateSheet(s)}
                            className="p-1.5 text-slate-600 hover:text-[#007D99] rounded cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Edit Daftar Hadir"
                            onClick={() => openEditSheet(s)}
                            className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Hapus"
                            onClick={() => handleDeleteSheet(s)}
                            className="p-1.5 text-slate-600 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
