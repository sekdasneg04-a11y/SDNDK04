import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, Eye, Search, Trash2, X } from 'lucide-react';
import { apiFetch, formatDateId } from '../api/client';
import type { AuthUser, SchoolClass, SubjectItem, TeacherStaff } from '../types';
import {
  SUBJECT_MEETING_STATUSES,
  type SubjectMeetingStatus,
  type SubjectRecapResult,
  type SubjectTeacherMeetingRecord,
} from '../utils/subjectTeacherLogic';

interface AttendanceHistoryViewProps {
  user: AuthUser;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AttendanceHistoryView: React.FC<AttendanceHistoryViewProps> = ({ user, notify }) => {
  const canManage =
    user.roleCode === 'admin' ||
    user.permissions.includes('attendance.subject.manage') ||
    user.permissions.includes('attendance.manage');

  const [items, setItems] = useState<SubjectTeacherMeetingRecord[]>([]);
  const [teachers, setTeachers] = useState<TeacherStaff[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState(false);

  const [q, setQ] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState<SubjectMeetingStatus | ''>('');
  const [selectedDetail, setSelectedDetail] = useState<SubjectTeacherMeetingRecord | null>(null);

  useEffect(() => {
    apiFetch<{
      classes: SchoolClass[];
      subjects: SubjectItem[];
      teachers: TeacherStaff[];
    }>('/api/subject-attendance/options')
      .then((res) => {
        setClasses(res.classes);
        setSubjects(res.subjects);
        setTeachers(res.teachers);
      })
      .catch(() => {});
  }, []);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (teacherId) qs.set('teacher_id', teacherId);
      if (subjectId) qs.set('subject_id', subjectId);
      if (classId) qs.set('class_id', classId);
      if (status) qs.set('status', status);
      const res = await apiFetch<SubjectRecapResult>(`/api/subject-teacher-meetings?${qs.toString()}`);
      setItems(res.items || []);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [teacherId, subjectId, classId, status, notify]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const filtered = useMemo(() => {
    const clean = q.trim().toLowerCase();
    if (!clean) return items;
    return items.filter(
      (m) =>
        m.teacherName.toLowerCase().includes(clean) ||
        m.subjectName.toLowerCase().includes(clean) ||
        m.className.toLowerCase().includes(clean) ||
        (m.notes || '').toLowerCase().includes(clean) ||
        (m.substituteTeacherName || '').toLowerCase().includes(clean),
    );
  }, [items, q]);

  const handleDelete = async (m: SubjectTeacherMeetingRecord) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/subject-teacher-meetings/${m.id}`, {
        method: 'DELETE',
      });
      notify('success', res.message);
      if (selectedDetail?.id === m.id) setSelectedDetail(null);
      await loadHistory();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Riwayat &amp; Jejak Audit Pertemuan Absensi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Daftar riwayat seluruh pertemuan guru mata pelajaran beserta jejak perubahan (edit history) untuk pelacakan jangka panjang.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-600">
          Menampilkan <strong className="text-slate-900">{filtered.length}</strong> catatan
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari guru, mapel, kelas, catatan..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>
        <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
          <option value="">Semua Guru</option>
          {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
        </select>
        <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
          <option value="">Semua Mata Pelajaran</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>[{s.code}] {s.name}</option>)}
        </select>
        <select value={classId} onChange={(e) => setClassId(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
          <option value="">Semua Kelas</option>
          {classes.filter((c) => c.is_archived !== 1).map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as SubjectMeetingStatus | '')} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
          <option value="">Semua Status</option>
          {SUBJECT_MEETING_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat riwayat absensi...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Tidak ada riwayat pertemuan yang sesuai.</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                <th className="py-2.5 px-3">Tanggal &amp; Hari</th>
                <th className="py-2.5 px-3">Guru &amp; Mapel</th>
                <th className="py-2.5 px-3 text-center">Kelas / JP</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Terakhir Diperbarui</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3">
                    <div className="font-mono font-semibold text-slate-900">{formatDateId(m.sessionDate)}</div>
                    <div className="text-slate-500">{m.dayName} · {m.startTime}–{m.endTime}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-slate-900">{m.teacherName}</div>
                    <div className="text-[#0B4EA2]">{m.subjectName}</div>
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono">
                    <div className="font-bold text-slate-900">{m.className}</div>
                    <div className="text-[#007D99]">{m.jpCount} JP</div>
                  </td>
                  <td className="py-2.5 px-3 font-semibold">
                    {m.status}
                    {m.substituteTeacherName && (
                      <div className="text-[11px] font-normal text-amber-800">Pengganti: {m.substituteTeacherName}</div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    <div className="flex items-center gap-1 font-mono text-[11px]">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {(m.updatedAt || m.createdAt || '').slice(0, 16).replace('T', ' ')}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {m.updatedByName || m.createdByName || 'Operator'} · {(m.editHistory || []).length} entri audit
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedDetail(m)}
                        title="Lihat Riwayat Audit"
                        className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDelete(m)}
                          title="Hapus Riwayat"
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

      {/* Audit Detail Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Jejak Audit Pertemuan #{selectedDetail.id}</h3>
              <button type="button" onClick={() => setSelectedDetail(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs space-y-1 p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div><strong>Guru:</strong> {selectedDetail.teacherName}</div>
              <div><strong>Mapel:</strong> {selectedDetail.subjectName}</div>
              <div><strong>Tanggal &amp; Kelas:</strong> {formatDateId(selectedDetail.sessionDate)} ({selectedDetail.dayName}) · Kelas {selectedDetail.className} · {selectedDetail.jpCount} JP</div>
              <div><strong>Status:</strong> {selectedDetail.status}</div>
              {selectedDetail.notes && <div><strong>Keterangan:</strong> {selectedDetail.notes}</div>}
            </div>
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-800">Kronologi Perubahan</div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                {(selectedDetail.editHistory || []).map((h, i) => (
                  <div key={i} className="p-3 space-y-0.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#0B4EA2]">{h.action}</span>
                      <span className="font-mono text-[11px] text-slate-400">{h.editedAt.slice(0, 19).replace('T', ' ')}</span>
                    </div>
                    <div className="text-slate-700">{h.summary}</div>
                    <div className="text-[11px] text-slate-500">Pelaksana: {h.editedByName}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
