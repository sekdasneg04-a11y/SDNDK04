import React, { useCallback, useEffect, useState } from 'react';
import { DatabaseBackup, Download, RotateCcw, ShieldAlert } from 'lucide-react';
import { apiFetch, downloadFileAuthenticated, formatBytes } from '../api/client';

interface BackupItem {
  id: number;
  file_name: string;
  file_size: number;
  checksum_sha256: string;
  backup_type: string;
  notes: string | null;
  created_by_name: string;
  created_at: string;
}

interface BackupRestoreViewProps {
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const BackupRestoreView: React.FC<BackupRestoreViewProps> = ({ notify }) => {
  const [items, setItems] = useState<BackupItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [notes, setNotes] = useState('');

  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    error?: string;
    manifest?: { app: string; npsn: string; created_at: string; file_count: number };
  } | null>(null);
  const [confirmRestoreModal, setConfirmRestoreModal] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const loadBackups = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: BackupItem[] }>('/api/backups');
      setItems(res.items);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/backups', {
        method: 'POST',
        body: JSON.stringify({ notes }),
      });
      notify('success', res.message);
      setNotes('');
      loadBackups();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const handleSelectRestoreFile = async (file: File | null) => {
    setRestoreFile(file);
    setValidationResult(null);
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await apiFetch<{
        valid: boolean;
        manifest?: { app: string; npsn: string; created_at: string; file_count: number };
      }>('/api/backups/validate', { method: 'POST', body: fd });
      setValidationResult(res);
    } catch (err) {
      setValidationResult({ valid: false, error: (err as Error).message });
    }
  };

  const handleRestore = async () => {
    if (!restoreFile) return;
    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append('file', restoreFile);
      const res = await apiFetch<{ message: string; preRestoreBackupFile?: string }>(
        '/api/backups/restore',
        { method: 'POST', body: fd },
      );
      notify('success', res.message);
      setConfirmRestoreModal(false);
      setRestoreFile(null);
      setValidationResult(null);
      loadBackups();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Backup dan Restore Sistem</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pencadangan penuh seluruh database sekolah (guru, kelas, siswa, absensi wali kelas, absensi guru mapel, pengaturan tanda tangan, template cetak, arsip, dan surat) dalam format JSON terverifikasi.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Create Backup */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <DatabaseBackup className="w-4 h-4 text-[#0B4EA2]" />
            Buat Backup Penuh Sekarang
          </h2>
          <p className="text-xs text-slate-600">
            Menyalin snapshot database permanen sekolah secara utuh beserta seluruh riwayat pertemuan guru mapel, tanda tangan, dan pengaturan cetak.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Backup (Opsional)</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Cadangan akhir semester ganjil"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={handleCreateBackup}
            className="px-4 py-2.5 text-sm font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg cursor-pointer disabled:opacity-60"
          >
            {creating ? 'Membuat Cadangan...' : 'Buat & Simpan Backup'}
          </button>
        </div>

        {/* Restore Backup */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#007D99]" />
            Pulihkan Data (Restore)
          </h2>
          <p className="text-xs text-slate-600">
            Sistem mendukung file cadangan format <strong>.ZIP</strong> (Cloud SQL Backup) maupun <strong>.JSON</strong> dan akan memvalidasi struktur sebelum memulihkan data ke database permanen.
          </p>
          <input
            type="file"
            accept=".zip,.json,application/zip,application/json"
            onChange={(e) => handleSelectRestoreFile(e.target.files?.[0] || null)}
            className="text-xs"
          />

          {validationResult && (
            <div
              className={`p-3 rounded-lg text-xs border ${
                validationResult.valid
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {validationResult.valid && validationResult.manifest ? (
                <div>
                  <div className="font-semibold">File backup valid dan siap dipulihkan.</div>
                  <div className="mt-1 font-mono">
                    {validationResult.manifest.app} (NPSN {validationResult.manifest.npsn}) · {validationResult.manifest.file_count} entri · {validationResult.manifest.created_at}
                  </div>
                </div>
              ) : (
                <div>{validationResult.error}</div>
              )}
            </div>
          )}

          {validationResult?.valid && (
            <button
              type="button"
              onClick={() => setConfirmRestoreModal(true)}
              className="px-4 py-2.5 text-sm font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg cursor-pointer"
            >
              Jalankan Pemulihan Data
            </button>
          )}
        </div>
      </div>

      {/* Backup History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-sm text-slate-900">
          Riwayat File Backup
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat riwayat backup...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Belum ada file backup dibuat.</div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Nama File Backup</th>
                <th className="py-3 px-4">Tipe &amp; Catatan</th>
                <th className="py-3 px-4">Ukuran</th>
                <th className="py-3 px-4">Waktu &amp; Operator</th>
                <th className="py-3 px-4 text-right">Unduh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">{b.file_name}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">
                    <span className="font-semibold uppercase">{b.backup_type}</span>
                    {b.notes ? ` · ${b.notes}` : ''}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums">{formatBytes(b.file_size)}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div className="font-mono">{b.created_at}</div>
                    <div>Oleh: {b.created_by_name}</div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        downloadFileAuthenticated(`/api/backups/${b.id}/download`, b.file_name).catch((e) =>
                          notify('error', (e as Error).message),
                        )
                      }
                      className="px-3 py-1.5 text-xs font-semibold text-[#0B4EA2] border border-slate-300 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh JSON
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Confirm Restore Modal */}
      {confirmRestoreModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-2 text-amber-700 font-bold">
              <ShieldAlert className="w-5 h-5" />
              Konfirmasi Pemulihan Data
            </div>
            <p className="text-sm text-slate-600">
              Data saat ini akan dicadangkan otomatis terlebih dahulu sebelum digantikan dengan isi file backup <strong>{restoreFile?.name}</strong>. Lanjutkan proses restore?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmRestoreModal(false)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">
                Batal
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={handleRestore}
                className="px-4 py-2 text-sm font-semibold bg-amber-600 text-white rounded-lg cursor-pointer"
              >
                {restoring ? 'Memulihkan...' : 'Ya, Pulihkan Data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
