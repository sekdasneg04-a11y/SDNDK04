import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Archive,
  BarChart3,
  Bell,
  BookOpenCheck,
  Building2,
  CalendarCheck,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  DatabaseBackup,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  PenTool,
  Printer,
  Search,
  Send,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, getAuthToken, setAuthToken } from './api/client';
import { auth } from './lib/firebase';
import { ActivityLogsView } from './components/ActivityLogsView';
import { ArchivesView } from './components/ArchivesView';
import { AttendanceCustomView } from './components/AttendanceCustomView';
import { AttendanceDailyView } from './components/AttendanceDailyView';
import { AttendanceHistoryView } from './components/AttendanceHistoryView';
import { AttendanceReportsView } from './components/AttendanceReportsView';
import { AttendanceSubjectView } from './components/AttendanceSubjectView';
import { BackupRestoreView } from './components/BackupRestoreView';
import { ComposeLetterView } from './components/ComposeLetterView';
import { DashboardView } from './components/DashboardView';
import { GlobalSearchView, type GlobalSearchResults } from './components/GlobalSearchView';
import { HolidayCalendarView } from './components/HolidayCalendarView';
import { IncomingLettersView } from './components/IncomingLettersView';
import { LetterheadManagerView } from './components/LetterheadManagerView';
import { LoginView } from './components/LoginView';
import { MasterDataView } from './components/MasterDataView';
import { OutgoingLettersView } from './components/OutgoingLettersView';
import { PrintTemplateSettingsView } from './components/PrintTemplateSettingsView';
import { SettingsView } from './components/SettingsView';
import { SignatureSettingsView } from './components/SignatureSettingsView';
import { StudentsView } from './components/StudentsView';
import { SubjectTeacherRecapView } from './components/SubjectTeacherRecapView';
import { UsersView } from './components/UsersView';
import type { AuthUser, ModuleKey, OutgoingLetter, SchoolSettings, ToastMessage } from './types';

interface NavItem {
  key: ModuleKey;
  label: string;
  section: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string | string[];
}

