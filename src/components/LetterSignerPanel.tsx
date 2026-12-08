import React from 'react';
import { PenTool } from 'lucide-react';
import type { LetterSignerItem } from '../types';

interface LetterSignerPanelProps {
  signers: LetterSignerItem[];
  inspectorCheckBoxText: string;
  signerName: string;
  signerTitle: string;
  signerNip: string;
  onSignersChange: (next: LetterSignerItem[]) => void;
  onInspectorTextChange: (text: string) => void;
}

export const PHOTO1_MUTASI_SIGNERS = (headName: string, headNip: string): LetterSignerItem[] => [
  {
    id: 'tl',
    slot: 'top_left',
    prefix: 'Mengetahui',
    title: 'Ketua Satuan Pelaksana Pendidikan\nKecamatan Cengkareng',
    name: '',
    nip: '..................................................',
    showDate: false,
    showStamp: false,
    showSignature: false,
  },
  {
    id: 'tr',
    slot: 'top_right',
    prefix: '',
    title: 'Kepala Sekolah,',
    name: headName || 'SUKAESIH, S. Pd',
    nip: headNip || '197504081998032003',
    showDate: false,
    showStamp: true,
    showSignature: true,
  },
  {
    id: 'bl',
    slot: 'bottom_left',
    prefix: 'Mengetahui',
    extraTopLines: ['Nomor ............', 'Tanggal ............'],
    title: 'A.n. Kepala Suku Dinas Pendidikan Wilayah I\nKota Adm. Jakarta Barat\nSekretaris,\nKasubag TU,',
    name: '',
    nip: '..................................................',
    showDate: false,
    showStamp: false,
    showSignature: false,
  },
  {
    id: 'br',
    slot: 'bottom_right',
    prefix: 'Mengetahui',
    extraTopLines: ['Nomor ......', 'Tanggal ............'],
    title: 'A.n. Kepala Dinas Pendidikan Prov. DKI Jakarta',
    name: '',
    nip: '..................................................',
    showDate: false,
    showStamp: false,
    showSignature: false,
  },
];

export const SP_3_SIGNERS = (
  headName: string,
  headNip: string,
  homeroomName?: string,
  homeroomNip?: string,
): LetterSignerItem[] => [
  {
    id: 'sp_tl',
    slot: 'top_left',
    prefix: '',
    title: 'Orang Tua / Wali Murid,',
    name: '',
    nip: '',
    showDate: false,
    showStamp: false,
    showSignature: false,
  },
  {
    id: 'sp_tr',
    slot: 'top_right',
    prefix: '',
    title: 'Wali Kelas,',
    name: homeroomName || '',
    nip: homeroomNip || '',
    showDate: false,
    showStamp: false,
    showSignature: false,
  },
  {
    id: 'sp_bc',
    slot: 'bottom_center',
    prefix: 'Mengetahui,',
    title: 'Kepala SD Negeri Duri Kosambi 04 Pg',
    name: headName || 'Sukaesih, S.Pd.',
    nip: headNip || '197504081998032003',
    showDate: false,
    showStamp: true,
    showSignature: true,
  },
];

export const LetterSignerPanel: React.FC<LetterSignerPanelProps> = ({
  signers,
  inspectorCheckBoxText,
  signerName,
  signerTitle,
  signerNip,
  onSignersChange,
  onInspectorTextChange,
}) => {
  const isMultiGrid = signers.length > 1;

  const updateSigner = (idx: number, patch: Partial<LetterSignerItem>) => {
    onSignersChange(signers.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  return (
    <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <PenTool className="w-4 h-4 text-[#0B4EA2]" />
          Susunan Penandatangan Surat
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSignersChange([]);
              onInspectorTextChange('');
            }}
            className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
              !isMultiGrid ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]' : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            1 Penandatangan
          </button>
          <button
            type="button"
            onClick={() => {
              onSignersChange(SP_3_SIGNERS(signerName || 'Sukaesih, S.Pd.', signerNip || '197504081998032003'));
              onInspectorTextChange('');
            }}
            className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
              signers.some((s) => s.slot === 'bottom_center')
                ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            3 Penandatangan (SP)
          </button>
          <button
            type="button"
            onClick={() => {
              onSignersChange(PHOTO1_MUTASI_SIGNERS(signerName || 'SUKAESIH, S. Pd', signerNip || '197504081998032003'));
              if (!inspectorCheckBoxText) {
                onInspectorTextChange('Telah diperiksa Pengawas : ..............................');
              }
            }}
            className={`px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
              isMultiGrid && !signers.some((s) => s.slot === 'bottom_center')
                ? 'bg-[#0B4EA2] text-white border-[#0B4EA2]'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            Grid 2×2 + Pengawas (Foto 1)
          </button>
        </div>
      </div>

      {!isMultiGrid ? (
        <div className="text-[11px] text-slate-500">
          Menggunakan 1 pejabat penandatangan utama ({signerTitle || 'Kepala Sekolah'} — {signerName}) pada bagian kanan bawah surat.
        </div>
      ) : (
        <div className="space-y-2.5">
          {signers.map((s, idx) => (
            <div key={s.id} className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
              <div className="font-bold text-[#0B4EA2]">
                Blok {idx + 1}:{' '}
                {s.slot === 'top_left'
                  ? 'Kiri Atas'
                  : s.slot === 'top_right'
                    ? 'Kanan Atas'
                    : s.slot === 'bottom_center' || s.slot === 'center'
                      ? 'Tengah Bawah (Kepala Sekolah)'
                      : s.slot === 'bottom_left'
                        ? 'Kiri Bawah'
                        : 'Kanan Bawah'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={s.prefix || ''}
                  onChange={(e) => updateSigner(idx, { prefix: e.target.value })}
                  placeholder="Awalan (mis. Mengetahui)"
                  className="px-2 py-1 border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={(s.extraTopLines || []).join(' | ')}
                  onChange={(e) =>
                    updateSigner(idx, {
                      extraTopLines: e.target.value
                        .split('|')
                        .map((x) => x.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Baris Nomor/Tanggal (pisah dengan |)"
                  className="px-2 py-1 border border-slate-300 rounded"
                />
                <textarea
                  rows={2}
                  value={s.title}
                  onChange={(e) => updateSigner(idx, { title: e.target.value })}
                  placeholder="Jabatan Penandatangan"
                  className="sm:col-span-2 px-2 py-1 border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={s.name}
                  onChange={(e) => updateSigner(idx, { name: e.target.value })}
                  placeholder="Nama Penandatangan (kosongkan jika diisi manual saat cetak)"
                  className="px-2 py-1 border border-slate-300 rounded"
                />
                <input
                  type="text"
                  value={s.nip || ''}
                  onChange={(e) => updateSigner(idx, { nip: e.target.value })}
                  placeholder="NIP"
                  className="px-2 py-1 border border-slate-300 rounded font-mono"
                />
              </div>
              <div className="flex gap-4 text-[11px]">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(s.showSignature)}
                    onChange={(e) => updateSigner(idx, { showSignature: e.target.checked })}
                  />
                  TTD Digital
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(s.showStamp)}
                    onChange={(e) => updateSigner(idx, { showStamp: e.target.checked })}
                  />
                  Stempel Sekolah
                </label>
              </div>
            </div>
          ))}

          <div>
            <label className="block font-semibold text-slate-700 mb-1">Kotak Pemeriksaan Pengawas (Kanan Bawah)</label>
            <input
              type="text"
              value={inspectorCheckBoxText}
              onChange={(e) => onInspectorTextChange(e.target.value)}
              placeholder="Telah diperiksa Pengawas : .............................."
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
