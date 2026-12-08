import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, Save, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../api/client';
import type { AuthUser, Letterhead, SchoolSettings } from '../types';
import { LetterheadPreview } from './LetterheadPreview';

interface LetterheadManagerViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const LetterheadManagerView: React.FC<LetterheadManagerViewProps> = ({ user, settings, notify }) => {
  const canManage = user.roleCode === 'admin' || user.permissions.includes('settings.manage');
  const [letterheads, setLetterheads] = useState<Letterhead[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [form, setForm] = useState<Letterhead | null>(null);
  const [saving, setSaving] = useState(false);
  const [assetBust, setAssetBust] = useState(1);

  const loadLetterheads = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: Letterhead[] }>('/api/master/letterheads');
      setLetterheads(res.items);
      if (res.items.length > 0) {
        const current = res.items.find((l) => l.id === selectedId) || res.items.find((l) => l.is_default === 1) || res.items[0];
        setSelectedId(current.id);
        setForm(current);
      }
    } catch (err) {
      notify('error', (err as Error).message);
    }
  }, [notify, selectedId]);

  useEffect(() => {
    loadLetterheads();
  }, [loadLetterheads]);

  const selectItem = (item: Letterhead) => {
    setSelectedId(item.id);
    setForm(item);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ item: Letterhead; message: string }>(`/api/master/letterheads/${form.id}`, {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      notify('success', res.message);
      setForm(res.item);
      loadLetterheads();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustom = async () => {
    try {
      const res = await apiFetch<{ item: Letterhead; message: string }>('/api/master/letterheads', {
        method: 'POST',
        body: JSON.stringify({
          code: `kop_custom_${Date.now().toString().slice(-4)}`,
          name: 'Kop Surat Kustom Baru',
          is_default: false,
          mode: 'template',
          line1: 'PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA',
          line2: 'DINAS PENDIDIKAN',
          line3: 'SD NEGERI DURI KOSAMBI 04 PAGI',
          address_line1: 'Jl. Raya Duri Kosambi RT.10/02, Kel. Duri Kosambi',
          address_line2: 'Kec. Cengkareng, Jakarta Barat 11750',
          postal_code: '11750',
          phone: '(021) 38764245',
          email: 'sekdasneg04@gmail.com',
          show_npsn: false,
          show_postal_right: false,
          show_right_logo: true,
          rule_style: 'triple',
          font_family: 'times',
        }),
      });
      notify('success', res.message);
      setSelectedId(res.item.id);
      setForm(res.item);
      loadLetterheads();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleUploadLogo = async (slot: 'left' | 'right' | 'custom', file: File | null) => {
    if (!file || !form) return;
    const fd = new FormData();
    fd.append('slot', slot);
    fd.append('file', file);
    try {
      const res = await apiFetch<{ path: string; message: string }>(`/api/master/letterheads/${form.id}/upload-logo`, {
        method: 'POST',
        body: fd,
      });
      notify('success', res.message);
      setAssetBust((n) => n + 1);
      setForm((prev) => {
        if (!prev) return prev;
        if (slot === 'left') return { ...prev, left_logo_path: res.path };
        if (slot === 'right') return { ...prev, right_logo_path: res.path };
        return { ...prev, custom_image_path: res.path };
      });
      loadLetterheads();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDelete = async (item: Letterhead) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/master/letterheads/${item.id}`, { method: 'DELETE' });
      notify('success', res.message);
      setSelectedId(null);
      loadLetterheads();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pengaturan Profil Kop Surat Resmi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola Kop Surat 1 (Dua Logo + Kode Pos Kanan sesuai Foto 1), Kop Surat 2 (Logo Jaya Raya + Triple Line + Email sesuai Foto 2), maupun Kop Kustom tambahan.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={handleCreateCustom}
            className="px-4 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Profil Kop
          </button>
        )}
      </div>

      {/* Selector Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {letterheads.map((lh) => {
          const active = lh.id === form?.id;
          return (
            <button
              key={lh.id}
              type="button"
              onClick={() => selectItem(lh)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active ? 'bg-sky-50 border-[#0B4EA2]' : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold text-[#007D99]">{lh.code}</span>
                {lh.is_default === 1 && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Default
                  </span>
                )}
              </div>
              <div className="text-sm font-bold text-slate-900 mt-1">{lh.name}</div>
              <div className="text-xs text-slate-500 mt-0.5 truncate">{lh.line3}</div>
            </button>
          );
        })}
      </div>

      {form && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Edit Form */}
          <form onSubmit={handleSave} className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Edit Detail: {form.name}</h2>
              {canManage && !['kop_surat_1', 'kop_surat_2'].includes(form.code) && (
                <button
                  type="button"
                  onClick={() => handleDelete(form)}
                  className="p-1.5 text-slate-500 hover:text-red-600 cursor-pointer"
                  title="Hapus Kop Kustom"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Profil Kop</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mode Tampilan</label>
                <select
                  disabled={!canManage}
                  value={form.mode}
                  onChange={(e) => setForm({ ...form, mode: e.target.value as 'template' | 'custom_image' })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="template">Template Digital Resmi</option>
                  <option value="custom_image">Gambar Kop Utuh Upload</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Font Kop</label>
                <select
                  disabled={!canManage}
                  value={form.font_family}
                  onChange={(e) => setForm({ ...form, font_family: e.target.value as 'times' | 'sans' })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="times">Times New Roman (Resmi Klasik)</option>
                  <option value="sans">Sans-Serif Modern</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Baris 1 (Instansi Pemda)</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.line1}
                  onChange={(e) => setForm({ ...form, line1: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Baris 2 (Dinas / Opsional)</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.line2 || ''}
                  onChange={(e) => setForm({ ...form, line2: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Baris 3 (Nama Sekolah)</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.line3}
                  onChange={(e) => setForm({ ...form, line3: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-bold"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Baris 1</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.address_line1}
                  onChange={(e) => setForm({ ...form, address_line1: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Baris 2</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.address_line2 || ''}
                  onChange={(e) => setForm({ ...form, address_line2: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Telepon</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.phone || ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.email || ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Pos</label>
                <input
                  type="text"
                  disabled={!canManage}
                  value={form.postal_code || ''}
                  onChange={(e) => setForm({ ...form, postal_code: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Gaya Garis Pemisah</label>
                <select
                  disabled={!canManage}
                  value={form.rule_style}
                  onChange={(e) => setForm({ ...form, rule_style: e.target.value as 'single' | 'double' | 'triple' })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="single">Single Line</option>
                  <option value="double">Double Line</option>
                  <option value="triple">Triple Official Line</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 text-xs pt-2 border-t border-slate-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={form.is_default === 1}
                  onChange={(e) => setForm({ ...form, is_default: e.target.checked ? 1 : 0 })}
                />
                Jadikan Kop Surat Default Saat Membuat Surat Baru
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={form.show_right_logo === 1}
                  onChange={(e) => setForm({ ...form, show_right_logo: e.target.checked ? 1 : 0 })}
                />
                Tampilkan Logo Kanan (Logo Sekolah)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={form.show_postal_right === 1}
                  onChange={(e) => setForm({ ...form, show_postal_right: e.target.checked ? 1 : 0 })}
                />
                Tampilkan &ldquo;KODE POS {form.postal_code || '11750'}&rdquo; Rata Kanan di Atas Garis (Format Foto 1)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={form.show_npsn === 1}
                  onChange={(e) => setForm({ ...form, show_npsn: e.target.checked ? 1 : 0 })}
                />
                Tampilkan NPSN Sekolah pada Kop
              </label>
            </div>

            {canManage && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-xs">
                <label className="p-2.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer block">
                  <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Logo Kiri
                  </div>
                  <span className="text-[#0B4EA2] underline">Unggah Logo</span>
                  <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleUploadLogo('left', e.target.files?.[0] || null)} />
                </label>
                <label className="p-2.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer block">
                  <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Logo Kanan
                  </div>
                  <span className="text-[#0B4EA2] underline">Unggah Logo</span>
                  <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleUploadLogo('right', e.target.files?.[0] || null)} />
                </label>
                <label className="p-2.5 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer block">
                  <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1">
                    <Upload className="w-3 h-3" /> Gambar Utuh
                  </div>
                  <span className="text-[#0B4EA2] underline">Unggah Kop</span>
                  <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleUploadLogo('custom', e.target.files?.[0] || null)} />
                </label>
              </div>
            )}

            {canManage && (
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 text-sm font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : 'Simpan Perubahan Kop Surat'}
              </button>
            )}
          </form>

          {/* Live Preview */}
          <div className="xl:col-span-7 bg-slate-200/70 rounded-xl p-4 overflow-x-auto">
            <LetterheadPreview
              key={`${form.id}-${assetBust}`}
              letterhead={form}
              settings={settings}
              letter={{
                layout_style: 'official_memo',
                letter_number: '009/PK.01.01',
                nature: 'Penting',
                attachment_text: '1 (satu) berkas',
                subject: form.code === 'kop_surat_1' ? 'Perpindahan Peserta Didik (keluar)' : 'Surat Klarifikasi Atas Laporan Pengaduan CRM',
                letter_date: new Date().toISOString().slice(0, 10),
                recipient_name: 'Kepala Suku Dinas Pendidikan Wilayah I',
                recipient_address: 'Kota Administrasi Jakarta Barat\ndi Jakarta',
                opening_salutation: 'Dengan hormat,',
                body_html: `<p>Pratinjau langsung tampilan <strong>${form.name}</strong> pada dokumen surat resmi sekolah.</p>`,
                signer_name: settings.signer_name,
                signer_title: settings.signer_title,
                signer_nip: settings.signer_nip,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
