import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiFetch } from '../api/client';

interface ActivityLogItem {
  id: number;
  user_name: string;
  role_name: string;
  action: string;
  module: string;
  details: string | null;
  ip_address: string | null;
  created_at: string;
}

export const ActivityLogsView: React.FC = () => {
  const [items, setItems] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (q.trim()) params.set('q', q.trim());
      if (moduleFilter) params.set('module', moduleFilter);

      const res = await apiFetch<{ items: ActivityLogItem[]; totalPages: number }>(
        `/api/users/activity-logs?${params.toString()}`,
      );
      setItems(res.items);
      setTotalPages(res.totalPages);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [page, q, moduleFilter]);

  useEffect(() => {
    const t = setTimeout(loadLogs, 200);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h1 className="text-xl font-bold text-slate-900">Riwayat Aktivitas (Audit Log)</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Catatan permanen aktivitas login, arsip, surat-menyurat, data siswa, absensi, backup, dan perubahan pengaturan.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Cari nama pengguna, aktivitas, atau rincian..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={moduleFilter}
          onChange={(e) => {
            setPage(1);
            setModuleFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">Semua Modul</option>
          <option value="Autentikasi">Autentikasi</option>
          <option value="Manajemen Arsip">Manajemen Arsip</option>
          <option value="Surat Masuk">Surat Masuk</option>
          <option value="Surat Keluar">Surat Keluar</option>
          <option value="Data Siswa">Data Siswa</option>
          <option value="Absensi Siswa">Absensi Siswa</option>
          <option value="Laporan Absensi">Laporan Absensi</option>
          <option value="Manajemen Pengguna">Manajemen Pengguna</option>
          <option value="Backup & Restore">Backup &amp; Restore</option>
          <option value="Pengaturan">Pengaturan</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat riwayat aktivitas...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Belum ada log aktivitas tercatat.</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-3 px-4">Waktu (WIB)</th>
                <th className="py-3 px-4">Pengguna &amp; Role</th>
                <th className="py-3 px-4">Modul</th>
                <th className="py-3 px-4">Aktivitas &amp; Rincian</th>
                <th className="py-3 px-4">Alamat IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {log.created_at}
                  </td>
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-slate-900">{log.user_name}</div>
                    <div className="text-slate-500">{log.role_name}</div>
                  </td>
                  <td className="py-2.5 px-4 font-medium text-[#0B4EA2]">{log.module}</td>
                  <td className="py-2.5 px-4">
                    <div className="text-slate-900 font-medium">{log.action}</div>
                    {log.details && <div className="text-slate-500">{log.details}</div>}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-slate-500">{log.ip_address || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-between items-center text-sm bg-white border border-slate-200 rounded-xl px-4 py-3">
          <span>Halaman {page} dari {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border rounded disabled:opacity-40">Sebelumnya</button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border rounded disabled:opacity-40">Berikutnya</button>
          </div>
        </div>
      )}
    </div>
  );
};
