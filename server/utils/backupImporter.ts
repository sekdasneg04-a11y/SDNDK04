import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { sql } from 'drizzle-orm';
import { db } from '../../src/db/index.ts';
import {
  academicYears,
  activityLogs,
  archives,
  classes,
  customSheets,
  customTemplates,
  dailyAttendanceSessions,
  holidays,
  incomingLetters,
  legerSheets,
  letterheads,
  letterTemplates,
  outgoingLetters,
  printTemplates,
  rolesPermissions,
  schoolSettings,
  students,
  subjectAttendanceDocs,
  subjects,
  subjectTeacherMeetings,
  teachersStaff,
  teacherSubjectAssignments,
  users,
} from '../../src/db/schema.ts';
import { ALL_PERMISSIONS, DEFAULT_SCHOOL_SETTINGS, type AppDatabaseState } from '../../src/lib/seedData.ts';
import { createDefaultPrintTemplate } from '../../src/utils/printLayoutLogic.ts';
import { syncAllTeacherUsersToStaff } from './teacherSync.ts';
import { getJakartaNowISO } from './domain.ts';

export interface CloudSqlJsonV3Backup {
  roles?: Array<{ id: number; code: string; name: string; description?: string | null; updatedAt?: string }>;
  permissions?: Array<{ id: number; code: string; name: string; module?: string | null }>;
  rolePermissions?: Array<{ roleId: number; permissionId: number }>;
  users?: Array<{
    id: number;
    uid?: string | null;
    username: string;
    fullName: string;
    email?: string | null;
    nip?: string | null;
    position?: string | null;
    passwordHash?: string | null;
    roleId: number;
    assignedClassIds?: number[] | string | null;
    assignedSubjectIds?: number[] | string | null;
    avatarPath?: string | null;
    isActive?: number;
    createdAt?: string;
    updatedAt?: string;
  }>;
  academicYears?: Array<{
    id: number;
    name: string;
    activeSemester?: string;
    isActive?: number;
    startDate?: string | null;
    endDate?: string | null;
    updatedAt?: string;
  }>;
  classes?: Array<{
    id: number;
    name: string;
    gradeLevel: number;
    academicYearId: number;
    homeroomTeacher?: string | null;
    homeroomNip?: string | null;
    isActive?: number;
    isArchived?: number;
    updatedAt?: string;
  }>;
  students?: Array<{
    id: number;
    nis: string;
    nisn?: string | null;
    fullName: string;
    gender?: string;
    birthPlace?: string | null;
    birthDate?: string | null;
    classId?: number | null;
    academicYearId?: number;
    parentName?: string | null;
    fatherName?: string | null;
    motherName?: string | null;
    guardianName?: string | null;
    address?: string | null;
    parentPhone?: string | null;
    status?: string;
    updatedAt?: string;
  }>;
  teachersStaff?: Array<Record<string, unknown>>;
  subjects?: Array<{
    id: number;
    code: string;
    name: string;
    category?: string;
    isActive?: number;
    updatedAt?: string;
  }>;
  teacherSubjectAssignments?: Array<Record<string, unknown>>;
  schoolHolidays?: Array<Record<string, unknown>>;
  letterheads?: Array<Record<string, unknown>>;
  archives?: Array<Record<string, unknown>>;
  incomingLetters?: Array<Record<string, unknown>>;
  letterTemplates?: Array<Record<string, unknown>>;
  outgoingLetters?: Array<Record<string, unknown>>;
  attendanceSessions?: Array<{
    id: number;
    classId: number;
    academicYearId: number;
    semester?: string;
    sessionDate: string;
    isHoliday?: number;
    notes?: string | null;
    updatedAt?: string;
  }>;
  attendanceRecords?: Array<{
    id: number;
    sessionId: number;
    studentId: number;
    status: 'H' | 'S' | 'I' | 'A';
  }>;
  customAttendanceTemplates?: Array<Record<string, unknown>>;
  customAttendanceSheets?: Array<Record<string, unknown>>;
  attendancePrintSettings?: Array<Record<string, unknown>>;
  schoolSettings?: Array<{ settingKey: string; settingValue?: string | null; updatedAt?: string }>;
  activityLogs?: Array<Record<string, unknown>>;
}

