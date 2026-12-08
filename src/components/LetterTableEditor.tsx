import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Merge,
  Minus,
  Plus,
  Table2,
  Trash2,
  Users,
} from 'lucide-react';
import type { LetterTableColumn, LetterTableData } from '../types';

interface LetterTableEditorProps {
  tableData: LetterTableData;
  onChange: (next: LetterTableData) => void;
  onOpenStudentPicker: () => void;
  onOpenTeacherPicker: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function clampLetterTableRowCount(n: number): number {
  if (!Number.isFinite(n)) return 5;
  return Math.max(1, Math.min(60, Math.round(n)));
}

export function normalizeLetterTableRows(
  rows: Array<Record<string, string>>,
  columns: LetterTableColumn[],
  targetCount: number,
): Array<Record<string, string>> {
  const count = clampLetterTableRowCount(targetCount);
  return Array.from({ length: count }, (_, idx) => {
    const src = rows[idx] || {};
    const out: Record<string, string> = {};
    for (const col of columns) {
      out[col.key] = src[col.key] ?? '';
    }
    return out;
  });
}

export const LetterTableEditor: React.FC<LetterTableEditorProps> = ({
  tableData,
  onChange,
  onOpenStudentPicker,
  onOpenTeacherPicker,
  notify,
}) => {
  const [showColumnConfig, setShowColumnConfig] = useState(false);
  const [showStyleConfig, setShowStyleConfig] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{ row: number; colKey: string; colIdx: number } | null>(null);
  const [mergeSpan, setMergeSpan] = useState({ rowspan: 1, colspan: 2 });

  const handleRowCountChange = (nextRaw: number) => {
    const nextCount = clampLetterTableRowCount(nextRaw);
    onChange({
      ...tableData,
      rowCount: nextCount,
      rows: normalizeLetterTableRows(tableData.rows, tableData.columns, nextCount),
    });
  };

  const handleDeleteRow = (rowIdx: number) => {
    if (tableData.rows.length <= 1) {
      notify('info', 'Minimal 1 baris tabel.');
      return;
    }
    const nextRows = tableData.rows.filter((_, idx) => idx !== rowIdx);
    onChange({
      ...tableData,
      rowCount: nextRows.length,
      rows: normalizeLetterTableRows(nextRows, tableData.columns, nextRows.length),
    });
  };

  const handleCellChange = (rowIdx: number, colKey: string, val: string) => {
    onChange({
      ...tableData,
      rows: tableData.rows.map((r, i) => (i === rowIdx ? { ...r, [colKey]: val } : r)),
    });
  };

  const handleAddColumn = () => {
    if (tableData.columns.length >= 12) {
      notify('info', 'Maksimal 12 kolom tabel.');
      return;
    }
    const newKey = `kolom_${Date.now().toString().slice(-4)}`;
    const newCol: LetterTableColumn = {
      key: newKey,
      label: 'Kolom Baru',
      widthWeight: 1.5,
      widthPercent: Math.round(100 / (tableData.columns.length + 1)),
      align: 'left',
    };
    onChange({
      ...tableData,
      columns: [...tableData.columns, newCol],
      rows: tableData.rows.map((r) => ({ ...r, [newKey]: '' })),
    });
  };

  const handleRemoveColumn = (colIdx: number) => {
    if (tableData.columns.length <= 2) {
      notify('info', 'Minimal 2 kolom selain nomor urut.');
      return;
    }
    const removedKey = tableData.columns[colIdx].key;
    onChange({
      ...tableData,
      columns: tableData.columns.filter((_, i) => i !== colIdx),
      rows: tableData.rows.map((r) => {
        const clone = { ...r };
        delete clone[removedKey];
        return clone;
      }),
    });
  };

  const toggleCellStyle = (patch: {
    bold?: boolean;
    italic?: boolean;
    align?: 'left' | 'center' | 'right';
    bgColor?: string | null;
  }) => {
    if (!selectedCell) return;
    const cellId = `${selectedCell.row}:${selectedCell.colIdx}`;
    const legacyId = `${selectedCell.row}:${selectedCell.colKey}`;
    const prevMap = tableData.cellStyles || {};
    const cur = prevMap[cellId] || prevMap[legacyId] || {};
    const nextCell = {
      ...cur,
      ...(patch.bold !== undefined ? { bold: !cur.bold } : {}),
      ...(patch.italic !== undefined ? { italic: !cur.italic } : {}),
      ...(patch.align !== undefined ? { align: patch.align } : {}),
      ...(patch.bgColor !== undefined ? { bgColor: patch.bgColor || undefined } : {}),
    };
    const nextMap = { ...prevMap, [cellId]: nextCell };
    if (legacyId !== cellId && nextMap[legacyId]) {
      delete nextMap[legacyId];
    }
    onChange({
      ...tableData,
      cellStyles: nextMap,
    });
  };

  const applyMergeCell = () => {
    if (!selectedCell) return;
    const rowspan = Math.max(1, Math.min(10, mergeSpan.rowspan));
    const colspan = Math.max(1, Math.min(tableData.columns.length - selectedCell.colIdx, mergeSpan.colspan));
    if (rowspan === 1 && colspan === 1) return;
    const existing = (tableData.mergedCells || []).filter(
      (m) => !(m.row === selectedCell.row && m.col === selectedCell.colIdx),
    );
    onChange({
      ...tableData,
      mergedCells: [...existing, { row: selectedCell.row, col: selectedCell.colIdx, rowspan, colspan }],
    });
    notify('success', `Sel digabung (${rowspan} baris × ${colspan} kolom).`);
  };

  const clearMergeCell = () => {
    if (!selectedCell) return;
    onChange({
      ...tableData,
      mergedCells: (tableData.mergedCells || []).filter(
        (m) => !(m.row === selectedCell.row && m.col === selectedCell.colIdx),
      ),
    });
  };

  return (
    <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={tableData.enabled}
            onChange={(e) =>
              onChange({
                ...tableData,
                enabled: e.target.checked,
                rows: normalizeLetterTableRows(tableData.rows, tableData.columns, tableData.rowCount || 5),
              })
            }
          />
          <Table2 className="w-4 h-4 text-[#0B4EA2]" />
          Sertakan Tabel di Dalam Surat (1–60 Baris)
        </label>

        {tableData.enabled && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenStudentPicker}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-md flex items-center gap-1 cursor-pointer"
            >
              <Users className="w-3 h-3" />
              Ambil Siswa
            </button>
            <button
              type="button"
              onClick={onOpenTeacherPicker}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-md flex items-center gap-1 cursor-pointer"
            >
              <Users className="w-3 h-3" />
              Ambil Guru
            </button>
            <button
              type="button"
              onClick={() => setShowColumnConfig((v) => !v)}
              className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              {showColumnConfig ? 'Tutup Kolom' : 'Kolom & Lebar'}
            </button>
            <button
              type="button"
              onClick={() => setShowStyleConfig((v) => !v)}
              className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
            >
              {showStyleConfig ? 'Tutup Gaya' : 'Gaya Tabel'}
            </button>
          </div>
        )}
      </div>

