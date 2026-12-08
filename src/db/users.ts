import { eq, sql } from 'drizzle-orm';
import { ALL_PERMISSIONS } from '../lib/seedData.ts';
import { db } from './index.ts';
import { users } from './schema.ts';

export type DbUserRecord = typeof users.$inferSelect;

export class GoogleUserNotRegisteredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleUserNotRegisteredError';
  }
}

export async function findUserByCredentials(usernameOrEmail: string): Promise<DbUserRecord | null> {
  const clean = (usernameOrEmail || '').trim().toLowerCase();
  if (!clean) return null;

  const matched = await db
    .select()
    .from(users)
    .where(
      sql`lower(${users.username}) = ${clean} OR (COALESCE(trim(${users.email}), '') <> '' AND lower(${users.email}) = ${clean})`,
    )
    .limit(1);

  return matched[0] ?? null;
}

export async function findUserById(id: number): Promise<DbUserRecord | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const matched = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return matched[0] ?? null;
}

export async function verifyRegisteredGoogleUser(
  uid: string,
  email?: string,
  displayName?: string | null,
): Promise<DbUserRecord> {
  const cleanEmail = (email || '').trim().toLowerCase();

  // 1. Existing user already linked by Firebase UID
  const byUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (byUid.length > 0) {
    return byUid[0];
  }

  // 2. Pre-registered user matched by Google Email (only match non-empty emails)
  if (cleanEmail) {
    const byEmail = await db
      .select()
      .from(users)
      .where(sql`COALESCE(trim(${users.email}), '') <> '' AND lower(${users.email}) = ${cleanEmail}`)
      .limit(1);

    if (byEmail.length > 0) {
      const [updated] = await db
        .update(users)
        .set({
          uid,
          fullName: byEmail[0].fullName || displayName?.trim() || cleanEmail.split('@')[0],
          updatedAt: new Date(),
        })
        .where(eq(users.id, byEmail[0].id))
        .returning();
      return updated;
    }
  }

  // 3. Initial bootstrap: ONLY if the users table has zero accounts yet
  const totalUsersResult = await db.select({ cnt: sql<number>`count(*)::int` }).from(users);
  const isFirstUser = (totalUsersResult[0]?.cnt ?? 0) === 0;
  if (!isFirstUser) {
    throw new GoogleUserNotRegisteredError(
      cleanEmail
        ? `Akun Google (${cleanEmail}) belum didaftarkan oleh Administrator. Silakan masuk dengan Username & Kata Sandi atau hubungi Administrator untuk mendaftarkan email Google Anda di Manajemen Pengguna.`
        : 'Akun Google Anda belum memiliki email atau belum didaftarkan oleh Administrator.',
    );
  }

  const bootstrapEmail = cleanEmail || `${uid}@sddk04.local`;
  const usernameBase = bootstrapEmail.split('@')[0].replace(/[^a-zA-Z0-9._-]/g, '') || 'admin';
  const [inserted] = await db
    .insert(users)
    .values({
      uid,
      username: usernameBase,
      fullName: displayName?.trim() || 'Administrator Sekolah',
      email: bootstrapEmail,
      roleId: 1,
      roleCode: 'admin',
      roleName: 'Administrator',
      position: 'Administrator Sekolah',
      assignedClassIds: [],
      assignedSubjectIds: [],
      permissions: [...ALL_PERMISSIONS],
      isActive: 1,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: bootstrapEmail, updatedAt: new Date() },
    })
    .returning();

  return inserted;
}

export async function getOrCreateUser(
  uid: string,
  email?: string,
  displayName?: string | null,
): Promise<DbUserRecord> {
  return verifyRegisteredGoogleUser(uid, email, displayName);
}

export async function getAllUsers(): Promise<DbUserRecord[]> {
  try {
    return await db.select().from(users);
  } catch (error) {
    console.error('Database Error in getAllUsers:', error);
    throw new Error('Gagal memuat daftar pengguna.');
  }
}