export interface ParsedBackupPackage {
  format: 'cloudsql-json-v3' | 'sddk-state-v1';
  manifest: {
    app: string;
    npsn: string;
    created_at: string;
    file_count: number;
  };
  v3Data?: CloudSqlJsonV3Backup;
  v1State?: Partial<AppDatabaseState> & { subjectAttendanceDocs?: unknown[] };
  uploadedFiles: Map<string, { buffer: Buffer; mimeType: string }>;
}

export function parseNumberArrayField(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw.map(Number).filter(Number.isFinite);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map(Number).filter(Number.isFinite);
      }
    } catch {
      return trimmed
        .split(',')
        .map((s) => Number(s.trim()))
        .filter(Number.isFinite);
    }
  }
  return [];
}

function guessMimeType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'image/jpeg';
}

export function parseBackupBuffer(buffer: Buffer): ParsedBackupPackage {
  // Detect ZIP magic header PK\x03\x04
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
    const zip = new AdmZip(buffer);
    const entries = zip.getEntries();
    const jsonEntry =
      entries.find((e) => e.entryName === 'database/cloudsql_backup.json') ||
      entries.find((e) => e.entryName.endsWith('.json') && !e.entryName.endsWith('manifest.json') && !e.entryName.endsWith('_meta.json'));

    if (!jsonEntry) {
      throw new Error('File ZIP backup tidak berisi data database JSON.');
    }

    const manifestEntry = entries.find((e) => e.entryName === 'manifest.json');
    let manifestJson: Partial<ParsedBackupPackage['manifest']> = {};
    if (manifestEntry) {
      try {
        manifestJson = JSON.parse(manifestEntry.getData().toString('utf8'));
      } catch {
        // ignore invalid manifest
      }
    }

    const uploadedFiles = new Map<string, { buffer: Buffer; mimeType: string }>();
    for (const e of entries) {
      if (e.isDirectory) continue;
      if (e.entryName.startsWith('uploads/') && !e.entryName.endsWith('_meta.json')) {
        uploadedFiles.set(e.entryName, {
          buffer: e.getData(),
          mimeType: guessMimeType(e.entryName),
        });
      }
    }

    const parsedJson = JSON.parse(jsonEntry.getData().toString('utf8')) as CloudSqlJsonV3Backup & {
      state?: ParsedBackupPackage['v1State'];
      manifest?: ParsedBackupPackage['manifest'];
    };

    if (parsedJson.state && parsedJson.state.settings) {
      return {
        format: 'sddk-state-v1',
        manifest: parsedJson.manifest || {
          app: manifestJson.app || 'SD NEGERI DURI KOSAMBI 04 PAGI',
          npsn: manifestJson.npsn || '20102080',
          created_at: manifestJson.created_at || getJakartaNowISO(),
          file_count: parsedJson.state.students?.length || 0,
        },
        v1State: parsedJson.state,
        uploadedFiles,
      };
    }

    if (!Array.isArray(parsedJson.schoolSettings) && !Array.isArray(parsedJson.students) && !Array.isArray(parsedJson.users)) {
      throw new Error('Struktur JSON di dalam ZIP backup tidak dikenali.');
    }

    const settingsArr = parsedJson.schoolSettings || [];
    const schoolName = settingsArr.find((s) => s.settingKey === 'school_name')?.settingValue || manifestJson.app || 'SD NEGERI DURI KOSAMBI 04 PAGI';
    const npsn = settingsArr.find((s) => s.settingKey === 'npsn')?.settingValue || manifestJson.npsn || '20102080';

    return {
      format: 'cloudsql-json-v3',
      manifest: {
        app: schoolName,
        npsn,
        created_at: manifestJson.created_at || getJakartaNowISO(),
        file_count:
          (parsedJson.students?.length || 0) +
          (parsedJson.users?.length || 0) +
          (parsedJson.attendanceSessions?.length || 0) +
          uploadedFiles.size,
      },
      v3Data: parsedJson,
      uploadedFiles,
    };
  }

  // Plain JSON
  const parsed = JSON.parse(buffer.toString('utf8')) as CloudSqlJsonV3Backup & {
    state?: ParsedBackupPackage['v1State'];
    manifest?: ParsedBackupPackage['manifest'];
  };

  if (parsed.state && parsed.state.settings) {
    return {
      format: 'sddk-state-v1',
      manifest: parsed.manifest || {
        app: parsed.state.settings.school_name || 'SD NEGERI DURI KOSAMBI 04 PAGI',
        npsn: parsed.state.settings.npsn || '20102080',
        created_at: getJakartaNowISO(),
        file_count: parsed.state.students?.length || 0,
      },
      v1State: parsed.state,
      uploadedFiles: new Map(),
    };
  }

  if (Array.isArray(parsed.schoolSettings) || Array.isArray(parsed.students) || Array.isArray(parsed.users)) {
    const settingsArr = parsed.schoolSettings || [];
    const schoolName = settingsArr.find((s) => s.settingKey === 'school_name')?.settingValue || 'SD NEGERI DURI KOSAMBI 04 PAGI';
    const npsn = settingsArr.find((s) => s.settingKey === 'npsn')?.settingValue || '20102080';
    return {
      format: 'cloudsql-json-v3',
      manifest: {
        app: schoolName,
        npsn,
        created_at: getJakartaNowISO(),
        file_count: (parsed.students?.length || 0) + (parsed.users?.length || 0),
      },
      v3Data: parsed,
      uploadedFiles: new Map(),
    };
  }

  throw new Error('Struktur cadangan tidak lengkap atau format tidak dikenali.');
}

