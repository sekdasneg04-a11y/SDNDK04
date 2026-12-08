import React from 'react';
import { FileSliders } from 'lucide-react';
import type { LetterPageConfig, PaperSizeOption } from '../types';

interface LetterPageConfigPanelProps {
  paperSize: PaperSizeOption;
  pageConfig: LetterPageConfig;
  kopFirstPageOnly: boolean;
  onPaperSizeChange: (size: PaperSizeOption) => void;
  onPageConfigChange: (next: LetterPageConfig) => void;
  onKopFirstPageOnlyChange: (val: boolean) => void;
}

export const LetterPageConfigPanel: React.FC<LetterPageConfigPanelProps> = ({
  paperSize,
  pageConfig,
  kopFirstPageOnly,
  onPaperSizeChange,
  onPageConfigChange,
  onKopFirstPageOnlyChange,
}) => {
  return (
    <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-3 text-xs">
      <div className="flex items-center gap-2 font-bold text-slate-800">
        <FileSliders className="w-4 h-4 text-[#0B4EA2]" />
        Pengaturan Kertas, Margin &amp; Multi-Halaman
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {(
          [
            { id: 'A4', title: 'A4', sub: '21 × 29,7 cm' },
            { id: 'F4', title: 'F4 / Folio', sub: '21,5 × 33 cm' },
            { id: 'Legal', title: 'Legal', sub: '21,6 × 35,6 cm' },
            { id: 'Custom', title: 'Kustom', sub: 'Atur mm' },
          ] as const
        ).map((ps) => (
          <button
            key={ps.id}
            type="button"
            onClick={() => {
              onPaperSizeChange(ps.id);
              onPageConfigChange({ ...pageConfig, paperSize: ps.id });
            }}
            className={`px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
              paperSize === ps.id
                ? 'border-[#0B4EA2] bg-sky-50 text-[#0B4EA2]'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-bold leading-tight">{ps.title}</div>
            <div className="text-[10px] opacity-80">{ps.sub}</div>
          </button>
        ))}
      </div>

      {paperSize === 'Custom' && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Lebar Kertas (mm)</label>
            <input
              type="number"
              min={120}
              max={420}
              value={pageConfig.customWidthMm ?? 215}
              onChange={(e) => onPageConfigChange({ ...pageConfig, customWidthMm: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-600 mb-1">Tinggi Kertas (mm)</label>
            <input
              type="number"
              min={150}
              max={450}
              value={pageConfig.customHeightMm ?? 330}
              onChange={(e) => onPageConfigChange({ ...pageConfig, customHeightMm: Number(e.target.value) })}
              className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Orientasi</label>
          <select
            value={pageConfig.orientation}
            onChange={(e) =>
              onPageConfigChange({ ...pageConfig, orientation: e.target.value as 'portrait' | 'landscape' })
            }
            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Font Isi (pt)</label>
          <input
            type="number"
            step={0.5}
            min={9}
            max={14}
            value={pageConfig.fontSizePt ?? 11}
            onChange={(e) => onPageConfigChange({ ...pageConfig, fontSizePt: Number(e.target.value) })}
            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Spasi Baris</label>
          <input
            type="number"
            step={0.05}
            min={1.1}
            max={2.0}
            value={pageConfig.lineHeight ?? 1.4}
            onChange={(e) => onPageConfigChange({ ...pageConfig, lineHeight: Number(e.target.value) })}
            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white font-mono"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Varian Layout</label>
          <select
            value={pageConfig.layoutVariant || 'standard'}
            onChange={(e) =>
              onPageConfigChange({
                ...pageConfig,
                layoutVariant: e.target.value as LetterPageConfig['layoutVariant'],
              })
            }
            className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="standard">Standar Resmi</option>
            <option value="photo_mutasi">Format Mutasi (Foto 1)</option>
            <option value="photo_crm">Format Klarifikasi (Foto 2)</option>
            <option value="sp_siswa">Format SP Siswa</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block font-semibold text-slate-600 mb-1">Margin Halaman Atas / Kanan / Bawah / Kiri (mm)</label>
        <div className="grid grid-cols-4 gap-1.5 font-mono">
          <input
            type="number"
            min={6}
            max={40}
            value={pageConfig.marginTopMm}
            onChange={(e) => onPageConfigChange({ ...pageConfig, marginTopMm: Number(e.target.value) })}
            className="px-2 py-1 border border-slate-300 rounded bg-white text-center"
          />
          <input
            type="number"
            min={6}
            max={40}
            value={pageConfig.marginRightMm}
            onChange={(e) => onPageConfigChange({ ...pageConfig, marginRightMm: Number(e.target.value) })}
            className="px-2 py-1 border border-slate-300 rounded bg-white text-center"
          />
          <input
            type="number"
            min={6}
            max={40}
            value={pageConfig.marginBottomMm}
            onChange={(e) => onPageConfigChange({ ...pageConfig, marginBottomMm: Number(e.target.value) })}
            className="px-2 py-1 border border-slate-300 rounded bg-white text-center"
          />
          <input
            type="number"
            min={6}
            max={40}
            value={pageConfig.marginLeftMm}
            onChange={(e) => onPageConfigChange({ ...pageConfig, marginLeftMm: Number(e.target.value) })}
            className="px-2 py-1 border border-slate-300 rounded bg-white text-center"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Header Halaman Lanjutan (Hal 2+)</label>
          <input
            type="text"
            value={pageConfig.headerText || ''}
            onChange={(e) => onPageConfigChange({ ...pageConfig, headerText: e.target.value })}
            placeholder="Opsional, mis. Lampiran Surat Resmi"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-600 mb-1">Footer Halaman</label>
          <input
            type="text"
            value={pageConfig.footerText || ''}
            onChange={(e) => onPageConfigChange({ ...pageConfig, footerText: e.target.value })}
            placeholder="Opsional, mis. SDN Duri Kosambi 04 Pagi"
            className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-4 pt-1">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={kopFirstPageOnly}
            onChange={(e) => {
              onKopFirstPageOnlyChange(e.target.checked);
              onPageConfigChange({ ...pageConfig, kopFirstPageOnly: e.target.checked });
            }}
          />
          Kop Surat hanya di Halaman 1
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={pageConfig.showPageNumbers}
            onChange={(e) => onPageConfigChange({ ...pageConfig, showPageNumbers: e.target.checked })}
          />
          Tampilkan Nomor Halaman
        </label>
      </div>
    </div>
  );
};
