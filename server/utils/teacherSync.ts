import { eq, sql } from 'drizzle-orm';
import { db as defaultDb } from '../../src/db/index.ts';
import { teachersStaff, users } from '../../src/db/schema.ts';
import type { DbUserRecord } from '../../src/db/users.ts';

export type TeacherCategory = 'guru_kelas' | 'guru_mapel' | 'tendik' | 'kepala_sekolah';

export interface TeacherSyncUserInput {
  id: number;
  fullName: string;
  email: string | null;
  nip: string | null;
  position: string | null;
  roleCode: string;
  assignedClassIds: number[];
  assignedSubjectIds: number[];
  teacherStaffId?: number | null;
  isActive: number;
}

export function mapUserRoleToTeacherCategory(
  roleCode: string,
  position?: string | null,
  assignedClassIds: number[] = [],
  assignedSubjectIds: number[] = [],
): TeacherCategory | null {
  const cleanRole = (roleCode || '').trim().toLowerCase();
  const cleanPos = (position || '').trim().toLowerCase();

  if (cleanRole === 'kepala_sekolah' || cleanPos.includes('kepala sekolah')) {
    return 'kepala_sekolah';
  }
  if (cleanRole === 'guru_mapel' || assignedSubjectIds.length > 0 || cleanPos.includes('guru mapel')) {
    return 'guru_mapel';
  }
  if (cleanRole === 'guru' || cleanPos.includes('wali kelas') || cleanPos.includes('walikelas') || cleanPos.includes('guru')) {
    return 'guru_kelas';
  }
  if (assignedClassIds.length > 0) {
    return 'guru_kelas';
  }
  if (cleanRole === 'staf' || cleanPos.includes('tata usaha') || cleanPos.includes('tenaga administrasi')) {
    return 'tendik';
  }
  return null;
}

export function shouldSyncUserToTeacherStaff(user: Pick<TeacherSyncUserInput, 'roleCode' | 'position' | 'assignedClassIds' | 'assignedSubjectIds'>): boolean {
  return (
    mapUserRoleToTeacherCategory(
      user.roleCode,
      user.position,
      user.assignedClassIds || [],
      user.assignedSubjectIds || [],
    ) !== null
  );
}

export function mergeUniqueNumbers(a: number[] = [], b: number[] = []): number[] {
  return Array.from(new Set([...a, ...b].map(Number).filter(Number.isFinite)));
}

export function normalizePersonName(name: string | null | undefined): string {
  return (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function syncUserToTeacherStaff(
  userRow: DbUserRecord,
  dbOrTx: typeof defaultDb = defaultDb,
): Promise<number | null> {
  const category = mapUserRoleToTeacherCategory(
    userRow.roleCode,
    userRow.position,
    userRow.assignedClassIds || [],
    userRow.assignedSubjectIds || [],
  );
  if (!category) {
    return userRow.teacherStaffId ?? null;
  }

  const allTeachers = await dbOrTx.select().from(teachersStaff);
  const cleanNip = (userRow.nip || '').trim();
  const cleanEmail = (userRow.email || '').trim().toLowerCase();
  const normName = normalizePersonName(userRow.fullName);

  const existing =
    (userRow.teacherStaffId ? allTeachers.find((t) => t.id === userRow.teacherStaffId) : undefined) ||
    allTeachers.find((t) => t.userId === userRow.id) ||
    (cleanNip ? allTeachers.find((t) => (t.nip || '').trim() === cleanNip) : undefined) ||
    (cleanEmail ? allTeachers.find((t) => (t.email || '').trim().toLowerCase() === cleanEmail) : undefined) ||
    allTeachers.find((t) => normalizePersonName(t.fullName) === normName);

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const defaultPosition =
    userRow.position?.trim() ||
    (category === 'kepala_sekolah'
      ? 'Kepala Sekolah'
      : category === 'guru_mapel'
        ? 'Guru Mata Pelajaran'
        : category === 'tendik'
          ? 'Tenaga Administrasi'
          : 'Guru / Wali Kelas');

  let teacherId: number;
  if (existing) {
    const mergedClasses = mergeUniqueNumbers(existing.assignedClassIds || [], userRow.assignedClassIds || []);
    const mergedSubjects = mergeUniqueNumbers(existing.subjectIds || [], userRow.assignedSubjectIds || []);
    const [updated] = await dbOrTx
      .update(teachersStaff)
      .set({
        fullName: userRow.fullName.trim() || existing.fullName,
        nip: cleanNip || existing.nip,
        category: existing.category || category,
        position: existing.position || defaultPosition,
        email: cleanEmail || existing.email,
        assignedClassIds: mergedClasses,
        subjectIds: mergedSubjects,
        userId: existing.userId ?? userRow.id,
        isActive: userRow.isActive === 0 ? existing.isActive : 1,
        updatedAt: now,
      })
      .where(eq(teachersStaff.id, existing.id))
      .returning();
    teacherId = updated.id;
  } else {
    const [inserted] = await dbOrTx
      .insert(teachersStaff)
      .values({
        fullName: userRow.fullName.trim(),
        nip: cleanNip || null,
        nuptk: null,
        nrk: null,
        category,
        position: defaultPosition,
        employmentStatus: cleanNip ? 'PNS / PPPK' : 'Honorer',
        subjectIds: userRow.assignedSubjectIds || [],
        assignedClassIds: userRow.assignedClassIds || [],
        notes: 'Terdaftar otomatis dari Manajemen Pengguna',
        email: cleanEmail || null,
        phone: null,
        userId: userRow.id,
        isActive: userRow.isActive,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    teacherId = inserted.id;
  }

  if (userRow.teacherStaffId !== teacherId) {
    await dbOrTx
      .update(users)
      .set({ teacherStaffId: teacherId, updatedAt: new Date() })
      .where(eq(users.id, userRow.id));
  }

  return teacherId;
}

export async function syncAllTeacherUsersToStaff(dbOrTx: typeof defaultDb = defaultDb): Promise<number> {
  const allUsers = await dbOrTx.select().from(users);
  let synced = 0;
  for (const u of allUsers) {
    if (shouldSyncUserToTeacherStaff(u)) {
      await syncUserToTeacherStaff(u, dbOrTx);
      synced++;
    }
  }
  await dbOrTx.execute(
    sql`SELECT setval(pg_get_serial_sequence('teachers_staff', 'id'), COALESCE((SELECT MAX(id) FROM teachers_staff), 1), true)`,
  );
  return synced;
}
