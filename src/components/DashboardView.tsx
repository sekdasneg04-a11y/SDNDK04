import React, { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import {
  AlertTriangle,
  Archive,
  Building2,
  CalendarCheck,
  CalendarOff,
  FilePlus2,
  FolderPlus,
  GraduationCap,
  Inbox,
  MailPlus,
  Send,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiFetch, formatDateId } from '../api/client';
import type { AuthUser, ModuleKey, SchoolSettings } from '../types';

interface DashboardData {
  todayISO: string;
  isWeekendToday?: boolean;
  todayHoliday?: { title: string; holiday_type: string } | null;
  stats: {
    totalArchives: number;
    totalIncoming: number;
    totalOutgoing: number;
    outgoingDraftCount?: number;
    outgoingFinalCount?: number;
    totalStudents: number;
    totalTeachersStaff?: number;
    totalClasses?: number;
    totalUsers: number;
    unfilledClassesCount?: number;
    todayHadir: number;
    todaySakit: number;
    todayIzin: number;
    todayAlpha: number;
  };
  unfilledClassesToday?: Array<{ id: number; name: string }>;
  upcomingHolidays?: Array<{
    id: number;
    title: string;
    start_date: string;
    end_date: string;
    holiday_type: string;
    scope: string;
  }>;
  charts: {
    lettersMonthly: { labels: string[]; incoming: number[]; outgoing: number[] };
    archivesActivity: { labels: string[]; uploads: number[]; byCategory: Array<{ category: string; count: number }> };
    attendanceStatusMonth: { hadir: number; sakit: number; izin: number; alpha: number };
    attendanceByClass: Array<{ class_name: string; hadir: number; sakit: number; izin: number; alpha: number }>;
  };
  recentActivities: Array<{
    id: number;
    user_name: string;
    role_name: string;
    action: string;
    module: string;
    details: string | null;
    created_at: string;
  }>;
}

interface DashboardViewProps {
  user: AuthUser;
  settings: SchoolSettings;
  onNavigate: (mod: ModuleKey) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ user, settings, onNavigate }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const lettersChartRef = useRef<HTMLCanvasElement | null>(null);
  const attendanceClassChartRef = useRef<HTMLCanvasElement | null>(null);
  const attendancePieChartRef = useRef<HTMLCanvasElement | null>(null);
  const archiveChartRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardData>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!data) return;
    const instances: Chart[] = [];

    if (lettersChartRef.current) {
      instances.push(
        new Chart(lettersChartRef.current, {
          type: 'bar',
          data: {
            labels: data.charts.lettersMonthly.labels,
            datasets: [
              {
                label: 'Surat Masuk',
                data: data.charts.lettersMonthly.incoming,
                backgroundColor: '#007D99',
                borderRadius: 4,
              },
              {
                label: 'Surat Keluar',
                data: data.charts.lettersMonthly.outgoing,
                backgroundColor: '#0B4EA2',
                borderRadius: 4,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
          },
        }),
      );
    }

    if (attendanceClassChartRef.current) {
      instances.push(
        new Chart(attendanceClassChartRef.current, {
          type: 'bar',
          data: {
            labels: data.charts.attendanceByClass.map((c) => `Kls ${c.class_name}`),
            datasets: [
              { label: 'Hadir', data: data.charts.attendanceByClass.map((c) => c.hadir), backgroundColor: '#16A34A' },
              { label: 'Sakit', data: data.charts.attendanceByClass.map((c) => c.sakit), backgroundColor: '#D97706' },
              { label: 'Izin', data: data.charts.attendanceByClass.map((c) => c.izin), backgroundColor: '#0284C7' },
              { label: 'Alpha', data: data.charts.attendanceByClass.map((c) => c.alpha), backgroundColor: '#DC2626' },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
            scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } } },
          },
        }),
      );
    }

    if (attendancePieChartRef.current) {
      const m = data.charts.attendanceStatusMonth;
      instances.push(
        new Chart(attendancePieChartRef.current, {
          type: 'doughnut',
          data: {
            labels: ['Hadir (H)', 'Sakit (S)', 'Izin (I)', 'Alpha (A)'],
            datasets: [
              {
                data: [m.hadir, m.sakit, m.izin, m.alpha],
                backgroundColor: ['#16A34A', '#D97706', '#0284C7', '#DC2626'],
                borderWidth: 1,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
          },
        }),
      );
    }

    if (archiveChartRef.current) {
      instances.push(
        new Chart(archiveChartRef.current, {
          type: 'line',
          data: {
            labels: data.charts.archivesActivity.labels,
            datasets: [
              {
                label: 'Dokumen Diunggah',
                data: data.charts.archivesActivity.uploads,
                borderColor: '#0B4EA2',
                backgroundColor: 'rgba(11, 78, 162, 0.12)',
                fill: true,
                tension: 0.3,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
          },
        }),
      );
    }

    return () => {
      instances.forEach((c) => c.destroy());
    };
  }, [data]);

  const can = (perm: string) => user.roleCode === 'admin' || user.permissions.includes(perm);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700">
        Gagal memuat dashboard: {error || 'Data tidak tersedia.'}
      </div>
    );
  }

  const statCards: Array<{
    label: string;
    value: number;
    subtext?: string;
    icon: React.ComponentType<{ className?: string }>;
    target: ModuleKey;
  }> = [
    { label: 'Siswa Aktif Terdaftar', value: data.stats.totalStudents, icon: GraduationCap, target: 'students' },
    {
      label: 'Guru & Tendik Aktif',
      value: data.stats.totalTeachersStaff ?? 0,
      icon: UserCheck,
      target: 'master-data',
    },
    {
      label: 'Rombel / Kelas Aktif',
      value: data.stats.totalClasses ?? 0,
      icon: Building2,
      target: 'master-data',
    },
    { label: 'Akun Pengguna Aktif', value: data.stats.totalUsers, icon: Users, target: 'users' },
    { label: 'Total Arsip Tersimpan', value: data.stats.totalArchives, icon: Archive, target: 'archives' },
    { label: 'Total Surat Masuk', value: data.stats.totalIncoming, icon: Inbox, target: 'incoming-letters' },
    {
      label: 'Total Surat Keluar',
      value: data.stats.totalOutgoing,
      subtext: `${data.stats.outgoingFinalCount ?? 0} Final · ${data.stats.outgoingDraftCount ?? 0} Draft`,
      icon: Send,
      target: 'outgoing-letters',
    },
    {
      label: 'Absensi Belum Diisi Hari Ini',
      value: data.stats.unfilledClassesCount ?? 0,
      subtext: data.todayHoliday
        ? 'Hari libur kalender'
        : data.isWeekendToday
          ? 'Akhir pekan'
          : (data.stats.unfilledClassesCount ?? 0) === 0
            ? 'Semua kelas sudah terisi'
            : 'Kelas perlu pengisian',
      icon: CalendarCheck,
      target: 'attendance-daily',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header & Official School Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={settings.logo_path || '/assets/logo-jaya-raya.jpg'}
              alt="Logo Sekolah"
              className="w-14 h-14 object-contain shrink-0"
            />
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                Dashboard Administrasi Sekolah
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                {settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI'} ·{' '}
                <span className="font-mono tabular-nums font-medium text-slate-800">
                  NPSN {settings.npsn || '20202080'}
                </span>{' '}
                · {formatDateId(data.todayISO)}
              </p>
            </div>
          </div>
        </div>

        {/* Shortcut Actions */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
          {can('archives.manage') && (
            <button
              type="button"
              onClick={() => onNavigate('archives')}
              className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#0B4EA2]" />
              Tambah Arsip
            </button>
          )}
          {can('incoming.manage') && (
            <button
              type="button"
              onClick={() => onNavigate('incoming-letters')}
              className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <MailPlus className="w-3.5 h-3.5 text-[#007D99]" />
              Catat Surat Masuk
            </button>
          )}
          {can('outgoing.create') && (
            <button
              type="button"
              onClick={() => onNavigate('compose-letter')}
              className="px-3.5 py-2 text-xs font-semibold bg-[#0B4EA2] hover:bg-[#083D82] text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Buat Surat Keluar
            </button>
          )}
          {can('attendance.manage') && (
            <button
              type="button"
              onClick={() => onNavigate('attendance-daily')}
              className="px-3.5 py-2 text-xs font-semibold bg-[#007D99] hover:bg-[#00667D] text-white rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              Input Absensi
            </button>
          )}
          {can('students.manage') && (
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#0B4EA2]" />
              Tambah Data Siswa
            </button>
          )}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onNavigate(c.target)}
              className="text-left bg-white border border-slate-200 hover:border-[#0B4EA2]/50 rounded-xl p-4 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium">
                <span>{c.label}</span>
                <Icon className="w-4 h-4 text-[#0B4EA2]" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900">
                {c.value}
              </div>
              {c.subtext && <div className="text-[11px] text-slate-500 mt-0.5">{c.subtext}</div>}
            </button>
          );
        })}
      </div>

      {/* Holiday or Unfilled Attendance Alert */}
      {data.todayHoliday ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-amber-900">
          <div className="flex items-center gap-2.5">
            <CalendarOff className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              Hari ini tercatat sebagai <strong>{data.todayHoliday.holiday_type}</strong>: {data.todayHoliday.title}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance-holidays')}
            className="text-xs font-semibold text-amber-800 hover:underline self-start sm:self-auto cursor-pointer"
          >
            Lihat Kalender Libur →
          </button>
        </div>
      ) : (
        (data.unfilledClassesToday?.length ?? 0) > 0 && (
          <div className="bg-sky-50/80 border border-sky-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-start gap-2.5 text-sm text-slate-800">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-slate-900">
                  {data.unfilledClassesToday!.length} kelas belum mengisi absensi harian hari ini
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {data.unfilledClassesToday!.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => onNavigate('attendance-daily')}
                      className="px-2 py-0.5 text-xs font-semibold bg-white border border-sky-200 hover:border-[#0B4EA2] text-[#0B4EA2] rounded cursor-pointer"
                    >
                      Kelas {cls.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance-daily')}
              className="text-xs font-semibold text-[#0B4EA2] hover:underline shrink-0 self-start lg:self-center cursor-pointer"
            >
              Isi Absensi Sekarang →
            </button>
          </div>
        )
      )}

      {/* Today's Attendance Summary Row */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Kehadiran Siswa Hari Ini</h2>
            <p className="text-xs text-slate-500">
              Rekapitulasi langsung dari sesi absensi tanggal {formatDateId(data.todayISO)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance-daily')}
            className="text-xs font-semibold text-[#0B4EA2] hover:underline self-start sm:self-auto cursor-pointer"
          >
            Buka Daftar Hadir Bulanan →
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
            <div className="text-xs font-medium text-emerald-800">Total Siswa Hadir (H)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
              {data.stats.todayHadir}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-amber-50/70 border border-amber-200/80">
            <div className="text-xs font-medium text-amber-800">Total Siswa Sakit (S)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
              {data.stats.todaySakit}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-sky-50/70 border border-sky-200/80">
            <div className="text-xs font-medium text-sky-800">Total Siswa Izin (I)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-sky-700 mt-1">
              {data.stats.todayIzin}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-red-50/70 border border-red-200/80">
            <div className="text-xs font-medium text-red-800">Total Siswa Alpha (A)</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
              {data.stats.todayAlpha}
            </div>
          </div>
        </div>
      </div>

      {/* 4 Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Surat Masuk &amp; Surat Keluar per Bulan</h3>
          <p className="text-xs text-slate-500 mb-4">Perbandingan volume persuratan 6 bulan terakhir</p>
          <div className="h-64">
            <canvas ref={lettersChartRef} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Rekapitulasi Absensi Siswa per Kelas</h3>
          <p className="text-xs text-slate-500 mb-4">Akumulasi catatan kehadiran bulan berjalan</p>
          <div className="h-64">
            <canvas ref={attendanceClassChartRef} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Perbandingan Status Kehadiran</h3>
          <p className="text-xs text-slate-500 mb-4">Distribusi status Hadir, Sakit, Izin, dan Alpha bulan ini</p>
          <div className="h-64">
            <canvas ref={attendancePieChartRef} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Aktivitas Pengelolaan Arsip</h3>
          <p className="text-xs text-slate-500 mb-4">Jumlah dokumen arsip yang diunggah per bulan</p>
          <div className="h-64">
            <canvas ref={archiveChartRef} />
          </div>
        </div>
      </div>

      {/* Upcoming Holidays & Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Kalender Libur &amp; Kegiatan</h2>
              <p className="text-xs text-slate-500">Agenda libur resmi &amp; kegiatan sekolah mendatang</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance-holidays')}
              className="text-xs font-semibold text-[#0B4EA2] hover:underline cursor-pointer"
            >
              Kelola →
            </button>
          </div>
          {!data.upcomingHolidays || data.upcomingHolidays.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">Belum ada jadwal libur/kegiatan mendatang.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingHolidays.map((h) => (
                <div key={h.id} className="py-3">
                  <div className="text-sm font-semibold text-slate-900">{h.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {formatDateId(h.start_date)}
                    {h.end_date !== h.start_date ? ` – ${formatDateId(h.end_date)}` : ''} · {h.holiday_type}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Aktivitas Terbaru</h2>
              <p className="text-xs text-slate-500">Catatan aktivitas pengguna secara real-time di sistem</p>
            </div>
            {can('logs.view') && (
              <button
                type="button"
                onClick={() => onNavigate('activity-logs')}
                className="text-xs font-semibold text-[#0B4EA2] hover:underline cursor-pointer"
              >
                Lihat Semua Log →
              </button>
            )}
          </div>

          {data.recentActivities.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">Belum ada aktivitas tercatat.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentActivities.map((act) => (
                <div key={act.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <div>
                    <div className="text-sm text-slate-900 font-medium">
                      {act.user_name} <span className="text-slate-400">·</span>{' '}
                      <span className="font-normal text-slate-700">{act.action}</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {act.module}
                      {act.details ? ` · ${act.details}` : ''}
                    </div>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                    {act.created_at}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
