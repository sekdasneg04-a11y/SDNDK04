import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { apiFetch } from '../api/client';
import type { AuthUser } from '../types';
import {
  convertMmToUnit,
  convertUnitToMm,
  createDefaultPrintTemplate,
  DEFAULT_SUBJECT_TEACHER_COLUMNS,
  resolvePhysicalPaperDimensions,
  SUBJECT_TEACHER_COLUMN_LABELS,
  type PageOrientation,
  type PaperPreset,
  type PaperUnit,
  type PrintDocScope,
  type PrintTemplateConfig,
} from '../utils/printLayoutLogic';

interface PrintTemplateSettingsViewProps {
  user: AuthUser;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const SCOPES: Array<{ key: PrintDocScope; label: string }> = [
  { key: 'subject_teacher', label: 'Absensi Guru Mata Pelajaran' },
  { key: 'daily_student', label: 'Absensi Harian Siswa' },
  { key: 'homeroom', label: 'Absensi Wali Kelas' },
  { key: 'subject_recap', label: 'Rekap Pertemuan Mapel' },
  { key: 'custom_attendance', label: 'Daftar Hadir Khusus' },
];

export const PrintTemplateSettingsView: React.FC<PrintTemplateSettingsViewProps> = ({ notify }) => {
  const [activeScope, setActiveScope] = useState<PrintDocScope>('subject_teacher');
  const [templates, setTemplates] = useState<PrintTemplateConfig[]>([]);
  const [editing, setEditing] = useState<PrintTemplateConfig>(() => createDefaultPrintTemplate('subject_teacher'));
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);

  const loadTemplates = async (scope: PrintDocScope) => {
    try {
      const res = await apiFetch<{ items: PrintTemplateConfig[] }>(`/api/print-templates?scope=${scope}`);
      const list = res.items && res.items.length > 0 ? res.items : [createDefaultPrintTemplate(scope)];
      setTemplates(list);
      const def = list.find((t) => t.isDefault) || list[0];
      setEditing(def);
    } catch {
      const fallback = createDefaultPrintTemplate(scope);
      setTemplates([fallback]);
      setEditing(fallback);
    }
  };

  useEffect(() => {
    loadTemplates(activeScope);
  }, [activeScope]);

