import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  History,
  MailPlus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiFetch,
  downloadFileAuthenticated,
  fetchPreviewBlobUrl,
  formatDateId,
} from '../api/client';
import type { AuthUser, SchoolSettings } from '../types';

interface IncomingLetter {
  id: number;
  agenda_number: string;
  letter_number: string;
  letter_date: string;
  received_date: string;
  origin: string;
  sender: string;
  subject: string;
  category: string;
  summary: string | null;
  recipient: string | null;
  follow_up_notes: string | null;
  status: string;
  file_name: string | null;
  mime_type: string | null;
}

interface IncomingHistory {
  id: number;
  action: string;
  old_status: string | null;
  new_status: string | null;
  notes: string | null;
  changed_by_name: string;
  changed_at: string;
}

interface IncomingLettersViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const STATUS_OPTIONS = [
  'Baru diterima',
  'Dalam proses',
  'Sudah ditindaklanjuti',
  'Selesai',
  'Diarsipkan',
];

export const IncomingLettersView: React.FC<IncomingLettersViewProps> = ({
  user,
  settings,
  notify,
}) => {
  const canManage = user.roleCode === 'admin' || user.permissions.includes('incoming.manage');
  const canDelete = user.roleCode === 'admin' || user.permissions.includes('incoming.delete');

  const [items, setItems] = useState<IncomingLetter[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<IncomingLetter | null>(null);
  const [scanFile, setScanFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    agenda_number: '',
    letter_number: '',
    letter_date: new Date().toISOString().slice(0, 10),
    received_date: new Date().toISOString().slice(0, 10),
    origin: '',
    sender: '',
    subject: '',
    category: 'Dinas',
    summary: '',
    recipient: 'Kepala Sekolah',
    follow_up_notes: '',
    status: 'Baru diterima',
  });

  const [historyItem, setHistoryItem] = useState<IncomingLetter | null>(null);
  const [historyList, setHistoryList] = useState<IncomingHistory[]>([]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewName, setPreviewName] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<IncomingLetter | null>(null);

  const loadLetters = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (q.trim()) params.set('q', q.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);

      const res = await apiFetch<{ items: IncomingLetter[]; totalPages: number }>(
        `/api/incoming-letters?${params.toString()}`,
      );
      setItems(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter, dateFrom, dateTo, notify]);

  useEffect(() => {
    const t = setTimeout(loadLetters, 200);
    return () => clearTimeout(t);
  }, [loadLetters]);

  const openCreate = async () => {
    setEditing(null);
    setScanFile(null);
    let nextAgenda = '';
    try {
      const res = await apiFetch<{ agenda_number: string }>('/api/incoming-letters/next-agenda');
      nextAgenda = res.agenda_number;
    } catch {
      nextAgenda = '';
    }
    const today = new Date().toISOString().slice(0, 10);
    setForm({
      agenda_number: nextAgenda,
      letter_number: '',
      letter_date: today,
      received_date: today,
      origin: '',
      sender: '',
      subject: '',
      category: 'Dinas',
      summary: '',
      recipient: 'Kepala Sekolah',
      follow_up_notes: '',
      status: 'Baru diterima',
    });
    setShowModal(true);
  };

  const openEdit = (item: IncomingLetter) => {
    setEditing(item);
    setScanFile(null);
    setForm({
      agenda_number: item.agenda_number,
      letter_number: item.letter_number,
      letter_date: item.letter_date,
      received_date: item.received_date,
      origin: item.origin,
      sender: item.sender,
      subject: item.subject,
      category: item.category,
      summary: item.summary || '',
      recipient: item.recipient || '',
      follow_up_notes: item.follow_up_notes || '',
      status: item.status,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (scanFile) fd.append('file', scanFile);

    try {
      if (editing) {
        await apiFetch(`/api/incoming-letters/${editing.id}`, { method: 'PUT', body: fd });
        notify('success', 'Surat masuk berhasil diperbarui.');
      } else {
        await apiFetch('/api/incoming-letters', { method: 'POST', body: fd });
        notify('success', 'Surat masuk berhasil dicatat.');
      }
      setShowModal(false);
      loadLetters();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const openHistory = async (item: IncomingLetter) => {
    try {
      const res = await apiFetch<{ history: IncomingHistory[] }>(`/api/incoming-letters/${item.id}/history`);
      setHistoryList(res.history);
      setHistoryItem(item);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const openScanPreview = async (item: IncomingLetter) => {
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = await fetchPreviewBlobUrl(`/api/incoming-letters/${item.id}/file?preview=1`);
      setPreviewUrl(url);
      setPreviewName(item.file_name || 'Lampiran');
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/incoming-letters/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', 'Surat masuk berhasil dihapus.');
      setDeleteTarget(null);
      loadLetters();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Agenda Surat Masuk</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pencatatan, disposisi, lampiran scan, dan pelacakan tindak lanjut surat yang diterima sekolah.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 text-sm font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak Daftar
          </button>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <MailPlus className="w-4 h-4" />
              Catat Surat Masuk
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Cari no. agenda, no. surat, asal, perihal..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          aria-label="Filter status surat masuk"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="">Semua Status</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Tanggal diterima dari"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <input
          type="date"
          aria-label="Tanggal diterima sampai"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
      </div>

      {/* Print Header */}
      <div className="hidden print:block text-center mb-4">
        <div className="font-bold text-base uppercase">AGENDA SURAT MASUK - {settings.school_name}</div>
        <div className="text-xs">NPSN: {settings.npsn} · {settings.address}</div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat data surat masuk...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Belum ada data surat masuk yang cocok.</div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">No. Agenda &amp; Surat</th>
                <th className="py-3 px-4">Tgl Surat / Diterima</th>
                <th className="py-3 px-4">Asal &amp; Pengirim</th>
                <th className="py-3 px-4">Perihal &amp; Tujuan</th>
                <th className="py-3 px-4">Status</th>
                <th className="no-print py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-mono font-semibold text-slate-900">{item.agenda_number}</div>
                    <div className="text-xs font-mono text-slate-500">{item.letter_number}</div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    <div>Surat: {formatDateId(item.letter_date)}</div>
                    <div className="text-slate-500">Terima: {formatDateId(item.received_date)}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-semibold text-slate-800">{item.origin}</div>
                    <div className="text-slate-500">{item.sender}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="font-medium text-slate-900">{item.subject}</div>
                    <div className="text-slate-500">
                      {item.category} · Tujuan: {item.recipient || '-'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-slate-700">{item.status}</td>
                  <td className="no-print py-3 px-4">
                    <div className="flex items-center justify-end gap-1">
                      {item.file_name && (
                        <>
                          {/\.(pdf|png|jpe?g)$/i.test(item.file_name) && (
                            <button
                              type="button"
                              title="Pratinjau scan"
                              onClick={() => openScanPreview(item)}
                              className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="Unduh lampiran"
                            onClick={() =>
                              downloadFileAuthenticated(`/api/incoming-letters/${item.id}/file`, item.file_name!).catch(
                                (e) => notify('error', (e as Error).message),
                              )
                            }
                            className="p-1.5 text-slate-600 hover:text-[#007D99] rounded cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        title="Riwayat perubahan"
                        onClick={() => openHistory(item)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          title="Edit surat masuk"
                          onClick={() => openEdit(item)}
                          className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          title="Hapus surat masuk"
                          onClick={() => setDeleteTarget(item)}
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

      {totalPages > 1 && (
        <div className="no-print flex justify-between items-center text-sm bg-white border border-slate-200 rounded-xl px-4 py-3">
          <span>Halaman {page} dari {totalPages}</span>
          <div className="flex gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 border rounded disabled:opacity-40">Sebelumnya</button>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 border rounded disabled:opacity-40">Berikutnya</button>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? `Edit Surat Masuk (${editing.agenda_number})` : 'Catat Surat Masuk Baru'}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Agenda</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editing)}
                    value={form.agenda_number}
                    onChange={(e) => setForm({ ...form, agenda_number: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Surat Asal</label>
                  <input
                    type="text"
                    required
                    value={form.letter_number}
                    onChange={(e) => setForm({ ...form, letter_number: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Surat</label>
                  <input
                    type="date"
                    required
                    value={form.letter_date}
                    onChange={(e) => setForm({ ...form, letter_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Diterima</label>
                  <input
                    type="date"
                    required
                    value={form.received_date}
                    onChange={(e) => setForm({ ...form, received_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Asal Surat / Instansi</label>
                  <input
                    type="text"
                    required
                    value={form.origin}
                    onChange={(e) => setForm({ ...form, origin: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Pengirim</label>
                  <input
                    type="text"
                    required
                    value={form.sender}
                    onChange={(e) => setForm({ ...form, sender: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori Surat</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Penerima / Pihak Tujuan</label>
                  <input
                    type="text"
                    value={form.recipient}
                    onChange={(e) => setForm({ ...form, recipient: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Perihal</label>
                  <input
                    type="text"
                    required
                    value={form.subject}
                    onChange={(e) => setForm({ ...form, subject: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Surat</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Ringkasan Isi</label>
                <textarea
                  rows={2}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Tindak Lanjut / Disposisi</label>
                <textarea
                  rows={2}
                  value={form.follow_up_notes}
                  onChange={(e) => setForm({ ...form, follow_up_notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Unggah Scan / Lampiran Surat (PDF/JPG/PNG)
                </label>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                  onChange={(e) => setScanFile(e.target.files?.[0] || null)}
                  className="text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">
                  Simpan Surat Masuk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Riwayat Perubahan: {historyItem.agenda_number}</h3>
              <button type="button" onClick={() => setHistoryItem(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs">
              {historyList.map((h) => (
                <div key={h.id} className="py-2.5">
                  <div className="font-semibold text-slate-800">{h.action}</div>
                  <div className="text-slate-500 mt-0.5">
                    Oleh {h.changed_by_name} · {h.changed_at}
                  </div>
                  {h.notes && <div className="text-slate-600 mt-1">{h.notes}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b flex items-center justify-between">
              <span className="font-semibold text-sm">{previewName}</span>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl('');
                }}
                className="p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-2 flex items-center justify-center overflow-auto">
              {/\.pdf$/i.test(previewName) ? (
                <iframe src={previewUrl} title={previewName} className="w-full h-full bg-white" />
              ) : (
                <img src={previewUrl} alt={previewName} className="max-w-full max-h-full object-contain" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6">
            <h3 className="font-bold text-slate-900">Hapus Surat Masuk</h3>
            <p className="text-sm text-slate-600 mt-2">
              Hapus agenda <strong>{deleteTarget.agenda_number}</strong> ({deleteTarget.subject})?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-sm border rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="button" onClick={confirmDelete} className="px-4 py-2 text-sm font-semibold bg-red-600 text-white rounded-lg cursor-pointer">
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
