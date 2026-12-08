import React, { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Save, Upload } from 'lucide-react';
import { apiFetch } from '../api/client';
import type { AcademicYear, AuthUser, ModuleKey, SchoolClass, SchoolSettings } from '../types';
import { LetterheadPreview } from './LetterheadPreview';

interface SettingsViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  onSettingsUpdated: (next: SchoolSettings) => void;
  onNavigate?: (mod: ModuleKey) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  settings,
  onSettingsUpdated,
  onNavigate,
  notify,
}) => {
  const canEditNpsn = user.roleCode === 'admin' || user.permissions.includes('settings.npsn');
  const [form, setForm] = useState<SchoolSettings>({ ...settings });
  const [saving, setSaving] = useState(false);

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [newAyName, setNewAyName] = useState('');
  const [newClassName, setNewClassName] = useState('');
  const [newClassGrade, setNewClassGrade] = useState(1);
  const [newClassAyId, setNewClassAyId] = useState('');
  const [assetBust, setAssetBust] = useState(1);

  useEffect(() => {
    setForm({ ...settings });
  }, [settings]);

  const loadAcademic = async () => {
    try {
      const [ayRes, clsRes] = await Promise.all([
        apiFetch<{ academic_years: AcademicYear[] }>('/api/students/academic-years'),
        apiFetch<{ classes: SchoolClass[] }>('/api/students/classes?include_archived=1'),
      ]);
      setAcademicYears(ayRes.academic_years);
      setClasses(clsRes.classes);
      const active = ayRes.academic_years.find((a) => a.is_active === 1) ?? ayRes.academic_years[0];
      if (active && !newClassAyId) setNewClassAyId(String(active.id));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAcademic();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ settings: SchoolSettings; message: string }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings: form }),
      });
      onSettingsUpdated(res.settings);
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAssetUpload = async (assetKey: string, file: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('asset_key', assetKey);
    fd.append('file', file);
    try {
      const res = await apiFetch<{ value: string; message: string }>('/api/settings/asset', {
        method: 'POST',
        body: fd,
      });
      const updated = { ...form, [assetKey]: res.value };
      setForm(updated);
      onSettingsUpdated(updated);
      setAssetBust((n) => n + 1);
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleAddAy = async () => {
    if (!newAyName.trim()) return;
    try {
      await apiFetch('/api/students/academic-years', {
        method: 'POST',
        body: JSON.stringify({
          name: newAyName.trim(),
          active_semester: 'Ganjil',
          is_active: true,
          auto_create_classes: true,
        }),
      });
      setNewAyName('');
      notify('success', 'Tahun ajaran baru ditambahkan beserta kelas 1A–6B.');
      loadAcademic();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleActivateAy = async (id: number, semester: 'Ganjil' | 'Genap') => {
    try {
      await apiFetch(`/api/students/academic-years/${id}/activate`, {
        method: 'PUT',
        body: JSON.stringify({ active_semester: semester }),
      });
      notify('success', 'Tahun ajaran & semester aktif diperbarui.');
      loadAcademic();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleAddClass = async () => {
    if (!newClassName.trim() || !newClassAyId) return;
    try {
      await apiFetch('/api/students/classes', {
        method: 'POST',
        body: JSON.stringify({
          name: newClassName.trim(),
          grade_level: newClassGrade,
          academic_year_id: Number(newClassAyId),
        }),
      });
      setNewClassName('');
      notify('success', 'Kelas baru berhasil ditambahkan.');
      loadAcademic();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleToggleClassState = async (cls: SchoolClass, patch: { is_active?: number; is_archived?: number }) => {
    try {
      const res = await apiFetch<{ message: string }>(`/api/students/classes/${cls.id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      notify('success', res.message || `Status kelas ${cls.name} diperbarui.`);
      loadAcademic();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pengaturan Identitas Sekolah, Dokumen &amp; Sistem</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola identitas resmi sekolah (NPSN {form.npsn}), kop surat, penomoran otomatis, pejabat penandatangan, serta tahun ajaran.
          </p>
        </div>
        {onNavigate && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('letterheads')}
              className="px-3.5 py-2 text-xs font-semibold bg-sky-50 border border-[#0B4EA2]/30 text-[#0B4EA2] hover:bg-sky-100 rounded-lg cursor-pointer"
            >
              Kelola Profil Kop Surat (Kop 1 &amp; Kop 2) →
            </button>
            <button
              type="button"
              onClick={() => onNavigate('master-data')}
              className="px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg cursor-pointer"
            >
              Pusat Data Master →
            </button>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* 1. School Identity & NPSN */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">1. Pengaturan Identitas Sekolah</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Resmi Sekolah</label>
              <input
                type="text"
                value={form.school_name || ''}
                onChange={(e) => setForm({ ...form, school_name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                NPSN Sekolah {canEditNpsn ? '' : '(Terkunci)'}
              </label>
              <input
                type="text"
                disabled={!canEditNpsn}
                value={form.npsn || '20202080'}
                onChange={(e) => setForm({ ...form, npsn: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono font-semibold disabled:bg-slate-100"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Jenjang</label>
                <input
                  type="text"
                  value={form.jenjang || 'SD'}
                  onChange={(e) => setForm({ ...form, jenjang: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <input
                  type="text"
                  value={form.status_sekolah || 'Negeri'}
                  onChange={(e) => setForm({ ...form, status_sekolah: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Lengkap Sekolah</label>
              <input
                type="text"
                value={form.address || ''}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nomor Telepon</label>
              <input
                type="text"
                value={form.phone || ''}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Resmi Sekolah</label>
              <input
                type="email"
                value={form.email || ''}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Official Logo Upload */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-5">
            <img
              src={form.logo_path || '/assets/logo-jaya-raya.jpg'}
              alt="Logo Resmi Sekolah"
              className="w-16 h-16 object-contain border border-slate-200 rounded-lg p-1 bg-white"
            />
            <div>
              <div className="text-xs font-semibold text-slate-800">Logo Resmi Sekolah</div>
              <p className="text-xs text-slate-500 mb-2">
                Ditampilkan pada halaman login, sidebar, profil sekolah, dan opsi kop surat.
              </p>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-lg cursor-pointer hover:bg-slate-50">
                <Upload className="w-3.5 h-3.5" />
                Perbarui Logo Sekolah
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => handleAssetUpload('logo_path', e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>
        </div>

        {/* 2. Kop Surat & Penomoran */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">2. Pengaturan Kop Surat, Penomoran &amp; Penandatangan</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kop Baris 1</label>
              <input type="text" value={form.kop_line1 || ''} onChange={(e) => setForm({ ...form, kop_line1: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kop Baris 2</label>
              <input type="text" value={form.kop_line2 || ''} onChange={(e) => setForm({ ...form, kop_line2: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kop Baris 3 (Nama Sekolah di Kop)</label>
              <input type="text" value={form.kop_line3 || ''} onChange={(e) => setForm({ ...form, kop_line3: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Kop Baris 1</label>
              <input type="text" value={form.kop_address_line1 || ''} onChange={(e) => setForm({ ...form, kop_address_line1: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Kop Baris 2</label>
              <input type="text" value={form.kop_address_line2 || ''} onChange={(e) => setForm({ ...form, kop_address_line2: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Mode Kop Surat</label>
              <select value={form.kop_mode || 'template'} onChange={(e) => setForm({ ...form, kop_mode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="template">Template Digital Sesuai PDF Referensi</option>
                <option value="custom_image">Gambar Kop Kustom yang Diunggah</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.kop_show_npsn === '1'}
                onChange={(e) => setForm({ ...form, kop_show_npsn: e.target.checked ? '1' : '0' })}
              />
              Tampilkan NPSN di dalam header Kop Surat (default nonaktif mengikuti contoh PDF)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.kop_show_school_logo_right === '1'}
                onChange={(e) => setForm({ ...form, kop_show_school_logo_right: e.target.checked ? '1' : '0' })}
              />
              Tampilkan Logo Sekolah di sisi kanan Kop Surat
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pola Nomor Surat</label>
              <input type="text" value={form.letter_number_pattern || '[NOMOR]/[KODE]/[BULAN]/[TAHUN]'} onChange={(e) => setForm({ ...form, letter_number_pattern: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Surat Default</label>
              <input type="text" value={form.letter_default_code || 'SDDK04'} onChange={(e) => setForm({ ...form, letter_default_code: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reset Nomor Otomatis</label>
              <select value={form.letter_reset_period || 'yearly'} onChange={(e) => setForm({ ...form, letter_reset_period: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="yearly">Setiap Tahun</option>
                <option value="monthly">Setiap Bulan</option>
                <option value="never">Berlanjut Terus</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kota Surat</label>
              <input type="text" value={form.city_name || 'Jakarta'} onChange={(e) => setForm({ ...form, city_name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Pejabat Penandatangan</label>
              <input type="text" value={form.signer_name || ''} onChange={(e) => setForm({ ...form, signer_name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jabatan Penandatangan</label>
              <input type="text" value={form.signer_title || ''} onChange={(e) => setForm({ ...form, signer_title: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIP Penandatangan</label>
              <input type="text" value={form.signer_nip || ''} onChange={(e) => setForm({ ...form, signer_nip: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Zona Waktu Sistem</label>
              <input type="text" value={form.timezone || 'Asia/Jakarta'} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
          </div>

          {/* Asset Uploads for Kop, Signature, Stamp */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
            <label className="p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 block">
              <div className="font-semibold text-slate-800 mb-1">Logo Kiri Kop (Jaya Raya)</div>
              <span className="text-[#0B4EA2] underline">Unggah Gambar Baru</span>
              <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleAssetUpload('kop_logo_path', e.target.files?.[0] || null)} />
            </label>
            <label className="p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 block">
              <div className="font-semibold text-slate-800 mb-1">Gambar Kop Surat Kustom</div>
              <span className="text-[#0B4EA2] underline">Unggah Gambar Kop</span>
              <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleAssetUpload('kop_custom_image_path', e.target.files?.[0] || null)} />
            </label>
            <label className="p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 block">
              <div className="font-semibold text-slate-800 mb-1">Tanda Tangan Digital</div>
              <span className="text-[#0B4EA2] underline">{form.signature_image_path ? 'Ganti Tanda Tangan' : 'Unggah PNG/JPG'}</span>
              <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleAssetUpload('signature_image_path', e.target.files?.[0] || null)} />
            </label>
            <label className="p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 block">
              <div className="font-semibold text-slate-800 mb-1">Stempel Sekolah</div>
              <span className="text-[#0B4EA2] underline">{form.stamp_image_path ? 'Ganti Stempel' : 'Unggah PNG/JPG'}</span>
              <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleAssetUpload('stamp_image_path', e.target.files?.[0] || null)} />
            </label>
          </div>
        </div>

        {/* 4. Pengaturan Keamanan Login & Akun Google */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">
            3. Pengaturan Keamanan Login &amp; Akses Akun Google
          </h2>
          <p className="text-xs text-slate-500">
            Atur apakah pengguna dapat masuk memakai akun Google, serta batasi akses login Google berdasarkan domain atau alamat email terdaftar. Login Google selalu ditautkan ke akun terdaftar di Manajemen Pengguna (tanpa membuat akun ganda).
          </p>

          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={form.google_login_enabled !== '0'}
              onChange={(e) => setForm({ ...form, google_login_enabled: e.target.checked ? '1' : '0' })}
            />
            Aktifkan tombol &ldquo;Masuk dengan Google&rdquo; pada halaman login
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Domain Email Google yang Diizinkan (Opsional)
              </label>
              <input
                type="text"
                value={form.google_allowed_domains || ''}
                onChange={(e) => setForm({ ...form, google_allowed_domains: e.target.value })}
                placeholder="contoh: belajar.id, sd.belajar.id (kosongkan = semua domain terdaftar)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Pisahkan dengan tanda koma jika lebih dari satu domain.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Daftar Email Google Khusus yang Diizinkan (Opsional)
              </label>
              <textarea
                rows={2}
                value={form.google_allowed_emails || ''}
                onChange={(e) => setForm({ ...form, google_allowed_emails: e.target.value })}
                placeholder="contoh: admin@gmail.com, ibu.rury@belajar.id (kosongkan = semua email terdaftar)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Jika diisi, hanya email Google pada daftar ini yang dapat login lewat Google.
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 text-sm font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Sekolah'}
          </button>
        </div>
      </form>

      {/* Live Preview Kop Surat */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Pratinjau Kop Surat Resmi Saat Ini</h2>
        <div className="bg-slate-100 p-4 rounded-lg overflow-x-auto">
          <LetterheadPreview
            letter={{
              layout_style: 'centered_title',
              letter_number: '203/PK.01.01',
              subject: 'CONTOH PRATINJAU KOP SURAT RESMI',
              letter_date: new Date().toISOString().slice(0, 10),
              opening_salutation: 'Yang bertanda tangan di bawah ini:',
              body_html: '<p>Pratinjau susunan kop surat sesuai referensi resmi PDF sekolah.</p>',
              signer_name: form.signer_name,
              signer_title: form.signer_title,
              signer_nip: form.signer_nip,
            }}
            settings={form}
          />
        </div>
      </div>

      {/* 3. Academic Years & Classes */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-base font-bold text-slate-900">3. Pengaturan Tahun Ajaran &amp; Daftar Kelas</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={newAyName}
                onChange={(e) => setNewAyName(e.target.value)}
                placeholder="Tambah Tahun Ajaran (mis. 2027/2028)"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleAddAy}
                className="px-3.5 py-2 text-xs font-semibold bg-[#0B4EA2] text-white rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah
              </button>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
              {academicYears.map((ay) => (
                <div key={ay.id} className="p-3 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900">TA {ay.name}</span>
                    <span className="ml-2 text-slate-500">Semester {ay.active_semester}</span>
                    {ay.is_active === 1 && (
                      <span className="ml-2 text-emerald-700 font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleActivateAy(ay.id, 'Ganjil')}
                      className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      Set Ganjil
                    </button>
                    <button
                      type="button"
                      onClick={() => handleActivateAy(ay.id, 'Genap')}
                      className="px-2 py-1 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      Set Genap
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="Nama kelas (mis. 1C, 7A)"
                className="w-40 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="number"
                aria-label="Tingkat kelas"
                min={1}
                max={99}
                value={newClassGrade}
                onChange={(e) => setNewClassGrade(Math.max(1, Number(e.target.value) || 1))}
                placeholder="Tingkat"
                title="Tingkat kelas (bebas 1–99 sesuai jenjang)"
                className="w-24 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono text-center"
              />
              <select
                value={newClassAyId}
                onChange={(e) => setNewClassAyId(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {academicYears.map((ay) => (
                  <option key={ay.id} value={ay.id}>TA {ay.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddClass}
                className="px-3.5 py-2 text-xs font-semibold bg-[#007D99] text-white rounded-lg flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Kelas
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
              {classes.map((c) => {
                const isActive = c.is_active !== 0;
                const isArchived = c.is_archived === 1;
                return (
                  <div key={c.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900">Kelas {c.name}</span>
                      <span className="ml-1.5 text-slate-500">· Tingkat {c.grade_level}</span>
                      <span className="ml-1.5 text-slate-500">· TA {c.academic_year_name}</span>
                      <span className="ml-1.5 text-slate-500">· {c.student_count ?? 0} siswa</span>
                      {isArchived && <span className="ml-2 text-amber-700 font-semibold">(Diarsipkan)</span>}
                      {!isArchived && !isActive && <span className="ml-2 text-slate-400 font-semibold">(Nonaktif)</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleClassState(c, { is_active: isActive ? 0 : 1 })}
                        className="px-2 py-0.5 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                      >
                        {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleClassState(c, { is_archived: isArchived ? 0 : 1 })}
                        className="px-2 py-0.5 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                      >
                        {isArchived ? 'Pulihkan' : 'Arsipkan'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
