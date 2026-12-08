import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  FileText,
  FolderPlus,
  Grid,
  List,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  apiFetch,
  downloadFileAuthenticated,
  fetchPreviewBlobUrl,
  formatBytes,
  formatDateId,
} from '../api/client';
import type { AuthUser } from '../types';
import { PrivateDraftsPanel } from './PrivateDraftsPanel';

interface ArchiveItem {
  id: number;
  title: string;
  document_number: string | null;
  category_id: number | null;
  category_name: string | null;
  subcategory: string | null;
  document_date: string | null;
  description: string | null;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by_name: string;
  created_at: string;
  tags: string[];
}

interface ArchiveCategory {
  id: number;
  name: string;
  description: string | null;
}

interface ArchivesViewProps {
  user: AuthUser;
  initialTab?: 'school' | 'private';
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ArchivesView: React.FC<ArchivesViewProps> = ({ user, initialTab = 'school', notify }) => {
  const canManage = user.roleCode === 'admin' || user.permissions.includes('archives.manage');
  const canDelete = user.roleCode === 'admin' || user.permissions.includes('archives.delete');
  const [activeTab, setActiveTab] = useState<'school' | 'private'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [categories, setCategories] = useState<ArchiveCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [fileType, setFileType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Upload Modal
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    document_number: '',
    category_id: '',
    subcategory: '',
    document_date: new Date().toISOString().slice(0, 10),
    tags: '',
    description: '',
  });
  const [uploading, setUploading] = useState(false);

