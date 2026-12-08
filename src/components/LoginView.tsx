import React, { useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../api/client';
import { auth, googleAuthProvider } from '../lib/firebase';
import type { AuthUser, SchoolSettings } from '../types';

interface LoginViewProps {
  schoolInfo: {
    school_name: string;
    npsn: string;
    jenjang: string;
    status_sekolah: string;
    logo_path: string;
  };
  googleLoginEnabled?: boolean;
  initialError?: string;
  onAuthenticated: (user: AuthUser, settings?: SchoolSettings | null) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Jendela login Google ditutup sebelum selesai. Silakan coba lagi.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser memblokir jendela login Google. Izinkan pop-up untuk situs ini lalu coba lagi.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet bermasalah. Periksa jaringan Anda lalu coba lagi.';
  }
  return (err as Error)?.message || 'Gagal masuk dengan akun Google.';
}

export const LoginView: React.FC<LoginViewProps> = ({
  schoolInfo,
  googleLoginEnabled = true,
  initialError = '',
  onAuthenticated,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loadingPassword, setLoadingPassword] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [error, setError] = useState(initialError);

  useEffect(() => {
    if (initialError) {
      setError(initialError);
    }
  }, [initialError]);

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError('Masukkan username/email dan kata sandi terlebih dahulu.');
      return;
    }
    setLoadingPassword(true);
    try {
      await signOut(auth).catch(() => {});
      const res = await apiFetch<{
        ok: boolean;
        token: string;
        user: AuthUser;
        settings?: SchoolSettings | null;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.settings ?? null);
    } catch (err) {
      setAuthToken('');
      setError((err as Error).message || 'Username atau kata sandi tidak valid.');
    } finally {
      setLoadingPassword(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoadingGoogle(true);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await credential.user.getIdToken();
      setAuthToken(idToken);

      const status = await apiFetch<{
        authenticated?: boolean;
        authError?: string | null;
        error?: string | null;
        user?: AuthUser | null;
        settings?: SchoolSettings | null;
      }>('/api/auth/status');

      if (!status.authenticated || !status.user) {
        await signOut(auth).catch(() => {});
        setAuthToken('');
        setError(
          status.authError ||
            status.error ||
            'Email Google Anda belum didaftarkan oleh Administrator atau akun tidak aktif.',
        );
        return;
      }

      onAuthenticated(status.user, status.settings ?? null);
    } catch (err) {
      await signOut(auth).catch(() => {});
      setAuthToken('');
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoadingGoogle(false);
    }
  };

  const isBusy = loadingPassword || loadingGoogle;

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-[940px] bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Official School Identity Panel */}
        <div className="md:col-span-5 bg-[#0B4EA2] text-white p-8 flex flex-col justify-between">
          <div>
            <div className="bg-white/95 rounded-xl p-3 w-24 h-24 flex items-center justify-center shadow-sm mb-6">
              <img
                src={schoolInfo.logo_path || '/assets/logo-jaya-raya.jpg'}
                alt={`Logo Resmi ${schoolInfo.school_name}`}
                className="w-20 h-20 object-contain"
              />
            </div>

            <p className="text-xs font-medium tracking-wider uppercase text-sky-200 mb-2">
              Sistem Informasi Administrasi Sekolah
            </p>
            <h1 className="text-2xl font-bold leading-snug text-white">
              {schoolInfo.school_name}
            </h1>
            <div className="mt-4 pt-4 border-t border-white/15 space-y-1.5 text-sm text-sky-100 font-mono tabular-nums">
              <div>NPSN : {schoolInfo.npsn}</div>
              <div>
                Jenjang : {schoolInfo.jenjang} · Status : {schoolInfo.status_sekolah}
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 text-xs text-sky-100/90 leading-relaxed">
            Platform terpadu pengelolaan arsip digital, surat resmi A4/F4, data siswa, absensi harian wali kelas, dan absensi siswa guru mata pelajaran siap cetak.
          </div>
        </div>

        {/* Right Sign-In Panel (Username/Password + Registered Google Auth) */}
        <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-slate-900">Masuk ke Aplikasi Sekolah</h2>
            <p className="text-sm text-slate-500 mt-1 leading-relaxed">
              Gunakan <strong>Username &amp; Kata Sandi</strong> atau akun <strong>Google</strong> yang telah didaftarkan oleh Administrator di Manajemen Pengguna.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handlePasswordLogin} className="space-y-3.5">
            <div>
              <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700 mb-1">
                Username atau Email Terdaftar
              </label>
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                disabled={isBusy}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username (mis. admin, kelas1a) atau email"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B4EA2]/25 focus:border-[#0B4EA2]"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={isBusy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B4EA2]/25 focus:border-[#0B4EA2]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full py-2.5 px-5 bg-[#0B4EA2] hover:bg-[#083D82] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <KeyRound className="w-4 h-4" />
              <span>{loadingPassword ? 'Memverifikasi Akun...' : 'Masuk dengan Username & Kata Sandi'}</span>
            </button>
          </form>

          <div className="relative my-5 flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink-0 mx-3 text-xs font-medium text-slate-400 uppercase tracking-wider">
              atau
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {googleLoginEnabled ? (
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={handleGoogleLogin}
                className="w-full py-2.5 px-5 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 border border-slate-300 text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-3 cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{loadingGoogle ? 'Memverifikasi Akun Google...' : 'Masuk dengan Akun Google'}</span>
              </button>
              <p className="text-[11px] text-slate-500 text-center">
                Hanya berlaku bagi email Google yang sudah didaftarkan oleh Administrator di Manajemen Pengguna.
              </p>
            </div>
          ) : (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              Login Google sedang dinonaktifkan sementara oleh Administrator sekolah. Silakan gunakan Username &amp; Kata Sandi.
            </div>
          )}

          <div className="mt-5 p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#0B4EA2] shrink-0 mt-0.5" />
            <div>
              Seluruh data absensi siswa guru mata pelajaran, absensi wali kelas, arsip digital, surat resmi, dan template cetak tersimpan permanen di Cloud SQL PostgreSQL.
            </div>
          </div>
        </div>
      </div>

      <p className="mt-6 text-xs text-slate-500 text-center">
        © {new Date().getFullYear()} {schoolInfo.school_name} · NPSN {schoolInfo.npsn}
      </p>
    </div>
  );
};
