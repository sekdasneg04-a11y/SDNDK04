import { auth } from '../lib/firebase';
import type { PrintTemplateConfig } from '../utils/printLayoutLogic';

let inMemoryToken = '';

export function setAuthToken(token: string): void {
  inMemoryToken = token;
}

export function getAuthToken(): string {
  return inMemoryToken;
}

async function resolveBearerToken(): Promise<string> {
  if (inMemoryToken && inMemoryToken.startsWith('sddk1.')) {
    return inMemoryToken;
  }
  if (auth.currentUser) {
    try {
      const fresh = await auth.currentUser.getIdToken();
      if (fresh) {
        inMemoryToken = fresh;
        return fresh;
      }
    } catch {
      // fall back to inMemoryToken
    }
  }
  return inMemoryToken;
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = await resolveBearerToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errMsg = `Permintaan gagal (${res.status})`;
    if (contentType.includes('application/json')) {
      try {
        const errJson = (await res.json()) as { error?: string; message?: string };
        errMsg = errJson.error || errJson.message || errMsg;
      } catch {
        // ignore parse failure
      }
    } else {
      try {
        const text = await res.text();
        if (text && text.length < 300) errMsg = text;
      } catch {
        // ignore
      }
    }
    throw new Error(errMsg);
  }

  if (res.status === 204) {
    return {} as T;
  }
  return (await res.json()) as T;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

async function fetchAuthenticatedBlob(url: string): Promise<{ blob: Blob; filename: string | null }> {
  const token = await resolveBearerToken();
  const headers = new Headers();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    let errMsg = 'Gagal mengunduh berkas.';
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errMsg = json.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
  const disp = res.headers.get('content-disposition') || '';
  const match = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(disp);
  const filename = match ? decodeURIComponent(match[1].replace(/"/g, '').trim()) : null;
  const blob = await res.blob();
  return { blob, filename };
}

export async function downloadFileAuthenticated(url: string, fallbackName: string): Promise<void> {
  const { blob, filename } = await fetchAuthenticatedBlob(url);
  triggerBlobDownload(blob, filename || fallbackName);
}

export async function fetchPreviewBlobUrl(url: string): Promise<string> {
  const { blob } = await fetchAuthenticatedBlob(url);
  return URL.createObjectURL(blob);
}

export async function downloadSubjectTeacherPdfDirect(payload: {
  template: PrintTemplateConfig;
  teacherId?: number | null;
  subjectId?: number | null;
  classId?: number | null;
  month?: number | null;
  year?: number | null;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (payload.teacherId) qs.set('teacher_id', String(payload.teacherId));
  if (payload.subjectId) qs.set('subject_id', String(payload.subjectId));
  if (payload.classId) qs.set('class_id', String(payload.classId));
  if (payload.month) qs.set('month', String(payload.month));
  if (payload.year) qs.set('year', String(payload.year));
  if (payload.template.id) qs.set('template_id', payload.template.id);
  await downloadFileAuthenticated(
    `/api/subject-teacher-meetings/export-pdf?${qs.toString()}`,
    `Daftar_Hadir_Guru_Mapel_${payload.template.paperSize}_${payload.template.orientation}.pdf`,
  );
}

export async function downloadDailyAttendancePdfDirect(payload: {
  template: PrintTemplateConfig;
  classId: number;
  academicYearId: number;
  semester: string;
  year: number;
  month: number;
}): Promise<void> {
  const qs = new URLSearchParams({
    class_id: String(payload.classId),
    academic_year_id: String(payload.academicYearId),
    semester: payload.semester,
    year: String(payload.year),
    month: String(payload.month),
  });
  await downloadFileAuthenticated(
    `/api/attendance/export-pdf?${qs.toString()}`,
    `Daftar_Hadir_Kelas_${payload.template.paperSize}_${payload.template.orientation}.pdf`,
  );
}

async function downloadAuthenticatedPostBlob(url: string, body: unknown, fallbackName: string): Promise<void> {
  const token = await resolveBearerToken();
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let errMsg = 'Gagal mengekspor dokumen.';
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errMsg = json.error;
    } catch {
      // ignore
    }
    throw new Error(errMsg);
  }
  const blob = await res.blob();
  triggerBlobDownload(blob, fallbackName);
}

export async function downloadSubjectStudentDocPdf(payload: unknown, filename: string): Promise<void> {
  await downloadAuthenticatedPostBlob('/api/render/pdf/subject-student-doc', payload, filename);
}

export async function downloadSubjectStudentDocExcel(payload: unknown, filename: string): Promise<void> {
  await downloadAuthenticatedPostBlob('/api/render/excel/subject-student-doc', payload, filename);
}

export function formatDateId(isoDate: string | null | undefined): string {
  if (!isoDate) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ];
  const m = Number(match[2]);
  if (m < 1 || m > 12) return isoDate;
  return `${Number(match[3])} ${months[m - 1]} ${match[1]}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