  // Edit Modal
  const [editItem, setEditItem] = useState<ArchiveItem | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    document_number: '',
    category_id: '',
    subcategory: '',
    document_date: '',
    tags: '',
    description: '',
  });
  const [replaceFile, setReplaceFile] = useState<File | null>(null);

  // Preview Modal
  const [previewItem, setPreviewItem] = useState<ArchiveItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<ArchiveItem | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      const res = await apiFetch<{ categories: ArchiveCategory[] }>('/api/archives/categories');
      setCategories(res.categories);
    } catch {
      // ignore
    }
  }, []);

  const loadArchives = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
        sort,
      });
      if (q.trim()) params.set('q', q.trim());
      if (categoryId) params.set('category_id', categoryId);
      if (fileType) params.set('file_type', fileType);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);

      const res = await apiFetch<{
        items: ArchiveItem[];
        total: number;
        totalPages: number;
      }>(`/api/archives?${params.toString()}`);
      setItems(res.items);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [page, sort, q, categoryId, fileType, dateFrom, dateTo, notify]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadArchives();
    }, 200);
    return () => clearTimeout(t);
  }, [loadArchives]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploadFiles.length === 0) {
      notify('error', 'Pilih minimal satu file arsip untuk diunggah.');
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      uploadFiles.forEach((f) => fd.append('files', f));
      fd.append('title', uploadForm.title);
      fd.append('document_number', uploadForm.document_number);
      fd.append('category_id', uploadForm.category_id);
      fd.append('subcategory', uploadForm.subcategory);
      fd.append('document_date', uploadForm.document_date);
      fd.append('tags', uploadForm.tags);
      fd.append('description', uploadForm.description);

      const res = await apiFetch<{ message: string }>('/api/archives', {
        method: 'POST',
        body: fd,
      });
      notify('success', res.message);
      setShowUploadModal(false);
      setUploadFiles([]);
      setUploadForm({
        title: '',
        document_number: '',
        category_id: '',
        subcategory: '',
        document_date: new Date().toISOString().slice(0, 10),
        tags: '',
        description: '',
      });
      loadArchives();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (item: ArchiveItem) => {
    setEditItem(item);
    setEditForm({
      title: item.title,
      document_number: item.document_number || '',
      category_id: item.category_id ? String(item.category_id) : '',
      subcategory: item.subcategory || '',
      document_date: item.document_date || '',
      tags: item.tags.join(', '),
      description: item.description || '',
    });
    setReplaceFile(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    try {
      await apiFetch(`/api/archives/${editItem.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      if (replaceFile) {
        const fd = new FormData();
        fd.append('file', replaceFile);
        await apiFetch(`/api/archives/${editItem.id}/replace-file`, {
          method: 'POST',
          body: fd,
        });
      }
      notify('success', 'Data arsip berhasil diperbarui.');
      setEditItem(null);
      loadArchives();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const openPreview = async (item: ArchiveItem) => {
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const url = await fetchPreviewBlobUrl(`/api/archives/${item.id}/file?preview=1`);
      setPreviewUrl(url);
      setPreviewItem(item);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setPreviewItem(null);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/archives/${deleteTarget.id}`, { method: 'DELETE' });
      notify('success', 'Arsip berhasil dihapus.');
      setDeleteTarget(null);
      loadArchives();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const isPreviewable = (fileName: string) => /\.(pdf|png|jpe?g)$/i.test(fileName);

  return (
    <div className="space-y-5">
      {/* Sub-view Tabs (no sidebar changes) */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 inline-flex gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('school')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            activeTab === 'school' ? 'bg-[#0B4EA2] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Arsip Sekolah
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('private')}
          className={`px-4 py-2 text-xs font-semibold rounded-lg cursor-pointer ${
            activeTab === 'private' ? 'bg-[#0B4EA2] text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Draft Pribadi Saya
        </button>
      </div>

      {activeTab === 'private' ? (
        <PrivateDraftsPanel user={user} notify={notify} />
      ) : (
        <>
      {/* Page Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Manajemen Arsip Sekolah</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Penyimpanan dokumen resmi sekolah (SK, edaran, administrasi guru, keuangan, inventaris, dan akreditasi).
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="px-4 py-2.5 bg-[#0B4EA2] hover:bg-[#083D82] text-white text-sm font-semibold rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderPlus className="w-4 h-4" />
            Unggah Arsip Baru
          </button>
        )}
      </div>

      {/* Filters & View Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
              placeholder="Cari judul, nomor dokumen, tag, pengunggah..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B4EA2]/20"
            />
          </div>

          <select
            aria-label="Filter kategori arsip"
            value={categoryId}
            onChange={(e) => {
              setPage(1);
              setCategoryId(e.target.value);
            }}
            className="md:col-span-3 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter jenis file"
            value={fileType}
            onChange={(e) => {
              setPage(1);
              setFileType(e.target.value);
            }}
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Semua Format</option>
            <option value="pdf">PDF</option>
            <option value="image">Gambar (JPG/PNG)</option>
            <option value="word">Word (DOC/DOCX)</option>
            <option value="excel">Excel (XLS/XLSX)</option>
          </select>

          <select
            aria-label="Urutkan arsip"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="newest">Terbaru Diunggah</option>
            <option value="doc_date_desc">Tanggal Dokumen</option>
            <option value="title_asc">Judul (A–Z)</option>
            <option value="oldest">Terlama</option>
          </select>

          <div className="md:col-span-1 flex items-center justify-end gap-1">
            <button
              type="button"
              aria-label="Tampilan Tabel"
              onClick={() => setViewMode('table')}
              className={`p-2 rounded-lg border cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                  : 'bg-white text-slate-600 border-slate-300'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Tampilan Kartu"
              onClick={() => setViewMode('cards')}
              className={`p-2 rounded-lg border cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                  : 'bg-white text-slate-600 border-slate-300'
              }`}
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-1">
          <div className="flex items-center gap-2">
            <label htmlFor="arc-date-from">Dari Tanggal:</label>
            <input
              id="arc-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setPage(1);
                setDateFrom(e.target.value);
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="arc-date-to">Sampai Tanggal:</label>
            <input
              id="arc-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => {
                setPage(1);
                setDateTo(e.target.value);
              }}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md"
            />
          </div>
          {(q || categoryId || fileType || dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                setCategoryId('');
                setFileType('');
                setDateFrom('');
                setDateTo('');
                setPage(1);
              }}
              className="text-[#0B4EA2] hover:underline font-medium cursor-pointer"
            >
              Reset Filter
            </button>
          )}
          <span className="ml-auto font-mono tabular-nums text-slate-500">
            Menampilkan {items.length} dari {total} arsip
          </span>
        </div>
      </div>

      {/* Content List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Memuat data arsip...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-800">Belum ada arsip ditemukan</h3>
          <p className="text-sm text-slate-500 mt-1">
            Unggah dokumen sekolah pertama atau ubah kata kunci pencarian Anda.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="mt-4 px-4 py-2 bg-[#0B4EA2] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Unggah Arsip Sekarang
            </button>
          )}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Judul &amp; Nomor Dokumen</th>
                <th className="py-3 px-4">Kategori</th>
                <th className="py-3 px-4">Tanggal Dokumen</th>
                <th className="py-3 px-4">Berkas</th>
                <th className="py-3 px-4">Pengunggah</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{item.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      <span className="font-mono">{item.document_number || 'Tanpa Nomor'}</span>
                      {item.tags.length > 0 && ` · Tag: ${item.tags.join(', ')}`}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">
                    <div>{item.category_name || 'Umum'}</div>
                    {item.subcategory && <div className="text-slate-400">{item.subcategory}</div>}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatDateId(item.document_date || item.created_at.slice(0, 10))}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <div className="truncate max-w-[180px]" title={item.file_name}>
                      {item.file_name}
                    </div>
                    <div className="text-slate-400 font-mono tabular-nums">{formatBytes(item.file_size)}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{item.uploaded_by_name}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      {isPreviewable(item.file_name) && (
                        <button
                          type="button"
                          title="Pratinjau dokumen"
                          aria-label={`Pratinjau ${item.title}`}
                          onClick={() => openPreview(item)}
                          className="p-1.5 text-slate-600 hover:text-[#0B4EA2] hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Unduh dokumen"
                        aria-label={`Unduh ${item.title}`}
                        onClick={() =>
                          downloadFileAuthenticated(`/api/archives/${item.id}/file`, item.file_name).catch((err) =>
                            notify('error', (err as Error).message),
                          )
                        }
                        className="p-1.5 text-slate-600 hover:text-[#007D99] hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          title="Ubah arsip"
                          aria-label={`Ubah ${item.title}`}
                          onClick={() => openEdit(item)}
                          className="p-1.5 text-slate-600 hover:text-[#0B4EA2] hover:bg-slate-100 rounded-md cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          title="Hapus arsip"
                          aria-label={`Hapus ${item.title}`}
                          onClick={() => setDeleteTarget(item)}
                          className="p-1.5 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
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
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div key={item.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
              <div>
                <div className="text-xs text-slate-500">
                  {item.category_name || 'Umum'} · {formatDateId(item.document_date || item.created_at.slice(0, 10))}
                </div>
                <h3 className="font-bold text-slate-900 mt-1">{item.title}</h3>
                <div className="text-xs font-mono text-slate-500 mt-1">
                  No: {item.document_number || '-'}
                </div>
                {item.description && (
                  <p className="text-xs text-slate-600 mt-2 line-clamp-2">{item.description}</p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500 truncate max-w-[140px]">
                  {item.file_name} ({formatBytes(item.file_size)})
                </span>
                <div className="flex items-center gap-1">
                  {isPreviewable(item.file_name) && (
                    <button
                      type="button"
                      onClick={() => openPreview(item)}
                      className="px-2 py-1 text-[#0B4EA2] hover:bg-slate-100 rounded cursor-pointer"
                    >
                      Pratinjau
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      downloadFileAuthenticated(`/api/archives/${item.id}/file`, item.file_name).catch((err) =>
                        notify('error', (err as Error).message),
                      )
                    }
                    className="px-2 py-1 text-[#007D99] hover:bg-slate-100 rounded cursor-pointer"
                  >
                    Unduh
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3 text-sm">
          <span className="text-slate-600">
            Halaman <span className="font-mono font-semibold">{page}</span> dari{' '}
            <span className="font-mono font-semibold">{totalPages}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 border border-slate-300 rounded-lg disabled:opacity-40 cursor-pointer"
            >
              Berikutnya
            </button>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Unggah Arsip Dokumen Sekolah</h2>
              <button type="button" onClick={() => setShowUploadModal(false)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = Array.from(e.dataTransfer.files);
                  if (dropped.length > 0) setUploadFiles((prev) => [...prev, ...dropped]);
                }}
                className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                  dragActive ? 'border-[#0B4EA2] bg-sky-50' : 'border-slate-300 bg-slate-50/70'
                }`}
              >
                <UploadCloud className="w-8 h-8 text-[#0B4EA2] mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-800">
                  Seret dan lepas file ke sini, atau klik untuk memilih berkas
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Format: PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, PNG (maks. 10 MB per file, mendukung multi-file)
                </p>
                <input
                  id="archive-file-input"
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const selected = Array.from(e.target.files || []);
                    if (selected.length > 0) setUploadFiles((prev) => [...prev, ...selected]);
                  }}
                  className="mt-3 text-xs"
                />
                {uploadFiles.length > 0 && (
                  <div className="mt-3 text-left space-y-1">
                    {uploadFiles.map((f, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs bg-white px-3 py-1.5 rounded border border-slate-200">
                        <span>{f.name} ({formatBytes(f.size)})</span>
                        <button
                          type="button"
                          onClick={() => setUploadFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-red-600 hover:underline cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Arsip</label>
                  <input
                    type="text"
                    required={uploadFiles.length <= 1}
                    value={uploadForm.title}
                    onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
                    placeholder="Contoh: SK Pembagian Tugas Mengajar 2026"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Dokumen</label>
                  <input
                    type="text"
                    value={uploadForm.document_number}
                    onChange={(e) => setUploadForm({ ...uploadForm, document_number: e.target.value })}
                    placeholder="Contoh: 042/SK/2026"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={uploadForm.category_id}
                    onChange={(e) => setUploadForm({ ...uploadForm, category_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Pilih Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subkategori</label>
                  <input
                    type="text"
                    value={uploadForm.subcategory}
                    onChange={(e) => setUploadForm({ ...uploadForm, subcategory: e.target.value })}
                    placeholder="Opsional"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Dokumen</label>
                  <input
                    type="date"
                    value={uploadForm.document_date}
                    onChange={(e) => setUploadForm({ ...uploadForm, document_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tag (pisahkan dengan koma)</label>
                  <input
                    type="text"
                    value={uploadForm.tags}
                    onChange={(e) => setUploadForm({ ...uploadForm, tags: e.target.value })}
                    placeholder="kurikulum, sk, 2026"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <textarea
                  rows={2}
                  value={uploadForm.description}
                  onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg disabled:opacity-60 cursor-pointer"
                >
                  {uploading ? 'Mengunggah...' : 'Simpan Arsip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Ubah Informasi Arsip</h2>
              <button type="button" onClick={() => setEditItem(null)} className="p-1 text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Arsip</label>
                <input
                  type="text"
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Dokumen</label>
                  <input
                    type="text"
                    value={editForm.document_number}
                    onChange={(e) => setEditForm({ ...editForm, document_number: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
                  <select
                    value={editForm.category_id}
                    onChange={(e) => setEditForm({ ...editForm, category_id: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Tanpa Kategori</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subkategori</label>
                  <input
                    type="text"
                    value={editForm.subcategory}
                    onChange={(e) => setEditForm({ ...editForm, subcategory: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Dokumen</label>
                  <input
                    type="date"
                    value={editForm.document_date}
                    onChange={(e) => setEditForm({ ...editForm, document_date: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tag</label>
                <input
                  type="text"
                  value={editForm.tags}
                  onChange={(e) => setEditForm({ ...editForm, tags: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Keterangan</label>
                <textarea
                  rows={2}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="pt-2 border-t border-slate-200">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  <RefreshCw className="w-3.5 h-3.5 inline mr-1" />
                  Ganti File Dokumen (Opsional — saat ini: {editItem.file_name})
                </label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                  onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                  className="text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditItem(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">
                  Batal
                </button>
                <button type="submit" className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer">
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && previewUrl && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">{previewItem.title}</h3>
                <p className="text-xs text-slate-500">{previewItem.file_name}</p>
              </div>
              <button type="button" onClick={closePreview} className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 bg-slate-100 p-2 overflow-auto flex items-center justify-center">
              {/\.pdf$/i.test(previewItem.file_name) ? (
                <iframe src={previewUrl} title={previewItem.title} className="w-full h-full bg-white rounded" />
              ) : (
                <img src={previewUrl} alt={previewItem.title} className="max-w-full max-h-full object-contain rounded" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6">
            <h3 className="text-base font-bold text-slate-900">Konfirmasi Hapus Arsip</h3>
            <p className="text-sm text-slate-600 mt-2">
              Apakah Anda yakin ingin menghapus arsip <strong>{deleteTarget.title}</strong>? File fisik juga akan dihapus permanen.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">
                Batal
              </button>
              <button type="button" onClick={confirmDelete} className="px-4 py-2 text-sm font-semibold bg-red-600 text-white rounded-lg cursor-pointer">
                Ya, Hapus Arsip
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
