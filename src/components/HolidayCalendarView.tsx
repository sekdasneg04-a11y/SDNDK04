import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarOff, ChevronLeft, ChevronRight, Edit3, Plus, Trash2, X } from 'lucide-react';
import { apiFetch, formatDateId } from '../api/client';
import type { AuthUser, SchoolClass, SchoolHoliday } from '../types';

interface HolidayCalendarViewProps {
  user: AuthUser;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export const HolidayCalendarView: React.FC<HolidayCalendarViewProps> = ({ user, notify }) => {
  const canManage = user.roleCode === 'admin' || user.permissions.includes('attendance.manage');

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [holidays, setHolidays] = useState<SchoolHoliday[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<SchoolHoliday | null>(null);
  const [form, setForm] = useState({
    title: '',
    start_date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`,
    end_date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`,
    holiday_type: 'Libur Nasional',
    scope: 'all' as 'all' | 'classes',
    class_ids: [] as number[],
    description: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hRes, cRes] = await Promise.all([
        apiFetch<{ items: SchoolHoliday[] }>(`/api/master/holidays?year=${year}`),
        apiFetch<{ classes: SchoolClass[] }>('/api/students/classes'),
      ]);
      setHolidays(hRes.items);
      setClasses(cRes.classes);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [year, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const calendarCells = useMemo(() => {
    const firstDow = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null; isWeekend: boolean; items: SchoolHoliday[] }> = [];

    for (let i = 0; i < firstDow; i++) {
      cells.push({ day: null, iso: null, isWeekend: false, items: [] });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dow = new Date(year, month - 1, d).getDay();
      const matched = holidays.filter((h) => h.start_date <= iso && h.end_date >= iso);
      cells.push({ day: d, iso, isWeekend: dow === 0 || dow === 6, items: matched });
    }
    return cells;
  }, [year, month, holidays]);

  const openCreate = (presetDate?: string) => {
    const defaultDate = presetDate || `${year}-${String(month).padStart(2, '0')}-01`;
    setEditing(null);
    setForm({
      title: '',
      start_date: defaultDate,
      end_date: defaultDate,
      holiday_type: 'Libur Nasional',
      scope: 'all',
      class_ids: [],
      description: '',
    });
    setShowModal(true);
  };

  const openEdit = (h: SchoolHoliday) => {
    setEditing(h);
    setForm({
      title: h.title,
      start_date: h.start_date,
      end_date: h.end_date,
      holiday_type: h.holiday_type,
      scope: h.scope,
      class_ids: h.class_ids || [],
      description: h.description || '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        const res = await apiFetch<{ message: string }>(`/api/master/holidays/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        notify('success', res.message);
      } else {
        const res = await apiFetch<{ message: string }>('/api/master/holidays', {
          method: 'POST',
          body: JSON.stringify(form),
        });
        notify('success', res.message);
      }
      setShowModal(false);
      loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDelete = async (h: SchoolHoliday) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/master/holidays/${h.id}`, { method: 'DELETE' });
      notify('success', res.message);
      loadData();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const prevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Kalender Libur &amp; Kegiatan Sekolah</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Hari libur yang terdaftar di sini otomatis dikenali pada Absensi Harian, Absensi Mapel, dan perhitungan hari efektif (tidak dihitung Alpha).
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openCreate()}
            className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Hari Libur / Kegiatan
          </button>
        )}
      </div>

      {/* Calendar Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={prevMonth} aria-label="Bulan sebelumnya" className="p-2 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-base font-bold text-slate-900 min-w-[160px] text-center">
              {MONTHS[month - 1]} {year}
            </div>
            <button type="button" onClick={nextMonth} aria-label="Bulan berikutnya" className="p-2 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-4">
            <span>Sabtu &amp; Minggu: Akhir Pekan</span>
            <span className="text-[#0B4EA2] font-semibold">Klik tanggal pada kalender untuk menambah cepat</span>
          </div>
        </div>

        {/* Monthly Grid */}
        <div className="grid grid-cols-7 border-t border-l border-slate-200 rounded-lg overflow-hidden">
          {WEEKDAYS.map((w, idx) => (
            <div
              key={w}
              className={`border-r border-b border-slate-200 py-2 text-center text-xs font-bold ${
                idx === 0 || idx === 6 ? 'bg-slate-100 text-rose-700' : 'bg-slate-50 text-slate-700'
              }`}
            >
              {w}
            </div>
          ))}
          {calendarCells.map((cell, idx) => {
            if (!cell.day || !cell.iso) {
              return <div key={`empty-${idx}`} className="border-r border-b border-slate-200 bg-slate-50/50 min-h-[84px]" />;
            }
            const hasHoliday = cell.items.length > 0;
            return (
              <div
                key={cell.iso}
                onClick={() => canManage && openCreate(cell.iso!)}
                className={`border-r border-b border-slate-200 p-2 min-h-[84px] flex flex-col gap-1 transition-colors ${
                  canManage ? 'cursor-pointer hover:bg-sky-50/40' : ''
                } ${hasHoliday ? 'bg-amber-50/60' : cell.isWeekend ? 'bg-slate-50' : 'bg-white'}`}
              >
                <div className={`text-xs font-mono font-bold ${cell.isWeekend || hasHoliday ? 'text-rose-700' : 'text-slate-700'}`}>
                  {cell.day}
                </div>
                {cell.items.map((item) => (
                  <div
                    key={item.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (canManage) openEdit(item);
                    }}
                    className="text-[11px] leading-tight font-semibold text-[#0B4EA2] bg-white border border-sky-200 rounded px-1.5 py-1 truncate"
                    title={`${item.title} (${item.holiday_type})`}
                  >
                    {item.title}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Chronological List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Daftar Libur &amp; Agenda Tahun {year}</h2>
          <span className="text-xs font-mono text-slate-500">{holidays.length} entri</span>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat kalender libur...</div>
        ) : holidays.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Belum ada hari libur atau kegiatan khusus pada tahun {year}.</div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Judul Libur / Kegiatan</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Cakupan Kelas</th>
                <th className="py-3 px-4">Keterangan</th>
                {canManage && <th className="py-3 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {holidays.map((h) => (
                <tr key={h.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {h.start_date === h.end_date
                      ? formatDateId(h.start_date)
                      : `${formatDateId(h.start_date)} – ${formatDateId(h.end_date)}`}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2">
                    <CalendarOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    {h.title}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{h.holiday_type}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {h.scope === 'all'
                      ? 'Semua Kelas'
                      : `Kelas ${(h.class_ids || []).map((id) => classMap.get(id) || id).join(', ')}`}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{h.description || '-'}</td>
                  {canManage && (
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(h)}
                          className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(h)}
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

      {/* Add/Edit Holiday Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Edit Hari Libur / Kegiatan' : 'Tambah Hari Libur / Kegiatan Sekolah'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Judul / Nama Libur atau Kegiatan *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="mis. Libur Semester Ganjil / Hari Guru Nasional"
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Mulai *</label>
                  <input
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value, end_date: form.end_date < e.target.value ? e.target.value : form.end_date })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Selesai *</label>
                  <input
                    type="date"
                    required
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={form.holiday_type}
                    onChange={(e) => setForm({ ...form, holiday_type: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-lg bg-white"
                  >
                    <option value="Libur Nasional">Libur Nasional</option>
                    <option value="Cuti Bersama">Cuti Bersama</option>
                    <option value="Libur Semester">Libur Semester</option>
                    <option value="Kegiatan Sekolah">Kegiatan Sekolah</option>
                    <option value="Ujian / Khusus">Ujian / Khusus</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cakupan</label>
                  <select
                    value={form.scope}
                    onChange={(e) => setForm({ ...form, scope: e.target.value as 'all' | 'classes' })}
                    className="w-full px-3 py-2 text-sm border rounded-lg bg-white"
                  >
                    <option value="all">Semua Kelas</option>
                    <option value="classes">Kelas Tertentu</option>
                  </select>
                </div>
              </div>

              {form.scope === 'classes' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Kelas</label>
                  <div className="flex flex-wrap gap-2 p-2.5 border border-slate-200 rounded-lg max-h-32 overflow-y-auto">
                    {classes.map((c) => (
                      <label key={c.id} className="flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.class_ids.includes(c.id)}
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
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan (Opsional)</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">
                  Simpan Kalender
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