async function resetPgSequences(tx: typeof db) {
  const serialTables = [
    ['users', 'id'],
    ['academic_years', 'id'],
    ['classes', 'id'],
    ['subjects', 'id'],
    ['teachers_staff', 'id'],
    ['teacher_subject_assignments', 'id'],
    ['students', 'id'],
    ['subject_attendance_docs', 'id'],
    ['subject_teacher_meetings', 'id'],
    ['custom_templates', 'id'],
    ['custom_sheets', 'id'],
    ['holidays', 'id'],
    ['archives', 'id'],
    ['incoming_letters', 'id'],
    ['outgoing_letters', 'id'],
    ['letter_templates', 'id'],
    ['letterheads', 'id'],
    ['leger_sheets', 'id'],
    ['roles_permissions', 'role_id'],
    ['activity_logs', 'id'],
  ];
  for (const [table, col] of serialTables) {
    await tx.execute(
      sql.raw(
        `SELECT setval(pg_get_serial_sequence('${table}', '${col}'), COALESCE((SELECT MAX(${col}) FROM ${table}), 1), true)`,
      ),
    );
  }
}

export async function importCloudSqlV3Backup(pkg: ParsedBackupPackage): Promise<{
  studentsImported: number;
  classesImported: number;
  usersImported: number;
  teachersSynced: number;
  attendanceSessionsImported: number;
}> {
  const d = pkg.v3Data;
  if (!d) {
    throw new Error('Data backup cloudsql-json-v3 kosong.');
  }

  const now = getJakartaNowISO();

  // Persist extracted upload assets to public/uploads/* AND build data-URL map for permanent DB storage
  const dataUrlByUploadKey = new Map<string, string>();
  for (const [relPath, fileObj] of pkg.uploadedFiles.entries()) {
    const cleanRel = relPath.replace(/^\/+/, '');
    const dataUrl = `data:${fileObj.mimeType};base64,${fileObj.buffer.toString('base64')}`;
    dataUrlByUploadKey.set(cleanRel, dataUrl);
    dataUrlByUploadKey.set(`/${cleanRel}`, dataUrl);

    try {
      const targetDisk = path.resolve(process.cwd(), 'public', cleanRel);
      const publicRoot = path.resolve(process.cwd(), 'public');
      if (targetDisk.startsWith(publicRoot + path.sep)) {
        fs.mkdirSync(path.dirname(targetDisk), { recursive: true });
        fs.writeFileSync(targetDisk, fileObj.buffer);
      }
    } catch {
      // Non-fatal if container filesystem write fails; Data URL in DB still renders everywhere
    }
  }

  let studentsImported = 0;
  let classesImported = 0;
  let usersImported = 0;
  let teachersSynced = 0;
  let attendanceSessionsImported = 0;

  await db.transaction(async (tx) => {
    // 1. School settings (never persist internal_session_secret in settings table)
    await tx.delete(schoolSettings);
    const mergedSettings: Record<string, string> = { ...DEFAULT_SCHOOL_SETTINGS };
    for (const s of d.schoolSettings || []) {
      if (!s.settingKey || s.settingKey === 'internal_session_secret') continue;
      let val = String(s.settingValue ?? '');
      if (dataUrlByUploadKey.has(val)) {
        val = dataUrlByUploadKey.get(val)!;
      }
      mergedSettings[s.settingKey] = val;
    }
    for (const [k, v] of Object.entries(mergedSettings)) {
      await tx.insert(schoolSettings).values({ settingKey: k, settingValue: v, updatedAt: now });
    }

    // 2. Roles & Permissions
    const permCodeById = new Map<number, string>();
    for (const p of d.permissions || []) {
      permCodeById.set(p.id, p.code);
    }
    const permCodesByRoleId = new Map<number, string[]>();
    for (const rp of d.rolePermissions || []) {
      const code = permCodeById.get(rp.permissionId);
      if (!code) continue;
      const arr = permCodesByRoleId.get(rp.roleId) || [];
      arr.push(code);
      permCodesByRoleId.set(rp.roleId, arr);
    }

    const roleById = new Map<number, { id: number; code: string; name: string; perms: string[] }>();
    if (Array.isArray(d.roles) && d.roles.length > 0) {
      await tx.delete(rolesPermissions);
      for (const r of d.roles) {
        const perms = r.code === 'admin' ? [...ALL_PERMISSIONS] : permCodesByRoleId.get(r.id) || [];
        roleById.set(r.id, { id: r.id, code: r.code, name: r.name, perms });
        await tx.insert(rolesPermissions).values({
          roleId: r.id,
          code: r.code,
          name: r.name,
          description: r.description || '',
          permissionCodes: perms,
          updatedAt: r.updatedAt || now,
        });
      }
    }

    // 3. Academic Years
    const ayNameById = new Map<number, string>();
    if (Array.isArray(d.academicYears) && d.academicYears.length > 0) {
      await tx.delete(academicYears);
      for (const a of d.academicYears) {
        ayNameById.set(a.id, a.name);
        await tx.insert(academicYears).values({
          id: a.id,
          name: a.name,
          activeSemester: a.activeSemester === 'Genap' ? 'Genap' : 'Ganjil',
          isActive: a.isActive ?? 0,
          startDate: a.startDate || null,
          endDate: a.endDate || null,
          updatedAt: a.updatedAt || now,
        });
      }
    }

    // 4. Classes
    const classNameById = new Map<number, string>();
    if (Array.isArray(d.classes)) {
      await tx.delete(classes);
      for (const c of d.classes) {
        classNameById.set(c.id, c.name);
        await tx.insert(classes).values({
          id: c.id,
          name: c.name,
          gradeLevel: c.gradeLevel,
          academicYearId: c.academicYearId,
          academicYearName: ayNameById.get(c.academicYearId) || '2026/2027',
          homeroomTeacher: c.homeroomTeacher || null,
          homeroomNip: c.homeroomNip || null,
          isActive: c.isActive ?? 1,
          isArchived: c.isArchived ?? 0,
          updatedAt: c.updatedAt || now,
        });
        classesImported++;
      }
    }

    // 5. Subjects
    if (Array.isArray(d.subjects)) {
      await tx.delete(subjects);
      for (const s of d.subjects) {
        await tx.insert(subjects).values({
          id: s.id,
          code: s.code,
          name: s.name,
          category: s.category || 'Wajib',
          isActive: s.isActive ?? 1,
          updatedAt: s.updatedAt || now,
        });
      }
    }

    // 6. Students
    if (Array.isArray(d.students)) {
      await tx.delete(students);
      for (const st of d.students) {
        await tx.insert(students).values({
          id: st.id,
          nis: st.nis,
          nisn: st.nisn || null,
          fullName: st.fullName,
          gender: st.gender === 'P' ? 'P' : 'L',
          classId: st.classId ?? null,
          className: st.classId ? classNameById.get(st.classId) || null : null,
          academicYearId: st.academicYearId || 2,
          birthPlace: st.birthPlace || null,
          birthDate: st.birthDate || null,
          parentName: st.parentName || null,
          fatherName: st.fatherName || null,
          motherName: st.motherName || null,
          guardianName: st.guardianName || null,
          parentPhone: st.parentPhone || null,
          address: st.address || null,
          status: (st.status || 'aktif').toLowerCase(),
          updatedAt: st.updatedAt || now,
        });
        studentsImported++;
      }
    }

    // 7. Users (preserve passwordHash, email, username, role, assignedClassIds, assignedSubjectIds)
    if (Array.isArray(d.users) && d.users.length > 0) {
      await tx.delete(users);
      for (const u of d.users) {
        const roleInfo = roleById.get(u.roleId);
        const roleCode = roleInfo?.code || (u.roleId === 1 ? 'admin' : 'guru');
        const roleName = roleInfo?.name || (u.roleId === 1 ? 'Administrator' : 'Guru');
        const perms = roleInfo?.perms || (roleCode === 'admin' ? [...ALL_PERMISSIONS] : ['dashboard.view', 'students.view', 'attendance.view', 'attendance.manage']);
        const cleanEmail = (u.email || '').trim().toLowerCase();
        await tx.insert(users).values({
          id: u.id,
          uid: u.uid?.trim() || `local_${u.id}_${u.username}`,
          username: u.username.trim(),
          fullName: u.fullName.trim(),
          email: cleanEmail,
          passwordHash: u.passwordHash || null,
          nip: u.nip || null,
          position: u.position || null,
          roleId: u.roleId,
          roleCode,
          roleName,
          assignedClassIds: parseNumberArrayField(u.assignedClassIds),
          assignedSubjectIds: parseNumberArrayField(u.assignedSubjectIds),
          teacherStaffId: null,
          avatarPath: u.avatarPath || null,
          permissions: perms,
          isActive: u.isActive ?? 1,
        });
        usersImported++;
      }
    }

    // 8. Teachers & Staff: import explicit rows if any, AND auto-sync all teacher users from Manajemen Pengguna!
    await tx.delete(teachersStaff);
    if (Array.isArray(d.teachersStaff) && d.teachersStaff.length > 0) {
      for (const t of d.teachersStaff) {
        await tx.insert(teachersStaff).values({
          id: Number(t.id),
          fullName: String(t.fullName || t.full_name || ''),
          nip: (t.nip as string) || null,
          nuptk: (t.nuptk as string) || null,
          nrk: (t.nrk as string) || null,
          category: String(t.category || 'guru_kelas'),
          position: (t.position as string) || null,
          employmentStatus: String(t.employmentStatus || t.employment_status || 'PNS'),
          subjectIds: parseNumberArrayField(t.subjectIds ?? t.subject_ids),
          assignedClassIds: parseNumberArrayField(t.assignedClassIds ?? t.assigned_class_ids),
          notes: (t.notes as string) || null,
          email: (t.email as string) || null,
          phone: (t.phone as string) || null,
          userId: t.userId ? Number(t.userId) : null,
          isActive: t.isActive === 0 ? 0 : 1,
          createdAt: String(t.createdAt || now),
          updatedAt: String(t.updatedAt || now),
        });
      }
    }
    teachersSynced = await syncAllTeacherUsersToStaff(tx as unknown as typeof db);

    // 9. Daily Attendance Sessions + Records
    if (Array.isArray(d.attendanceSessions)) {
      await tx.delete(dailyAttendanceSessions);
      const recordsBySessionId = new Map<number, Record<string, 'H' | 'S' | 'I' | 'A'>>();
      for (const rec of d.attendanceRecords || []) {
        const map = recordsBySessionId.get(rec.sessionId) || {};
        if (rec.status === 'H' || rec.status === 'S' || rec.status === 'I' || rec.status === 'A') {
          map[String(rec.studentId)] = rec.status;
        }
        recordsBySessionId.set(rec.sessionId, map);
      }
      for (const s of d.attendanceSessions) {
        const semester = s.semester === 'Genap' ? 'Genap' : 'Ganjil';
        const docId = `${s.classId}_${s.academicYearId}_${semester}_${s.sessionDate}`;
        await tx
          .insert(dailyAttendanceSessions)
          .values({
            id: docId,
            classId: s.classId,
            academicYearId: s.academicYearId,
            semester,
            sessionDate: s.sessionDate,
            isHoliday: s.isHoliday ?? 0,
            holidayNote: s.notes ?? null,
            recordsMap: recordsBySessionId.get(s.id) || {},
            updatedAt: s.updatedAt || now,
          })
          .onConflictDoUpdate({
            target: dailyAttendanceSessions.id,
            set: {
              recordsMap: recordsBySessionId.get(s.id) || {},
              updatedAt: s.updatedAt || now,
            },
          });
        attendanceSessionsImported++;
      }
    }

    // 10. Letterheads
    if (Array.isArray(d.letterheads)) {
      await tx.delete(letterheads);
      for (const lh of d.letterheads) {
        let cfg = {};
        if (typeof lh.configJson === 'string') {
          try {
            cfg = JSON.parse(lh.configJson);
          } catch {
            cfg = {};
          }
        } else if (lh.config && typeof lh.config === 'object') {
          cfg = lh.config;
        }
        const mapped = {
          id: Number(lh.id),
          code: String(lh.code || `KOP_${lh.id}`),
          name: String(lh.name || 'Kop Surat'),
          is_default: Number(lh.isDefault ?? lh.is_default ?? 0),
          mode: String(lh.mode || 'template'),
          line1: String(lh.line1 || ''),
          line2: lh.line2 ? String(lh.line2) : '',
          line3: String(lh.line3 || ''),
          address_line1: String(lh.addressLine1 ?? lh.address_line1 ?? ''),
          address_line2: String(lh.addressLine2 ?? lh.address_line2 ?? ''),
          postal_code: (lh.postalCode ?? lh.postal_code ?? null) as string | null,
          phone: (lh.phone ?? null) as string | null,
          email: (lh.email ?? null) as string | null,
          show_npsn: Number(lh.showNpsn ?? lh.show_npsn ?? 0),
          show_postal_right: Number(lh.showPostalRight ?? lh.show_postal_right ?? 0),
          left_logo_path: String(lh.leftLogoPath ?? lh.left_logo_path ?? '/assets/logo-jaya-raya.jpg'),
          right_logo_path: (lh.rightLogoPath ?? lh.right_logo_path ?? null) as string | null,
          show_right_logo: Number(lh.showRightLogo ?? lh.show_right_logo ?? 0),
          custom_image_path: (lh.customImagePath ?? lh.custom_image_path ?? null) as string | null,
          rule_style: String(lh.ruleStyle ?? lh.rule_style ?? 'double'),
          font_family: String(lh.fontFamily ?? lh.font_family ?? 'times'),
          config: cfg,
          is_active: Number(lh.isActive ?? lh.is_active ?? 1),
          updatedAt: String(lh.updatedAt || now),
        };
        await tx.insert(letterheads).values({
          id: Number(lh.id),
          data: mapped,
          updatedAt: String(lh.updatedAt || now),
        });
      }
    }

    // 11. Letter Templates
    if (Array.isArray(d.letterTemplates)) {
      await tx.delete(letterTemplates);
      for (const lt of d.letterTemplates) {
        let tableCfg = lt.tableConfig ?? lt.table_config ?? null;
        if (typeof tableCfg === 'string') {
          try {
            tableCfg = JSON.parse(tableCfg);
          } catch {
            tableCfg = null;
          }
        }
        let pageCfg = lt.pageConfigJson ?? lt.page_config ?? null;
        if (typeof pageCfg === 'string') {
          try {
            pageCfg = JSON.parse(pageCfg);
          } catch {
            pageCfg = null;
          }
        }
        const mapped = {
          id: Number(lt.id),
          code: String(lt.code || `TPL_${lt.id}`),
          name: String(lt.name || 'Template Surat'),
          description: (lt.description ?? null) as string | null,
          category: String(lt.category || 'standard'),
          layout_style: String(lt.layoutStyle ?? lt.layout_style ?? 'centered_title'),
          default_paper_size: String(lt.defaultPaperSize ?? lt.default_paper_size ?? 'A4'),
          default_nature: String(lt.defaultNature ?? lt.default_nature ?? 'Biasa'),
          default_opening: String(lt.defaultOpening ?? lt.default_opening ?? ''),
          default_body_html: String(lt.defaultBodyHtml ?? lt.default_body_html ?? ''),
          default_closing: String(lt.defaultClosing ?? lt.default_closing ?? ''),
          table_config: tableCfg,
          page_config: pageCfg,
          requires_headmaster_approval: Number(lt.requiresHeadmasterApproval ?? lt.requires_headmaster_approval ?? 1),
          is_active: Number(lt.isActive ?? lt.is_active ?? 1),
        };
        await tx.insert(letterTemplates).values({
          id: Number(lt.id),
          data: mapped,
          updatedAt: String(lt.updatedAt || now),
        });
      }
    }

    // 12. Custom Attendance Templates
    if (Array.isArray(d.customAttendanceTemplates)) {
      await tx.delete(customTemplates);
      for (const ct of d.customAttendanceTemplates) {
        let cols = ct.columnsJson ?? ct.columns ?? [];
        if (typeof cols === 'string') {
          try {
            cols = JSON.parse(cols);
          } catch {
            cols = [];
          }
        }
        const mapped = {
          id: Number(ct.id),
          code: String(ct.code || `CUST_${ct.id}`),
          name: String(ct.name || 'Template Daftar Hadir'),
          activity_type: String(ct.activityType ?? ct.activity_type ?? 'Kegiatan Sekolah'),
          description: (ct.description ?? null) as string | null,
          columns: cols,
          default_row_height: Number(ct.defaultRowHeight ?? ct.default_row_height ?? 24),
          is_active: Number(ct.isActive ?? ct.is_active ?? 1),
          updatedAt: String(ct.updatedAt || now),
        };
        await tx.insert(customTemplates).values({
          id: Number(ct.id),
          data: mapped,
          updatedAt: String(ct.updatedAt || now),
        });
      }
    }

    // 13. Print Settings -> print_templates
    if (Array.isArray(d.attendancePrintSettings) && d.attendancePrintSettings.length > 0) {
      const ps = d.attendancePrintSettings[0];
      let margins: Record<string, number> = {};
      let options: Record<string, boolean> = {};
      if (typeof ps.marginsJson === 'string') {
        try {
          margins = JSON.parse(ps.marginsJson);
        } catch {
          margins = {};
        }
      }
      if (typeof ps.optionsJson === 'string') {
        try {
          options = JSON.parse(ps.optionsJson);
        } catch {
          options = {};
        }
      }
      const def = createDefaultPrintTemplate('daily_student');
      const tpl = {
        ...def,
        paperSize: (ps.paperSize as 'F4' | 'A4' | 'Custom') || def.paperSize,
        orientation: (ps.orientation as 'landscape' | 'portrait') || def.orientation,
        fitOnePage: Boolean(ps.fitOnePage ?? true),
        scalePercent: Number(ps.shrinkPercent ?? def.scalePercent),
        rowHeightPx: Number(ps.rowHeightPx ?? def.rowHeightPx),
        fontSizePt: Number(ps.fontSizePt ?? def.fontSizePt),
        marginTopMm: Number(margins.top ?? def.marginTopMm),
        marginBottomMm: Number(margins.bottom ?? def.marginBottomMm),
        marginLeftMm: Number(margins.left ?? def.marginLeftMm),
        marginRightMm: Number(margins.right ?? def.marginRightMm),
        showTotals: options.showTotals !== false,
        showSignatures: options.showSignatures !== false,
        showHolidaysGray: options.showHolidaysGray !== false,
        updatedAt: now,
      };
      await tx
        .insert(printTemplates)
        .values({ id: 'default_daily_student', scopeKey: 'daily_student', data: tpl as unknown as Record<string, unknown>, updatedAt: now })
        .onConflictDoUpdate({
          target: printTemplates.id,
          set: { data: tpl as unknown as Record<string, unknown>, updatedAt: now },
        });
    }

    // 14. Optional collections (holidays, archives, incoming/outgoing letters, customSheets, activityLogs)
    if (Array.isArray(d.schoolHolidays) && d.schoolHolidays.length > 0) {
      await tx.delete(holidays);
      for (const h of d.schoolHolidays) {
        await tx.insert(holidays).values({ data: h, updatedAt: String(h.updatedAt || now) });
      }
    }
    if (Array.isArray(d.archives) && d.archives.length > 0) {
      await tx.delete(archives);
      for (const a of d.archives) {
        await tx.insert(archives).values({ data: a, updatedAt: String(a.updatedAt || now) });
      }
    }
    if (Array.isArray(d.incomingLetters) && d.incomingLetters.length > 0) {
      await tx.delete(incomingLetters);
      for (const il of d.incomingLetters) {
        await tx.insert(incomingLetters).values({ data: il, updatedAt: String(il.updatedAt || now) });
      }
    }
    if (Array.isArray(d.outgoingLetters) && d.outgoingLetters.length > 0) {
      await tx.delete(outgoingLetters);
      for (const ol of d.outgoingLetters) {
        await tx.insert(outgoingLetters).values({ data: ol, updatedAt: String(ol.updatedAt || now) });
      }
    }
    if (Array.isArray(d.customAttendanceSheets) && d.customAttendanceSheets.length > 0) {
      await tx.delete(customSheets);
      for (const cs of d.customAttendanceSheets) {
        await tx.insert(customSheets).values({ data: cs, updatedAt: String(cs.updatedAt || now) });
      }
    }
    if (Array.isArray(d.activityLogs) && d.activityLogs.length > 0) {
      await tx.delete(activityLogs);
      for (const lg of d.activityLogs) {
        const mappedLog = {
          user_id: lg.userId ?? lg.user_id ?? null,
          user_name: String(lg.userName ?? lg.user_name ?? 'Sistem'),
          role_name: String(lg.roleName ?? lg.role_name ?? 'Sistem'),
          action: String(lg.action ?? ''),
          module: String(lg.module ?? 'Sistem'),
          entity_type: lg.entityType ?? lg.entity_type ?? null,
          entity_id: lg.entityId ?? lg.entity_id ?? null,
          details: lg.details ?? null,
          created_at: String(lg.createdAt ?? lg.created_at ?? now),
        };
        await tx.insert(activityLogs).values({
          id: lg.id ? Number(lg.id) : undefined,
          data: mappedLog,
          updatedAt: String(lg.createdAt ?? now),
        });
      }
    }

    // 15. Sync PostgreSQL sequences so future inserts never collide
    await resetPgSequences(tx as unknown as typeof db);
  });

  return {
    studentsImported,
    classesImported,
    usersImported,
    teachersSynced,
    attendanceSessionsImported,
  };
}
