import type { Request, Response, NextFunction } from 'express';
import {
  findUserById,
  GoogleUserNotRegisteredError,
  verifyRegisteredGoogleUser,
  type DbUserRecord,
} from '../db/users.ts';
import { getSettingsMap } from '../../server/db/repository.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  SESSION_TOKEN_PREFIX,
  validateGoogleLoginPolicy,
  verifySignedSessionToken,
} from '../../server/utils/domain.ts';
import { getSessionSecret } from '../../server/utils/session.ts';

declare global {
  namespace Express {
    interface Request {
      user?: {
        uid: string;
        email?: string;
        name?: string;
        dbUser: DbUserRecord;
      };
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan. Silakan masuk ke aplikasi terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Token otentikasi kosong.' });
    return;
  }

  try {
    if (token.startsWith(SESSION_TOKEN_PREFIX)) {
      const payload = verifySignedSessionToken(token, getSessionSecret());
      if (!payload) {
        res.status(401).json({ error: 'Sesi login username tidak valid atau telah berakhir. Silakan masuk ulang.' });
        return;
      }
      const dbUser = await findUserById(payload.userId);
      if (!dbUser) {
        res.status(401).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }
      if (dbUser.isActive === 0) {
        res.status(403).json({ error: 'Akun Anda dinonaktifkan oleh administrator sekolah.' });
        return;
      }
      req.user = {
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.fullName,
        dbUser,
      };
      next();
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    const settings = await getSettingsMap();
    const policy = validateGoogleLoginPolicy({
      email: decoded.email || '',
      googleLoginEnabled: settings.google_login_enabled,
      allowedDomains: settings.google_allowed_domains,
      allowedEmails: settings.google_allowed_emails,
    });
    if (!policy.allowed) {
      res.status(403).json({ error: policy.error || 'Login akun Google tidak diizinkan.' });
      return;
    }

    const dbUser = await verifyRegisteredGoogleUser(
      decoded.uid,
      decoded.email,
      typeof decoded.name === 'string' ? decoded.name : null,
    );
    if (dbUser.isActive === 0) {
      res.status(403).json({ error: 'Akun Anda dinonaktifkan oleh administrator sekolah.' });
      return;
    }
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : dbUser.fullName,
      dbUser,
    };
    next();
  } catch (err) {
    if (err instanceof GoogleUserNotRegisteredError) {
      res.status(403).json({ error: err.message });
      return;
    }
    console.error('Auth verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Sesi login tidak valid atau telah berakhir. Silakan login ulang.' });
  }
}
