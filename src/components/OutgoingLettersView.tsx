import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Eye,
  FilePlus2,
  History,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, downloadFileAuthenticated, formatDateId } from '../api/client';
import type { AuthUser, Letterhead, OutgoingLetter, SchoolSettings } from '../types';
import { LetterheadPreview } from './LetterheadPreview';

interface OutgoingLettersViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  onComposeNew: () => void;
  onEditLetter: (letter: OutgoingLetter) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const OUTGOING_STATUSES = [
  'Draft',
  'Menunggu persetujuan',
  'Disetujui',
  'Diterbitkan',
  'Dikirim',
  'Diarsipkan',
];

export const OutgoingLettersView: React.FC<OutgoingLettersViewProps> = ({
  user,
  settings,
  onComposeNew,
  onEditLetter,
  notify,
}) => {
  const canCreate = user.roleCode === 'admin' || user.permissions.includes('outgoing.create');
  const canApprove = user.roleCode === 'admin' || user.permissions.includes('outgoing.approve');
  const canDelete = user.roleCode === 'admin' || user.permissions.includes('outgoing.delete');

  const [items, setItems] = useState<OutgoingLetter[]>([]);
  const [letterheads, setLetterheads] = useState<Letterhead[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryTab, setCategoryTab] = useState<'all' | 'draft' | 'final' | 'sp' | 'table'>('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [previewLetter, setPreviewLetter] = useState<OutgoingLetter | null>(null);
  const [showNumberHistory, setShowNumberHistory] = useState(false);
  const [numberHistory, setNumberHistory] = useState<Array<Record<string, unknown>>>([]);
  const [deleteTarget, setDeleteTarget] = useState<OutgoingLetter | null>(null);

  useEffect(() => {
    apiFetch<{ items: Letterhead[] }>('/api/master/letterheads')
      .then((res) => setLetterheads(res.items || []))
      .catch(() => {});
  }, []);

  const loadLetters = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (q.trim()) params.set('q', q.trim());
      if (categoryTab === 'draft') {
        params.set('status', 'Draft');
      } else if (categoryTab === 'final') {
        params.set('status', 'Diterbitkan');
      } else if (statusFilter) {
        params.set('status', statusFilter);
      }
      if (categoryTab === 'sp') params.set('category', 'sp');
      if (categoryTab === 'table') params.set('category', 'table');
      if (startDate) params.set('start_date', startDate);
      if (endDate) params.set('end_date', endDate);

      const res = await apiFetch<{ items: OutgoingLetter[]; totalPages: number }>(
        `/api/outgoing-letters?${params.toString()}`,
      );
      setItems(res.items);
      setTotalPages(res.totalPages);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter, categoryTab, startDate, endDate, notify]);

  useEffect(() => {
    const t = setTimeout(loadLetters, 200);
    return () => clearTimeout(t);
  }, [loadLetters]);

  const handleCopy = async (item: OutgoingLetter) => {
    try {
      await apiFetch(`/api/outgoing-letters/${item.id}/copy`, { method: 'POST' });
      notify('success', 'Salinan draft surat berhasil dibuat.');
      loadLetters();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleIssue = async (item: OutgoingLetter) => {
    try {
      await apiFetch(`/api/outgoing-letters/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: 'Diterbitkan' }),
      });
      notify('success', 'Surat berhasil disetujui dan diterbitkan.');
      loadLetters();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const openNumberHistory = async () => {
    try {
      const res = await apiFetch<{ history: Array<Record<string, unknown>> }>(
        '/api/outgoing-letters/number-history',
      );
      setNumberHistory(res.history);
      setShowNumberHistory(true);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/outgoing-letters/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', 'Surat keluar berhasil dihapus.');
      setDeleteTarget(null);
      loadLetters();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const previewLetterhead =
    previewLetter && letterheads.length > 0
      ? letterheads.find((l) => l.id === previewLetter.letterhead_id) ||
        letterheads.find((l) => l.is_default === 1) ||
        null
      : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Riwayat &amp; Daftar Surat Keluar</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola draft surat, surat final terbit, surat peringatan siswa (SP), surat bertabel, dan unduh PDF resmi ber-kop sekolah.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openNumberHistory}
            className="px-3.5 py-2 text-sm font-medium border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <History className="w-4 h-4" />
            Riwayat Nomor
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={onComposeNew}
              className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              Buat Surat Baru
            </button>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap gap-1 w-fit">
        {(
          [
            { id: 'all', label: 'Semua Surat' },
            { id: 'draft', label: 'Draft Surat' },
            { id: 'final', label: 'Surat Final (Diterbitkan)' },
            { id: 'sp', label: 'SP Siswa' },
            { id: 'table', label: 'Format Tabel' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setPage(1);
              setCategoryTab(t.id);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
              categoryTab === t.id ? 'bg-[#0B4EA2] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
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
            placeholder="Cari nomor surat, perihal, jenis surat, atau tujuan..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          aria-label="Filter status surat keluar"
          value={statusFilter}
          disabled={categoryTab === 'draft' || categoryTab === 'final'}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white disabled:bg-slate-100"
        >
          <option value="">Semua Status</option>
          {OUTGOING_STATUSES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Dari tanggal surat"
          value={startDate}
          onChange={(e) => {
            setPage(1);
            setStartDate(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
        <input
          type="date"
          aria-label="Sampai tanggal surat"
          value={endDate}
          onChange={(e) => {
            setPage(1);
            setEndDate(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
        />
      </div>

      {/* Table */}
      <div className="no-print bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Memuat daftar surat keluar...</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Belum ada surat keluar sesuai filter. Klik &ldquo;Buat Surat Baru&rdquo; untuk membuat surat ber-kop otomatis.
          </div>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Nomor Surat</th>
                <th className="py-3 px-4">Jenis &amp; Perihal</th>
                <th className="py-3 px-4">Tanggal</th>
                <th className="py-3 px-4">Tujuan</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">
                    {item.letter_number || <span className="text-slate-400 italic">(Belum bernomor)</span>}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{item.subject}</div>
                    <div className="text-xs text-slate-500">
                      {item.letter_type}
                      {item.sp_meta?.level ? ` · ${item.sp_meta.level}` : ''}
                      {item.table_data?.enabled ? ` · Tabel (${item.table_data.rowCount} brs)` : ''}
                      {' · '}Dibuat: {item.created_by_name}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatDateId(item.letter_date)}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{item.recipient_name || '-'}</td>
                  <td className="py-3 px-4 text-xs font-semibold text-slate-800">{item.status}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        title={`Pratinjau ${item.paper_size || 'A4'}`}
                        aria-label={`Pratinjau ${item.subject}`}
                        onClick={() => setPreviewLetter(item)}
                        className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        title="Unduh PDF"
                        aria-label={`Unduh PDF ${item.subject}`}
                        onClick={() =>
                          downloadFileAuthenticated(
                            `/api/outgoing-letters/${item.id}/pdf`,
                            `${item.letter_number || `surat-${item.id}`}.pdf`,
                          ).catch((e) => notify('error', (e as Error).message))
                        }
                        className="p-1.5 text-slate-600 hover:text-[#007D99] rounded cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {canApprove && ['Draft', 'Menunggu persetujuan', 'Disetujui'].includes(item.status) && (
                        <button
                          type="button"
                          title="Setujui & Terbitkan"
                          onClick={() => handleIssue(item)}
                          className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      )}
                      {canCreate && (
                        <>
                          <button
                            type="button"
                            title="Edit surat"
                            onClick={() => onEditLetter(item)}
                            className="p-1.5 text-slate-600 hover:text-[#0B4EA2] rounded cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            title="Buat salinan"
                            onClick={() => handleCopy(item)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
                          >
                            <Copy className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          title="Hapus surat"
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

      {/* Preview & Print Modal */}
      {previewLetter && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-slate-100 rounded-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden print:max-h-none print:bg-white print:rounded-none">
            <div className="no-print px-5 py-3 bg-white border-b border-slate-200 flex items-center justify-between">
              <div className="text-sm font-bold text-slate-900">
                Pratinjau Surat {previewLetter.paper_size || 'A4'} — {previewLetter.letter_number || 'Draft'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Langsung
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFileAuthenticated(
                      `/api/outgoing-letters/${previewLetter.id}/pdf`,
                      `${previewLetter.letter_number || `surat-${previewLetter.id}`}.pdf`,
                    ).catch((e) => notify('error', (e as Error).message))
                  }
                  className="px-3 py-1.5 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
                <button type="button" onClick={() => setPreviewLetter(null)} className="p-1.5 text-slate-500 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 print:p-0">
              <LetterheadPreview letter={previewLetter} settings={settings} letterhead={previewLetterhead} />
            </div>
          </div>
        </div>
      )}

      {/* Number History Modal */}
      {showNumberHistory && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Riwayat Nomor Surat Keluar</h3>
              <button type="button" onClick={() => setShowNumberHistory(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b bg-slate-50 text-slate-600">
                    <th className="py-2 px-3">Nomor Surat</th>
                    <th className="py-2 px-3">Perihal</th>
                    <th className="py-2 px-3">Tanggal</th>
                    <th className="py-2 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {numberHistory.map((h) => (
                    <tr key={String(h.id)}>
                      <td className="py-2 px-3 font-mono font-semibold">{String(h.letter_number)}</td>
                      <td className="py-2 px-3">{String(h.subject)}</td>
                      <td className="py-2 px-3 font-mono">{formatDateId(String(h.letter_date))}</td>
                      <td className="py-2 px-3">{String(h.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6">
            <h3 className="font-bold text-slate-900">Hapus Surat Keluar</h3>
            <p className="text-sm text-slate-600 mt-2">
              Hapus surat <strong>{deleteTarget.subject}</strong> ({deleteTarget.letter_number || 'Draft'})?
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