const NAV_ITEMS: NavItem[] = [
  // Primary Modules
  { key: 'dashboard', label: 'Dashboard', section: 'Utama', icon: LayoutDashboard, permission: 'dashboard.view' },
  { key: 'teachers', label: 'Data Guru', section: 'Data Master', icon: GraduationCap, permission: 'teachers.view' },
  { key: 'classes', label: 'Data Kelas', section: 'Data Master', icon: Building2, permission: 'teachers.view' },
  { key: 'master-data', label: 'Pusat Data Master', section: 'Data Master', icon: Users, permission: 'teachers.view' },
  { key: 'students', label: 'Data Siswa & Leger', section: 'Data Master', icon: Users, permission: 'students.view' },

  // Attendance Modules
  { key: 'attendance-daily', label: 'Absensi Harian', section: 'Absensi', icon: CalendarCheck, permission: 'attendance.view' },
  { key: 'attendance-homeroom', label: 'Absensi Wali Kelas', section: 'Absensi', icon: UserCheck, permission: 'attendance.view' },
  { key: 'attendance-subject', label: 'Absensi Guru Mata Pelajaran', section: 'Absensi', icon: BookOpenCheck, permission: 'attendance.subject.view' },
  { key: 'attendance-subject-recap', label: 'Rekap Absensi Guru Mata Pelajaran', section: 'Absensi', icon: BarChart3, permission: 'attendance.subject.view' },
  { key: 'attendance-history', label: 'Riwayat Absensi', section: 'Absensi', icon: History, permission: 'attendance.view' },
  { key: 'attendance-custom', label: 'Absensi Khusus', section: 'Absensi', icon: ClipboardCheck, permission: 'attendance.custom.view' },
  { key: 'attendance-holidays', label: 'Kalender Libur', section: 'Absensi', icon: CalendarOff, permission: 'holidays.view' },
  { key: 'attendance-reports', label: 'Laporan Absensi Siswa', section: 'Absensi', icon: FileSpreadsheet, permission: 'attendance.view' },

  // Print & Signature Configurations
  { key: 'signature-settings', label: 'Pengaturan Tanda Tangan', section: 'Cetak & Tanda Tangan', icon: PenTool, permission: 'settings.manage' },
  { key: 'print-templates', label: 'Pengaturan Template Cetak', section: 'Cetak & Tanda Tangan', icon: Printer, permission: 'settings.manage' },

  // Letters & Archives
  { key: 'compose-letter', label: 'Buat Surat', section: 'Surat & Arsip', icon: FilePlus2, permission: 'outgoing.create' },
  { key: 'outgoing-letters', label: 'Surat Keluar', section: 'Surat & Arsip', icon: Send, permission: 'outgoing.view' },
  { key: 'letterheads', label: 'Pengaturan Kop Surat', section: 'Surat & Arsip', icon: FileText, permission: ['letterheads.manage', 'settings.manage'] },
  { key: 'archives', label: 'Manajemen Arsip', section: 'Surat & Arsip', icon: Archive, permission: 'archives.view' },
  { key: 'incoming-letters', label: 'Surat Masuk', section: 'Surat & Arsip', icon: Inbox, permission: 'incoming.view' },
  { key: 'global-search', label: 'Pencarian Global', section: 'Surat & Arsip', icon: Search },

  // System Settings
  { key: 'users', label: 'Manajemen Pengguna', section: 'Sistem', icon: UserCog, permission: 'users.manage' },
  { key: 'backups', label: 'Backup & Restore', section: 'Sistem', icon: DatabaseBackup, permission: 'backups.manage' },
  { key: 'activity-logs', label: 'Riwayat Aktivitas', section: 'Sistem', icon: ClipboardList, permission: 'logs.view' },
  { key: 'settings', label: 'Pengaturan Aplikasi', section: 'Sistem', icon: Settings, permission: 'settings.manage' },
];

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMsg: error.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMsg;
      try {
        const parsed = JSON.parse(this.state.errorMsg) as { error?: string };
        if (parsed?.error) friendly = `Akses database terbatas: ${parsed.error}`;
      } catch {
        // leave as-is
      }
      return (
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Terjadi Kendala Akses Data</h2>
            <p className="text-sm text-slate-600">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-sm font-semibold bg-[#0B4EA2] text-white rounded-lg cursor-pointer"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [booting, setBooting] = useState(true);
  const [authError, setAuthError] = useState('');
  const [googleLoginEnabled, setGoogleLoginEnabled] = useState(true);
  const [schoolInfo, setSchoolInfo] = useState({
    school_name: 'SD NEGERI DURI KOSAMBI 04 PAGI',
    npsn: '20202080',
    jenjang: 'SD',
    status_sekolah: 'Negeri',
    logo_path: '/assets/logo-jaya-raya.jpg',
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [settings, setSettings] = useState<SchoolSettings>({});

  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [studentsInitialTab, setStudentsInitialTab] = useState<'students' | 'leger'>('students');
  const [archivesInitialTab, setArchivesInitialTab] = useState<'school' | 'private'>('school');
  const [editingLetter, setEditingLetter] = useState<OutgoingLetter | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Header Global Search
  const [headerSearch, setHeaderSearch] = useState('');
  const [headerResults, setHeaderResults] = useState<GlobalSearchResults | null>(null);
  const [showHeaderDropdown, setShowHeaderDropdown] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Notifications & Profile Menu
  const [showNotif, setShowNotif] = useState(false);
  const [notifs, setNotifs] = useState<Array<{ id: number; action: string; module: string; created_at: string }>>([]);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showSchoolModal, setShowSchoolModal] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser && !getAuthToken().startsWith('sddk1.')) {
          const token = await firebaseUser.getIdToken();
          setAuthToken(token);
        } else if (!firebaseUser && !getAuthToken().startsWith('sddk1.')) {
          setAuthToken('');
        }

        const status = await apiFetch<{
          authenticated?: boolean;
          googleLoginEnabled?: boolean;
          authError?: string | null;
          user?: AuthUser | null;
          settings?: SchoolSettings | null;
          school: typeof schoolInfo;
        }>('/api/auth/status');

        if (!active) return;
        setSchoolInfo(status.school);
        if (typeof status.googleLoginEnabled === 'boolean') {
          setGoogleLoginEnabled(status.googleLoginEnabled);
        }

        if (status.authenticated && status.user) {
          setUser(status.user);
          setAuthError('');
          if (status.settings) setSettings(status.settings);
        } else {
          setUser(null);
          if (status.authError) {
            setAuthError(status.authError);
          }
        }
      } catch (err) {
        if (active) {
          setAuthError((err as Error).message || 'Gagal memuat status aplikasi.');
        }
      } finally {
        if (active) setBooting(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Header debounced search
  useEffect(() => {
    if (!user) return;
    const clean = headerSearch.trim();
    if (!clean) {
      setHeaderResults(null);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch<GlobalSearchResults>(`/api/search?q=${encodeURIComponent(clean)}&limit=5`)
        .then((res) => {
          setHeaderResults(res);
          setShowHeaderDropdown(true);
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [headerSearch, user]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowHeaderDropdown(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleAuthenticated = async (authUser: AuthUser, loadedSettings?: SchoolSettings | null) => {
    setUser(authUser);
    setAuthError('');
    if (loadedSettings) {
      setSettings(loadedSettings);
      return;
    }
    try {
      const res = await apiFetch<{ settings: SchoolSettings }>('/api/settings');
      setSettings(res.settings);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await signOut(auth).catch(() => {});
    setAuthToken('');
    setUser(null);
    setAuthError('');
    setShowProfileMenu(false);
    setActiveModule('dashboard');
  };

  const toggleNotif = async () => {
    const next = !showNotif;
    setShowNotif(next);
    setShowProfileMenu(false);
    if (next && user) {
      try {
        const res = await apiFetch<{ recentActivities: Array<{ id: number; action: string; module: string; created_at: string }> }>('/api/dashboard');
        setNotifs(res.recentActivities.slice(0, 6));
      } catch {
        setNotifs([]);
      }
    }
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FA] text-sm text-slate-600">
        Memuat Sistem Informasi Administrasi Sekolah...
      </div>
    );
  }

  if (!user) {
    return (
      <AppErrorBoundary>
        <LoginView
          schoolInfo={schoolInfo}
          googleLoginEnabled={googleLoginEnabled}
          initialError={authError}
          onAuthenticated={handleAuthenticated}
        />
      </AppErrorBoundary>
    );
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (!item.permission || user.roleCode === 'admin') return true;
    if (Array.isArray(item.permission)) {
      return item.permission.some((p) => user.permissions.includes(p));
    }
    return user.permissions.includes(item.permission);
  });

  const navSections: Array<{ section: string; items: NavItem[] }> = [];
  for (const item of visibleNavItems) {
    let grp = navSections.find((g) => g.section === item.section);
    if (!grp) {
      grp = { section: item.section, items: [] };
      navSections.push(grp);
    }
    grp.items.push(item);
  }

  const navigateTo = (mod: ModuleKey) => {
    if (mod !== 'compose-letter') setEditingLetter(null);
    if (mod === 'students') setStudentsInitialTab('students');
    if (mod === 'archives') setArchivesInitialTab('school');
    setActiveModule(mod);
    setMobileMenuOpen(false);
    setShowHeaderDropdown(false);
  };

  const activeNav = NAV_ITEMS.find((n) => n.key === activeModule);
  const logoSrc = settings.logo_path || schoolInfo.logo_path || '/assets/logo-jaya-raya.jpg';

  return (
    <AppErrorBoundary>
      <div className="min-h-screen bg-[#F5F7FA] flex flex-col lg:flex-row">
        {/* Mobile Overlay */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Left Sidebar */}
        <aside
          className={`no-print fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0B4EA2] text-white flex flex-col transition-all duration-200 shrink-0 ${
            sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[272px]'
          } ${mobileMenuOpen ? 'translate-x-0 w-[272px]' : '-translate-x-full lg:translate-x-0'}`}
        >
          {/* Brand Top */}
          <div className="p-4 border-b border-white/15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-white p-1 shrink-0 flex items-center justify-center">
                <img
                  src={logoSrc}
                  alt="Logo Sekolah"
                  className="w-8 h-8 object-contain"
                />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight truncate">
                    {settings.school_name || 'SDN DURI KOSAMBI 04 PAGI'}
                  </div>
                  <div className="text-[11px] font-mono text-sky-200 mt-0.5">
                    NPSN {settings.npsn || '20202080'}
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label="Tutup menu"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1 text-white/80 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav aria-label="Menu Utama" className="flex-1 overflow-y-auto py-2 px-2.5 space-y-2">
            {navSections.map((group) => (
              <div key={group.section} className="space-y-0.5">
                {!sidebarCollapsed && (
                  <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-200/80">
                    {group.section}
                  </div>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={item.label}
                      onClick={() => navigateTo(item.key)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white text-[#0B4EA2] font-semibold shadow-sm'
                          : 'text-sky-100 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Collapse Toggle (Desktop) */}
          <div className="hidden lg:flex p-2 border-t border-white/15 justify-end">
            <button
              type="button"
              aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Buka menu navigasi"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="hidden md:block truncate">
                <div className="text-sm font-bold text-slate-900 truncate">
                  SISTEM INFORMASI ADMINISTRASI SEKOLAH
                </div>
                <div className="text-[11px] text-slate-500 font-mono">
                  {settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI'} · NPSN {settings.npsn || '20202080'}
                </div>
              </div>
            </div>

            {/* Global Search Input */}
            <div ref={searchBoxRef} className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Pencarian global"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && headerSearch.trim()) {
                    navigateTo('global-search');
                  }
                }}
                placeholder="Cari arsip, surat, siswa, NIS..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0B4EA2]/20"
              />

              {showHeaderDropdown && headerResults && headerSearch.trim() && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50 max-h-96 overflow-y-auto space-y-2.5 text-xs">
                  {headerResults.total === 0 ? (
                    <div className="text-slate-500 text-center py-3">Tidak ada hasil yang cocok.</div>
                  ) : (
                    <>
                      {headerResults.students.length > 0 && (
                        <div>
                          <div className="font-bold text-slate-500 uppercase text-[10px] mb-1">Siswa</div>
                          {headerResults.students.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => navigateTo('students')}
                              className="w-full text-left py-1.5 px-2 hover:bg-slate-50 rounded block cursor-pointer"
                            >
                              <span className="font-semibold text-slate-900">{s.full_name}</span> ·{' '}
                              <span className="font-mono text-slate-500">NIS {s.nis}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {headerResults.archives.length > 0 && (
                        <div>
                          <div className="font-bold text-slate-500 uppercase text-[10px] mb-1">Arsip</div>
                          {headerResults.archives.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => navigateTo('archives')}
                              className="w-full text-left py-1.5 px-2 hover:bg-slate-50 rounded block cursor-pointer"
                            >
                              <span className="font-semibold text-slate-900">{a.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {headerResults.incoming_letters.length > 0 && (
                        <div>
                          <div className="font-bold text-slate-500 uppercase text-[10px] mb-1">Surat Masuk</div>
                          {headerResults.incoming_letters.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => navigateTo('incoming-letters')}
                              className="w-full text-left py-1.5 px-2 hover:bg-slate-50 rounded block cursor-pointer"
                            >
                              <span className="font-mono font-semibold">{m.agenda_number}</span> · {m.subject}
                            </button>
                          ))}
                        </div>
                      )}
                      {headerResults.outgoing_letters.length > 0 && (
                        <div>
                          <div className="font-bold text-slate-500 uppercase text-[10px] mb-1">Surat Keluar</div>
                          {headerResults.outgoing_letters.map((k) => (
                            <button
                              key={k.id}
                              type="button"
                              onClick={() => navigateTo('outgoing-letters')}
                              className="w-full text-left py-1.5 px-2 hover:bg-slate-50 rounded block cursor-pointer"
                            >
                              <span className="font-mono font-semibold">{k.letter_number || 'Draft'}</span> · {k.subject}
                            </button>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => navigateTo('global-search')}
                        className="w-full py-1.5 text-center font-semibold text-[#0B4EA2] hover:bg-slate-50 rounded border-t border-slate-100 cursor-pointer"
                      >
                        Lihat Semua Hasil Pencarian →
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right Header Controls */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  aria-label="Notifikasi aktivitas"
                  onClick={toggleNotif}
                  className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                </button>
                {showNotif && (
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg p-3 z-50">
                    <div className="font-bold text-xs text-slate-900 pb-2 border-b border-slate-100">
                      Aktivitas Sistem Terbaru
                    </div>
                    <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto text-xs">
                      {notifs.length === 0 ? (
                        <div className="py-4 text-center text-slate-500">Belum ada notifikasi.</div>
                      ) : (
                        notifs.map((n) => (
                          <div key={n.id} className="py-2">
                            <div className="font-medium text-slate-800">{n.action}</div>
                            <div className="text-slate-500 text-[11px]">
                              {n.module} · {n.created_at}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu((v) => !v);
                    setShowNotif(false);
                  }}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-[#0B4EA2] text-white text-xs font-bold flex items-center justify-center">
                    {user.fullName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="hidden sm:block text-left">
                    <div className="text-xs font-semibold text-slate-900 leading-tight max-w-[130px] truncate">
                      {user.fullName}
                    </div>
                    <div className="text-[10px] text-slate-500">{user.roleName}</div>
                  </div>
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 mt-2 w-60 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50 text-xs">
                    <div className="px-3.5 py-2 border-b border-slate-100">
                      <div className="font-bold text-slate-900 truncate">{user.fullName}</div>
                      <div className="text-slate-500 truncate">{user.email || `@${user.username}`} · {user.roleName}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        setShowSchoolModal(true);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0B4EA2]" />
                      Profil Sekolah (NPSN {settings.npsn || '20202080'})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        setArchivesInitialTab('private');
                        setActiveModule('archives');
                        setMobileMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#007D99]" />
                      Draft Pribadi Saya
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-3.5 py-2 hover:bg-red-50 text-red-600 flex items-center gap-2 border-t border-slate-100 mt-1 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Logout
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                title="Logout"
                aria-label="Logout"
                onClick={handleLogout}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-lg text-slate-700 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </header>

          {/* Breadcrumb */}
          <div className="no-print px-4 sm:px-6 pt-4 text-xs text-slate-500 flex items-center gap-1.5">
            <button type="button" onClick={() => navigateTo('dashboard')} className="hover:text-[#0B4EA2] cursor-pointer">
              Beranda
            </button>
            <span>/</span>
            <span className="font-semibold text-slate-800">{activeNav?.label}</span>
          </div>

          {/* Main Content Viewport */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
            {activeModule === 'dashboard' && (
              <DashboardView user={user} settings={settings} onNavigate={navigateTo} />
            )}
            {activeModule === 'teachers' && (
              <MasterDataView user={user} initialTab="teachers" onNavigate={navigateTo} notify={notify} />
            )}
            {activeModule === 'classes' && (
              <MasterDataView user={user} initialTab="homerooms" onNavigate={navigateTo} notify={notify} />
            )}
            {activeModule === 'master-data' && (
              <MasterDataView user={user} initialTab="teachers" onNavigate={navigateTo} notify={notify} />
            )}
            {activeModule === 'archives' && (
              <ArchivesView user={user} initialTab={archivesInitialTab} notify={notify} />
            )}
            {activeModule === 'incoming-letters' && (
              <IncomingLettersView user={user} settings={settings} notify={notify} />
            )}
            {activeModule === 'outgoing-letters' && (
              <OutgoingLettersView
                user={user}
                settings={settings}
                onComposeNew={() => {
                  setEditingLetter(null);
                  setActiveModule('compose-letter');
                }}
                onEditLetter={(letter) => {
                  setEditingLetter(letter);
                  setActiveModule('compose-letter');
                }}
                notify={notify}
              />
            )}
            {activeModule === 'compose-letter' && (
              <ComposeLetterView
                user={user}
                settings={settings}
                editingLetter={editingLetter}
                onSaved={() => setActiveModule('outgoing-letters')}
                notify={notify}
              />
            )}
            {activeModule === 'letterheads' && (
              <LetterheadManagerView user={user} settings={settings} notify={notify} />
            )}
            {activeModule === 'students' && (
              <StudentsView user={user} initialTab={studentsInitialTab} notify={notify} />
            )}
            {(activeModule === 'attendance-daily' || activeModule === 'attendance-homeroom') && (
              <AttendanceDailyView
                user={user}
                settings={settings}
                viewMode={activeModule === 'attendance-homeroom' ? 'homeroom' : 'daily'}
                notify={notify}
              />
            )}
            {activeModule === 'attendance-subject' && (
              <AttendanceSubjectView user={user} settings={settings} notify={notify} />
            )}
            {activeModule === 'attendance-subject-recap' && (
              <SubjectTeacherRecapView user={user} settings={settings} notify={notify} />
            )}
            {activeModule === 'attendance-history' && (
              <AttendanceHistoryView user={user} notify={notify} />
            )}
            {activeModule === 'attendance-custom' && (
              <AttendanceCustomView user={user} notify={notify} />
            )}
            {activeModule === 'attendance-holidays' && (
              <HolidayCalendarView user={user} notify={notify} />
            )}
            {activeModule === 'attendance-reports' && (
              <AttendanceReportsView
                user={user}
                settings={settings}
                onOpenLeger={() => {
                  setStudentsInitialTab('leger');
                  setActiveModule('students');
                }}
                notify={notify}
              />
            )}
            {activeModule === 'signature-settings' && (
              <SignatureSettingsView user={user} settings={settings} notify={notify} />
            )}
            {activeModule === 'print-templates' && (
              <PrintTemplateSettingsView user={user} notify={notify} />
            )}
            {activeModule === 'global-search' && (
              <GlobalSearchView initialQuery={headerSearch} onNavigate={navigateTo} />
            )}
            {activeModule === 'users' && <UsersView currentUser={user} notify={notify} />}
            {activeModule === 'backups' && <BackupRestoreView notify={notify} />}
            {activeModule === 'activity-logs' && <ActivityLogsView />}
            {activeModule === 'settings' && (
              <SettingsView
                user={user}
                settings={settings}
                onSettingsUpdated={(next) => {
                  setSettings(next);
                  setGoogleLoginEnabled(next.google_login_enabled !== '0');
                }}
                onNavigate={navigateTo}
                notify={notify}
              />
            )}
          </main>
        </div>

        {/* School Official Info Modal */}
        {showSchoolModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl border border-slate-200 w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">Identitas Resmi Sekolah</h3>
                <button type="button" onClick={() => setShowSchoolModal(false)} className="p-1 text-slate-500 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-4">
                <img src={logoSrc} alt="Logo Sekolah" className="w-16 h-16 object-contain" />
                <div>
                  <div className="font-bold text-slate-900">{settings.school_name}</div>
                  <div className="text-xs font-mono text-[#0B4EA2] font-semibold mt-0.5">
                    NPSN : {settings.npsn || '20202080'}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Jenjang {settings.jenjang || 'SD'} · Status {settings.status_sekolah || 'Negeri'}
                  </div>
                </div>
              </div>
              <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-100">
                <div><strong>Alamat:</strong> {settings.address}</div>
                <div><strong>Telepon:</strong> {settings.phone}</div>
                <div><strong>Email:</strong> {settings.email}</div>
                <div><strong>Kepala Sekolah:</strong> {settings.signer_name} (NIP. {settings.signer_nip})</div>
              </div>
            </div>
          </div>
        )}

        {/* Toasts */}
        <div className="no-print fixed bottom-5 right-5 z-50 space-y-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
                t.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : t.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      </div>
    </AppErrorBoundary>
  );
}

export default App;
