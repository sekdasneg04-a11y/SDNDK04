import React, { useEffect, useState } from 'react';
import { Archive, Inbox, Search, Send, Users } from 'lucide-react';
import { apiFetch, formatDateId } from '../api/client';
import type { ModuleKey } from '../types';

export interface GlobalSearchResults {
  archives: Array<{ id: number; title: string; document_number: string | null; document_date: string | null; category_name: string | null }>;
  incoming_letters: Array<{ id: number; agenda_number: string; letter_number: string; subject: string; origin: string; received_date: string; status: string }>;
  outgoing_letters: Array<{ id: number; letter_number: string | null; letter_type: string; subject: string; recipient_name: string | null; letter_date: string; status: string }>;
  students: Array<{ id: number; nis: string; nisn: string | null; full_name: string; status: string; class_name: string | null }>;
  total: number;
}

interface GlobalSearchViewProps {
  initialQuery: string;
  onNavigate: (mod: ModuleKey) => void;
}

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({ initialQuery, onNavigate }) => {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<GlobalSearchResults | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      setResults(null);
      return;
    }
    const timer = setTimeout(() => {
      setLoading(true);
      apiFetch<GlobalSearchResults>(`/api/search?q=${encodeURIComponent(clean)}&limit=25`)
        .then(setResults)
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h1 className="text-xl font-bold text-slate-900">Pencarian Global</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Cari arsip dokumen, nomor surat, perihal, nama siswa, NIS, NISN, atau kategori sesuai hak akses akun Anda.
        </p>
        <div className="mt-4 relative max-w-2xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik kata kunci pencarian (nama siswa, NIS, nomor surat, perihal, judul arsip)..."
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B4EA2]/20"
          />
        </div>
      </div>

      {loading && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
          Mencari data...
        </div>
      )}

      {!loading && results && results.total === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Tidak ditemukan data yang cocok dengan kata kunci &ldquo;{query}&rdquo;.
        </div>
      )}

      {!loading && results && results.total > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {results.students.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                  <Users className="w-4 h-4 text-[#0B4EA2]" /> Data Siswa ({results.students.length})
                </h2>
                <button type="button" onClick={() => onNavigate('students')} className="text-xs text-[#0B4EA2] hover:underline cursor-pointer">
                  Buka Data Siswa →
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {results.students.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onNavigate('students')}
                    className="w-full text-left py-2.5 hover:bg-slate-50 px-2 rounded cursor-pointer"
                  >
                    <div className="font-semibold text-slate-900">{s.full_name}</div>
                    <div className="text-slate-500 font-mono">
                      NIS: {s.nis} · NISN: {s.nisn || '-'} · Kelas {s.class_name || '-'} · {s.status}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.archives.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                  <Archive className="w-4 h-4 text-[#007D99]" /> Arsip Dokumen ({results.archives.length})
                </h2>
                <button type="button" onClick={() => onNavigate('archives')} className="text-xs text-[#0B4EA2] hover:underline cursor-pointer">
                  Buka Manajemen Arsip →
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {results.archives.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onNavigate('archives')}
                    className="w-full text-left py-2.5 hover:bg-slate-50 px-2 rounded cursor-pointer"
                  >
                    <div className="font-semibold text-slate-900">{a.title}</div>
                    <div className="text-slate-500">
                      {a.document_number || 'Tanpa Nomor'} · {a.category_name || 'Umum'} · {formatDateId(a.document_date)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.incoming_letters.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                  <Inbox className="w-4 h-4 text-[#007D99]" /> Surat Masuk ({results.incoming_letters.length})
                </h2>
                <button type="button" onClick={() => onNavigate('incoming-letters')} className="text-xs text-[#0B4EA2] hover:underline cursor-pointer">
                  Buka Surat Masuk →
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {results.incoming_letters.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onNavigate('incoming-letters')}
                    className="w-full text-left py-2.5 hover:bg-slate-50 px-2 rounded cursor-pointer"
                  >
                    <div className="font-semibold text-slate-900">{m.subject}</div>
                    <div className="text-slate-500">
                      <span className="font-mono">{m.agenda_number}</span> · {m.origin} · {m.status}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.outgoing_letters.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
                  <Send className="w-4 h-4 text-[#0B4EA2]" /> Surat Keluar ({results.outgoing_letters.length})
                </h2>
                <button type="button" onClick={() => onNavigate('outgoing-letters')} className="text-xs text-[#0B4EA2] hover:underline cursor-pointer">
                  Buka Surat Keluar →
                </button>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {results.outgoing_letters.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => onNavigate('outgoing-letters')}
                    className="w-full text-left py-2.5 hover:bg-slate-50 px-2 rounded cursor-pointer"
                  >
                    <div className="font-semibold text-slate-900">{k.subject}</div>
                    <div className="text-slate-500">
                      <span className="font-mono">{k.letter_number || 'Draft'}</span> · {k.letter_type} · {k.status}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