      {tableData.enabled && (
        <div className="space-y-3">
          {/* Row Count Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-xs font-semibold text-slate-700">Jumlah Baris Tabel (1–60)</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Kurangi baris tabel"
                disabled={tableData.rowCount <= 1}
                onClick={() => handleRowCountChange(tableData.rowCount - 1)}
                className="p-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="number"
                aria-label="Jumlah baris tabel"
                min={1}
                max={60}
                value={tableData.rowCount}
                onChange={(e) => handleRowCountChange(Number(e.target.value))}
                className="w-16 px-2 py-1 text-xs font-mono font-bold text-center border border-slate-300 rounded"
              />
              <button
                type="button"
                aria-label="Tambah baris tabel"
                disabled={tableData.rowCount >= 60}
                onClick={() => handleRowCountChange(tableData.rowCount + 1)}
                className="p-1.5 border border-slate-300 rounded bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Table Styling Controls */}
          {showStyleConfig && (
            <div className="bg-white border border-slate-200 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Gaya Garis</label>
                <select
                  value={tableData.borderStyle || 'solid'}
                  onChange={(e) =>
                    onChange({ ...tableData, borderStyle: e.target.value as 'solid' | 'minimal' | 'none' })
                  }
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                >
                  <option value="solid">Penuh (Grid Hitam)</option>
                  <option value="minimal">Minimal (Horizontal)</option>
                  <option value="none">Tanpa Garis</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Mode Lebar Kolom</label>
                <select
                  value={tableData.widthMode || 'auto'}
                  onChange={(e) =>
                    onChange({ ...tableData, widthMode: e.target.value as 'auto' | 'manual' })
                  }
                  className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                >
                  <option value="auto">Otomatis</option>
                  <option value="manual">Persentase Manual (%)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Ukuran Font (pt)</label>
                <input
                  type="number"
                  step={0.5}
                  min={7.5}
                  max={12}
                  value={tableData.fontSizePt ?? 9.5}
                  onChange={(e) => onChange({ ...tableData, fontSizePt: Number(e.target.value) })}
                  className="w-full px-2 py-1 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Padding Baris (px)</label>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={tableData.rowPaddingPx ?? 4}
                  onChange={(e) => onChange({ ...tableData, rowPaddingPx: Number(e.target.value) })}
                  className="w-full px-2 py-1 border border-slate-300 rounded font-mono"
                />
              </div>
              <div className="col-span-2 flex items-center gap-3 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tableData.showRowNumbers !== false}
                    onChange={(e) => onChange({ ...tableData, showRowNumbers: e.target.checked })}
                  />
                  Tampilkan Kolom No
                </label>
              </div>
              <div className="col-span-2 flex items-center gap-2">
                <span className="font-semibold text-slate-600">Warna Header:</span>
                <input
                  type="color"
                  value={tableData.headerBgColor || '#F1F5F9'}
                  onChange={(e) => onChange({ ...tableData, headerBgColor: e.target.value })}
                  className="w-8 h-6 border border-slate-300 rounded cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Column Customization */}
          {showColumnConfig && (
            <div className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">Kolom, Perataan &amp; Lebar (%)</span>
                <button
                  type="button"
                  onClick={handleAddColumn}
                  className="px-2 py-0.5 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                >
                  + Tambah Kolom
                </button>
              </div>
              <div className="space-y-1.5">
                {tableData.columns.map((col, cIdx) => (
                  <div key={col.key} className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={col.label}
                      onChange={(e) =>
                        onChange({
                          ...tableData,
                          columns: tableData.columns.map((c, idx) =>
                            idx === cIdx ? { ...c, label: e.target.value } : c,
                          ),
                        })
                      }
                      className="flex-1 min-w-[110px] px-2 py-1 text-xs border border-slate-300 rounded"
                    />
                    <select
                      value={col.align || 'left'}
                      onChange={(e) =>
                        onChange({
                          ...tableData,
                          columns: tableData.columns.map((c, idx) =>
                            idx === cIdx ? { ...c, align: e.target.value as 'left' | 'center' | 'right' } : c,
                          ),
                        })
                      }
                      className="px-1.5 py-1 text-xs border border-slate-300 rounded bg-white"
                    >
                      <option value="left">Kiri</option>
                      <option value="center">Tengah</option>
                      <option value="right">Kanan</option>
                    </select>
                    {tableData.widthMode === 'manual' && (
                      <input
                        type="number"
                        min={5}
                        max={70}
                        value={col.widthPercent ?? 20}
                        onChange={(e) =>
                          onChange({
                            ...tableData,
                            columns: tableData.columns.map((c, idx) =>
                              idx === cIdx ? { ...c, widthPercent: Number(e.target.value) } : c,
                            ),
                          })
                        }
                        title="Lebar kolom %"
                        className="w-14 px-1.5 py-1 text-xs border border-slate-300 rounded font-mono text-center"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveColumn(cIdx)}
                      title="Hapus kolom"
                      className="p-1 text-slate-500 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Selected Cell Formatting & Merge Toolbar */}
          {selectedCell && (
            <div className="bg-white border border-sky-200 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-semibold text-[#0B4EA2] mr-1">
                  Sel Baris {selectedCell.row + 1}:
                </span>
                <button type="button" onClick={() => toggleCellStyle({ bold: true })} className="p-1 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer" title="Tebal">
                  <Bold className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => toggleCellStyle({ italic: true })} className="p-1 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer" title="Miring">
                  <Italic className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => toggleCellStyle({ align: 'left' })} className="p-1 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer" title="Rata Kiri">
                  <AlignLeft className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => toggleCellStyle({ align: 'center' })} className="p-1 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer" title="Rata Tengah">
                  <AlignCenter className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => toggleCellStyle({ align: 'right' })} className="p-1 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer" title="Rata Kanan">
                  <AlignRight className="w-3 h-3" />
                </button>
                <input
                  type="color"
                  aria-label="Warna latar sel"
                  value={
                    tableData.cellStyles?.[`${selectedCell.row}:${selectedCell.colIdx}`]?.bgColor ||
                    tableData.cellStyles?.[`${selectedCell.row}:${selectedCell.colKey}`]?.bgColor ||
                    '#FFFFFF'
                  }
                  onChange={(e) => toggleCellStyle({ bgColor: e.target.value })}
                  title="Warna latar sel"
                  className="w-6 h-5 border border-slate-300 rounded cursor-pointer ml-1"
                />
                <button
                  type="button"
                  onClick={() => toggleCellStyle({ bgColor: null })}
                  className="px-1.5 py-0.5 border border-slate-200 rounded hover:bg-slate-100 text-slate-600 cursor-pointer"
                >
                  Reset Warna
                </button>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-slate-500">Gabung:</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={mergeSpan.rowspan}
                  onChange={(e) => setMergeSpan((p) => ({ ...p, rowspan: Number(e.target.value) }))}
                  className="w-10 px-1 py-0.5 border border-slate-300 rounded font-mono text-center"
                  title="Rowspan"
                />
                <span>×</span>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={mergeSpan.colspan}
                  onChange={(e) => setMergeSpan((p) => ({ ...p, colspan: Number(e.target.value) }))}
                  className="w-10 px-1 py-0.5 border border-slate-300 rounded font-mono text-center"
                  title="Colspan"
                />
                <button
                  type="button"
                  onClick={applyMergeCell}
                  className="px-2 py-0.5 bg-sky-50 border border-sky-200 text-[#0B4EA2] font-semibold rounded flex items-center gap-1 cursor-pointer"
                >
                  <Merge className="w-3 h-3" />
                  Gabung
                </button>
                {(tableData.mergedCells || []).some(
                  (m) => m.row === selectedCell.row && m.col === selectedCell.colIdx,
                ) && (
                  <button
                    type="button"
                    onClick={clearMergeCell}
                    className="px-2 py-0.5 bg-white border border-slate-300 text-slate-700 rounded cursor-pointer"
                  >
                    Pisah
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Compact Editable Grid */}
          <div className="max-h-64 overflow-auto border border-slate-300 rounded-lg bg-white">
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-100 z-10">
                <tr>
                  {tableData.showRowNumbers !== false && (
                    <th className="border-b border-r border-slate-300 px-1.5 py-1.5 text-center w-8">No</th>
                  )}
                  {tableData.columns.map((col) => (
                    <th key={col.key} className="border-b border-r border-slate-300 px-2 py-1.5 text-left min-w-[95px]">
                      {col.label}
                    </th>
                  ))}
                  <th className="border-b border-slate-300 px-1 py-1.5 text-center w-8" />
                </tr>
              </thead>
              <tbody>
                {tableData.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {tableData.showRowNumbers !== false && (
                      <td className="border-b border-r border-slate-200 px-1 py-1 text-center font-mono text-slate-500">
                        {rIdx + 1}
                      </td>
                    )}
                    {tableData.columns.map((col, cIdx) => (
                      <td key={col.key} className="border-b border-r border-slate-200 p-0.5">
                        <input
                          type="text"
                          value={row[col.key] || ''}
                          onFocus={() => setSelectedCell({ row: rIdx, colKey: col.key, colIdx: cIdx })}
                          onChange={(e) => handleCellChange(rIdx, col.key, e.target.value)}
                          className="w-full px-1.5 py-1 text-xs focus:outline-none focus:bg-sky-50"
                        />
                      </td>
                    ))}
                    <td className="border-b border-slate-200 text-center">
                      <button
                        type="button"
                        disabled={tableData.rows.length <= 1}
                        onClick={() => handleDeleteRow(rIdx)}
                        title="Hapus baris"
                        className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
