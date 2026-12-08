import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  RotateCcw,
  Save,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import type { AuthUser, SchoolSettings } from '../types';
import {
  createDefaultSignatureConfig,
  resolveSignatureBlocks,
  type SignatureConfig,
  type SignatureDocScope,
  type SignatureMode,
} from '../utils/signatureLogic';

interface SignatureSettingsViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SignatureSettingsView: React.FC<SignatureSettingsViewProps> = ({ settings, notify }) => {
  const [scope, setScope] = useState<SignatureDocScope>('daily_student');
  const [cfg, setCfg] = useState<SignatureConfig>(() => createDefaultSignatureConfig('daily_student'));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ setting: SignatureConfig }>(`/api/signature-settings/${scope}`)
      .then((res) => {
        if (res.setting) setCfg(res.setting);
        else setCfg(createDefaultSignatureConfig(scope));
      })
      .catch(() => setCfg(createDefaultSignatureConfig(scope)))
      .finally(() => setLoading(false));
  }, [scope]);

  const previewView = useMemo(
    () =>
      resolveSignatureBlocks(cfg, {
        schoolHeadmasterName: settings.signer_name || 'SUKAESIH, S.Pd',
        schoolHeadmasterNip: settings.signer_nip || '197504081998032003',
        schoolHeadmasterTitle: settings.signer_title || 'Kepala Sekolah',
        schoolSignatureUrl: settings.signature_image_path || '',
        schoolStampUrl: settings.stamp_image_path || '',
        cityName: settings.city_name || 'Jakarta',
        teacherName: scope === 'daily_student' ? 'Nama Wali Kelas (Otomatis)' : 'Nama Guru Mapel (Otomatis)',
        teacherNip: '',
        teacherRoleLabel: scope === 'daily_student' ? 'Wali Kelas' : 'Guru Mata Pelajaran',
        dateLabel: '10 Desember 2026',
      }),
    [cfg, settings, scope],
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ setting: SignatureConfig; message: string }>(`/api/signature-settings/${scope}`, {
        method: 'PUT',
        body: JSON.stringify(cfg),
      });
      setCfg(res.setting);
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    try {
      const res = await apiFetch<{ setting: SignatureConfig; message: string }>(
        `/api/signature-settings/${scope}/reset`,
        { method: 'POST' },
      );
      setCfg(res.setting);
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleImageUpload = (field: 'headmasterSignatureDataUrl' | 'teacherSignatureDataUrl' | 'stampDataUrl', file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.length > 350000) {
        notify('error', 'Ukuran file gambar terlalu besar (maksimal ~250 KB).');
        return;
      }
      setCfg((prev) => ({ ...prev, [field]: result }));
      notify('info', 'Gambar berhasil dimuat ke pratinjau. Klik Simpan Pengaturan untuk menyimpan permanen.');
    };
    reader.readAsDataURL(file);
  };

  const swapPositions = () => {
    setCfg((prev) => ({
      ...prev,
      headmasterPosition: prev.headmasterPosition === 'left' ? 'right' : 'left',
      teacherPosition: prev.headmasterPosition === 'left' ? 'left' : 'right',
    }));
  };

  return (
    <div className="space-y-5">
      {/* Header & Scope Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pengaturan Tanda Tangan Dokumen Absensi</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Konfigurasi tanda tangan tersimpan secara terpisah untuk Absensi Siswa/Wali Kelas dan Absensi Guru Mata Pelajaran tanpa mengubah data master guru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setScope('daily_student')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              scope === 'daily_student' ? 'bg-white text-[#0B4EA2] shadow-sm' : 'text-slate-600'
            }`}
          >
            Absensi Harian &amp; Wali Kelas
          </button>
          <button
            type="button"
            onClick={() => setScope('subject_teacher')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap shrink-0 ${
              scope === 'subject_teacher' ? 'bg-white text-[#0B4EA2] shadow-sm' : 'text-slate-600'
            }`}
          >
            Absensi Guru Mata Pelajaran
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Memuat pengaturan tanda tangan...
        </div>
      ) : (
        <form onSubmit={handleSave} className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Form Settings */}
          <div className="xl:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    1. Mode Pengisian Tanda Tangan ({scope === 'daily_student' ? 'Wali Kelas' : 'Guru Mapel'})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pilih Otomatis dari data sistem, Manual untuk teks tetap, atau Kustom penuh.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Gunakan Pengaturan Default
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    { id: 'auto', title: 'Otomatis', desc: 'Ikuti profil sekolah & guru aktif' },
                    { id: 'manual', title: 'Manual', desc: 'Isi sendiri nama, jabatan & NIP cetak' },
                    { id: 'custom', title: 'Kustom Penuh', desc: 'Atur posisi, gambar TTD, stempel & elemen' },
                  ] as Array<{ id: SignatureMode; title: string; desc: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCfg({ ...cfg, mode: m.id })}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                      cfg.mode === m.id
                        ? 'bg-sky-50 border-[#0B4EA2] text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{m.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{m.desc}</div>
                  </button>
                ))}
              </div>

              {/* Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kota &amp; Tanggal Tanda Tangan
                  </label>
                  <input
                    type="text"
                    value={cfg.cityDateText}
                    onChange={(e) => setCfg({ ...cfg, cityDateText: e.target.value })}
                    placeholder="Jakarta, 31 Desember 2026"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Gaya Tata Letak Blok Tanda Tangan
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={cfg.layoutStyle}
                      onChange={(e) => setCfg({ ...cfg, layoutStyle: e.target.value as 'two_column' | 'stacked' })}
                      className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="two_column">Sejajar Kiri &amp; Kanan</option>
                      <option value="stacked">Bertingkat (Vertikal)</option>
                    </select>
                    <button
                      type="button"
                      onClick={swapPositions}
                      title="Tukar Posisi Kiri/Kanan"
                      className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#0B4EA2]" />
                      Tukar Posisi
                    </button>
                  </div>
                </div>
              </div>

              {/* Headmaster & Teacher Manual/Custom Override Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-[#0B4EA2] uppercase tracking-wide">
                    Blok Kepala Sekolah ({cfg.headmasterPosition === 'left' ? 'Kiri' : 'Kanan'})
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Label Jabatan</label>
                    <input
                      type="text"
                      disabled={cfg.mode === 'auto'}
                      value={cfg.headmasterTitle}
                      onChange={(e) => setCfg({ ...cfg, headmasterTitle: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
                    <input
                      type="text"
                      disabled={cfg.mode === 'auto'}
                      value={cfg.headmasterName}
                      onChange={(e) => setCfg({ ...cfg, headmasterName: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">NIP Kepala Sekolah</label>
                    <input
                      type="text"
                      disabled={cfg.mode === 'auto'}
                      value={cfg.headmasterNip}
                      onChange={(e) => setCfg({ ...cfg, headmasterNip: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-[#007D99] uppercase tracking-wide">
                    Blok {scope === 'daily_student' ? 'Wali Kelas' : 'Guru Mata Pelajaran'} ({cfg.headmasterPosition === 'left' ? 'Kanan' : 'Kiri'})
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Label Jabatan</label>
                    <input
                      type="text"
                      disabled={cfg.mode === 'auto'}
                      value={cfg.teacherTitle}
                      onChange={(e) => setCfg({ ...cfg, teacherTitle: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Penandatangan</label>
                    <input
                      type="text"
                      disabled={cfg.mode === 'auto'}
                      value={cfg.teacherName}
                      onChange={(e) => setCfg({ ...cfg, teacherName: e.target.value })}
                      placeholder={cfg.mode === 'auto' ? 'Otomatis dari guru aktif' : 'Kosongkan untuk titik-titik'}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">NIP (opsional)</label>
                    <input
                      type="text"
                      disabled={cfg.mode === 'auto'}
                      value={cfg.teacherNip}
                      onChange={(e) => setCfg({ ...cfg, teacherNip: e.target.value })}
                      placeholder={cfg.mode === 'auto' ? 'Otomatis dari guru aktif' : 'Kosongkan jika belum ada NIP'}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg font-mono disabled:bg-slate-100"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Visibility & Images */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">2. Kontrol Elemen, Ukuran &amp; Gambar Tanda Tangan</h2>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showHeadmasterTitle} onChange={(e) => setCfg({ ...cfg, showHeadmasterTitle: e.target.checked })} />
                  Jabatan Kepsek
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showHeadmasterName} onChange={(e) => setCfg({ ...cfg, showHeadmasterName: e.target.checked })} />
                  Nama Kepsek
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showHeadmasterNip} onChange={(e) => setCfg({ ...cfg, showHeadmasterNip: e.target.checked })} />
                  NIP Kepsek
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showHeadmasterSignature} onChange={(e) => setCfg({ ...cfg, showHeadmasterSignature: e.target.checked })} />
                  Gambar TTD Kepsek
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showSchoolStamp} onChange={(e) => setCfg({ ...cfg, showSchoolStamp: e.target.checked })} />
                  Stempel Sekolah
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showTeacherTitle} onChange={(e) => setCfg({ ...cfg, showTeacherTitle: e.target.checked })} />
                  Jabatan Guru
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showTeacherName} onChange={(e) => setCfg({ ...cfg, showTeacherName: e.target.checked })} />
                  Nama Guru
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showTeacherNip} onChange={(e) => setCfg({ ...cfg, showTeacherNip: e.target.checked })} />
                  NIP Guru
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={cfg.showTeacherSignature} onChange={(e) => setCfg({ ...cfg, showTeacherSignature: e.target.checked })} />
                  Gambar TTD Guru
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Tinggi Ruang TTD</span>
                    <span className="font-mono">{cfg.signatureHeightPx} px</span>
                  </div>
                  <input
                    type="range"
                    min={28}
                    max={120}
                    value={cfg.signatureHeightPx}
                    onChange={(e) => setCfg({ ...cfg, signatureHeightPx: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Ukuran Gambar TTD</span>
                    <span className="font-mono">{cfg.signatureSizePx} px</span>
                  </div>
                  <input
                    type="range"
                    min={36}
                    max={120}
                    value={cfg.signatureSizePx}
                    onChange={(e) => setCfg({ ...cfg, signatureSizePx: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <div className="flex justify-between font-semibold text-slate-700 mb-1">
                    <span>Jarak Antar Blok</span>
                    <span className="font-mono">{cfg.sectionGapPx} px</span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={72}
                    value={cfg.sectionGapPx}
                    onChange={(e) => setCfg({ ...cfg, sectionGapPx: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs">
                <label className="p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 block">
                  <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[#0B4EA2]" />
                    TTD Kepala Sekolah
                  </div>
                  <span className="text-[#0B4EA2] underline">
                    {cfg.headmasterSignatureDataUrl ? 'Ganti PNG/JPG' : 'Unggah TTD'}
                  </span>
                  <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleImageUpload('headmasterSignatureDataUrl', e.target.files?.[0] || null)} />
                </label>

                <label className="p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 block">
                  <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[#007D99]" />
                    TTD {scope === 'daily_student' ? 'Wali Kelas' : 'Guru Mapel'}
                  </div>
                  <span className="text-[#0B4EA2] underline">
                    {cfg.teacherSignatureDataUrl ? 'Ganti PNG/JPG' : 'Unggah TTD'}
                  </span>
                  <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleImageUpload('teacherSignatureDataUrl', e.target.files?.[0] || null)} />
                </label>

                <label className="p-3 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50 block">
                  <div className="font-semibold text-slate-800 mb-1 flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-slate-700" />
                    Stempel Khusus
                  </div>
                  <span className="text-[#0B4EA2] underline">
                    {cfg.stampDataUrl ? 'Ganti PNG/JPG' : 'Unggah Stempel'}
                  </span>
                  <input type="file" accept=".png,.jpg,.jpeg" className="hidden" onChange={(e) => handleImageUpload('stampDataUrl', e.target.files?.[0] || null)} />
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 text-sm font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : `Simpan Pengaturan (${scope === 'daily_student' ? 'Siswa' : 'Guru Mapel'})`}
              </button>
            </div>
          </div>

          {/* Live Preview */}
          <div className="xl:col-span-5 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 sticky top-20">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Pratinjau Langsung Blok Tanda Tangan</h2>
                <span className="text-xs font-mono text-slate-500 uppercase">{cfg.mode}</span>
              </div>

              <div className="border border-slate-300 rounded-lg bg-white p-6 text-xs text-black font-serif">
                <div className="text-[11px] text-slate-400 italic mb-4 pb-2 border-b border-dashed border-slate-200">
                  ... akhir tabel daftar hadir ...
                </div>
                <div
                  className={previewView.layoutStyle === 'stacked' ? 'space-y-4' : 'flex justify-between items-start'}
                  style={{ gap: `${previewView.sectionGapPx}px` }}
                >
                  {[previewView.leftBlock, previewView.rightBlock].map((block, bIdx) => (
                    <div key={bIdx} className="min-w-[160px] leading-snug">
                      <div>{block.topLine}</div>
                      {block.showTitle && <div>{block.title}</div>}
                      <div
                        className="relative flex items-center"
                        style={{ height: `${previewView.signatureHeightPx}px`, marginTop: '4px', marginBottom: '4px' }}
                      >
                        {block.showStampImg && block.stampUrl && (
                          <img
                            src={block.stampUrl}
                            alt="Stempel"
                            style={{ height: `${Math.min(previewView.signatureSizePx, previewView.signatureHeightPx)}px` }}
                            className="object-contain opacity-80 -mr-4"
                          />
                        )}
                        {block.showSignatureImg && block.signatureUrl && (
                          <img
                            src={block.signatureUrl}
                            alt="TTD"
                            style={{ height: `${Math.min(previewView.signatureSizePx, previewView.signatureHeightPx)}px` }}
                            className="object-contain"
                          />
                        )}
                      </div>
                      {block.showName && <div className="font-bold underline">{block.name}</div>}
                      {block.showNip && <div className="font-mono">{block.nipLine}</div>}
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-[#0B4EA2] shrink-0 mt-0.5" />
                <span>
                  Perubahan pada mode Manual atau Kustom hanya mengubah tampilan cetak dokumen pada kategori ini dan tidak menimpa data master guru maupun wali kelas.
                </span>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