  const dims = resolvePhysicalPaperDimensions(editing);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch<{ item: PrintTemplateConfig; message: string }>(
        `/api/print-templates/${editing.id}`,
        {
          method: 'PUT',
          body: JSON.stringify(editing),
        },
      );
      setEditing(res.item);
      await loadTemplates(activeScope);
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTemplate = async () => {
    if (!newName.trim()) {
      notify('error', 'Masukkan nama template baru.');
      return;
    }
    try {
      const res = await apiFetch<{ item: PrintTemplateConfig; message: string }>('/api/print-templates', {
        method: 'POST',
        body: JSON.stringify({
          ...editing,
          id: undefined,
          name: newName.trim(),
          scopeKey: activeScope,
          isDefault: false,
        }),
      });
      setNewName('');
      await loadTemplates(activeScope);
      setEditing(res.item);
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleSetDefault = async () => {
    try {
      for (const item of templates) {
        await apiFetch(`/api/print-templates/${item.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...item, isDefault: item.id === editing.id }),
        });
      }
      await loadTemplates(activeScope);
      notify('success', `Template "${editing.name}" ditetapkan sebagai default.`);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleReset = async () => {
    try {
      const res = await apiFetch<{ item: PrintTemplateConfig; message: string }>(
        `/api/print-templates/${editing.id}/reset`,
        { method: 'POST' },
      );
      setEditing(res.item);
      await loadTemplates(activeScope);
      notify('success', res.message);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    if (id.startsWith('default_')) {
      notify('error', 'Template default sistem tidak boleh dihapus (gunakan Reset Default).');
      return;
    }
    try {
      await apiFetch(`/api/print-templates/${id}`, { method: 'DELETE' });
      await loadTemplates(activeScope);
      notify('success', 'Template cetak berhasil dihapus.');
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pengaturan Template Cetak &amp; Ukuran Kertas</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Atur template cetak terpisah per jenis dokumen dengan dukungan ukuran kertas A4, F4/Folio, dan Custom dalam orientasi Portrait atau Landscape.
          </p>
        </div>
      </div>

      {/* Scope Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex flex-wrap gap-1">
        {SCOPES.map((sc) => (
          <button
            key={sc.key}
            type="button"
            onClick={() => setActiveScope(sc.key)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeScope === sc.key ? 'bg-[#0B4EA2] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {sc.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left List of Templates */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-sm font-bold text-slate-900">Daftar Template Tersimpan</div>
            <div className="space-y-2">
              {templates.map((t) => (
                <div
                  key={t.id}
                  onClick={() => setEditing(t)}
                  className={`p-3 rounded-lg border cursor-pointer flex items-center justify-between gap-2 ${
                    editing.id === t.id ? 'bg-sky-50 border-[#0B4EA2]' : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#0B4EA2] shrink-0" />
                      {t.name}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {t.paperSize} · {t.orientation}
                      {t.isDefault ? ' · Default' : ''}
                    </div>
                  </div>
                  {!t.id.startsWith('default_') && (
                    <button
                      type="button"
                      aria-label="Hapus template"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(t.id);
                      }}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama template baru..."
                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={handleCreateTemplate}
                className="px-3 py-1.5 text-xs font-semibold bg-[#007D99] text-white rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat
              </button>
            </div>
          </div>
        </div>

        {/* Right Editor */}
        <form onSubmit={handleSave} className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">{editing.name}</h2>
              <div className="text-xs text-slate-500 font-mono">{dims.label}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSetDefault}
                className="px-3 py-1.5 text-xs font-semibold border border-emerald-300 bg-emerald-50 text-emerald-800 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Jadikan Default
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Template</label>
              <input
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ukuran Kertas</label>
              <select
                value={editing.paperSize}
                onChange={(e) => setEditing({ ...editing, paperSize: e.target.value as PaperPreset })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="A4">A4 (21 × 29,7 cm)</option>
                <option value="F4">F4 / Folio (21,5 × 33 cm)</option>
                <option value="Custom">Custom (Kustom)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Orientasi Kertas</label>
              <select
                value={editing.orientation}
                onChange={(e) => setEditing({ ...editing, orientation: e.target.value as PageOrientation })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="portrait">Portrait (Berdiri)</option>
                <option value="landscape">Landscape (Mendatar)</option>
              </select>
            </div>
          </div>

          {(editing.paperSize === 'F4' || editing.paperSize === 'Custom') && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Satuan Ukuran</label>
                <select
                  value={editing.unit}
                  onChange={(e) => setEditing({ ...editing, unit: e.target.value as PaperUnit })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-mono"
                >
                  <option value="cm">Centimeter (cm)</option>
                  <option value="mm">Milimeter (mm)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lebar ({editing.unit})</label>
                <input
                  type="number"
                  step={editing.unit === 'cm' ? 0.1 : 1}
                  value={convertMmToUnit(editing.paperSize === 'F4' ? editing.f4WidthMm : editing.customWidthMm, editing.unit)}
                  onChange={(e) => {
                    const mm = convertUnitToMm(Number(e.target.value), editing.unit);
                    setEditing((p) => (p.paperSize === 'F4' ? { ...p, f4WidthMm: mm } : { ...p, customWidthMm: mm }));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tinggi ({editing.unit})</label>
                <input
                  type="number"
                  step={editing.unit === 'cm' ? 0.1 : 1}
                  value={convertMmToUnit(editing.paperSize === 'F4' ? editing.f4HeightMm : editing.customHeightMm, editing.unit)}
                  onChange={(e) => {
                    const mm = convertUnitToMm(Number(e.target.value), editing.unit);
                    setEditing((p) => (p.paperSize === 'F4' ? { ...p, f4HeightMm: mm } : { ...p, customHeightMm: mm }));
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono bg-white"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Margin Atas (mm)</label>
              <input type="number" min={4} max={40} value={editing.marginTopMm} onChange={(e) => setEditing({ ...editing, marginTopMm: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Margin Kanan (mm)</label>
              <input type="number" min={4} max={40} value={editing.marginRightMm} onChange={(e) => setEditing({ ...editing, marginRightMm: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Margin Bawah (mm)</label>
              <input type="number" min={4} max={40} value={editing.marginBottomMm} onChange={(e) => setEditing({ ...editing, marginBottomMm: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Margin Kiri (mm)</label>
              <input type="number" min={4} max={40} value={editing.marginLeftMm} onChange={(e) => setEditing({ ...editing, marginLeftMm: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jenis Huruf</label>
              <select value={editing.fontFamily} onChange={(e) => setEditing({ ...editing, fontFamily: e.target.value as PrintTemplateConfig['fontFamily'] })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="times">Times New Roman</option>
                <option value="sans">Sans-Serif</option>
                <option value="serif">Serif Klasik</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ukuran Huruf (pt)</label>
              <input type="number" step={0.5} min={6.5} max={14} value={editing.fontSizePt} onChange={(e) => setEditing({ ...editing, fontSizePt: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tinggi Baris (px)</label>
              <input type="number" min={14} max={42} value={editing.rowHeightPx} onChange={(e) => setEditing({ ...editing, rowHeightPx: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Skala (%)</label>
              <input type="number" min={65} max={115} value={editing.scalePercent} onChange={(e) => setEditing({ ...editing, scalePercent: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={editing.repeatHeader} onChange={(e) => setEditing({ ...editing, repeatHeader: e.target.checked })} />
              Ulangi header kolom pada halaman sambungan
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={editing.showTotals} onChange={(e) => setEditing({ ...editing, showTotals: e.target.checked })} />
              Tampilkan rekap jumlah
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={editing.showSignatures} onChange={(e) => setEditing({ ...editing, showSignatures: e.target.checked })} />
              Tampilkan tanda tangan
            </label>
          </div>

          {(activeScope === 'subject_teacher' || activeScope === 'subject_recap') && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-700">Kolom yang Dicetak (Daftar Hadir Guru Mapel)</div>
              <div className="flex flex-wrap gap-3 text-xs">
                {DEFAULT_SUBJECT_TEACHER_COLUMNS.map((c) => {
                  const checked = editing.visibleColumns.includes(c);
                  return (
                    <label key={c} className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setEditing((prev) => ({
                            ...prev,
                            visibleColumns: checked
                              ? prev.visibleColumns.filter((x) => x !== c)
                              : DEFAULT_SUBJECT_TEACHER_COLUMNS.filter((x) => x === c || prev.visibleColumns.includes(x)),
                          }))
                        }
                      />
                      {SUBJECT_TEACHER_COLUMN_LABELS[c]}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 text-sm font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Template Cetak'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
