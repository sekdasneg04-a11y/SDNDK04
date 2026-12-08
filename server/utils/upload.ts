import path from 'node:path';
import fs from 'node:fs';
import { resolveSafeStoragePath } from './domain.ts';

export const APP_ROOT = process.cwd();
export const UPLOADS_DIR = path.join(APP_ROOT, 'public', 'assets');

export async function getStoredFileBuffer(storageKey: string): Promise<{
  buffer: Buffer;
  mimeType: string;
  originalName: string;
} | null> {
  if (!storageKey) return null;
  if (storageKey.startsWith('data:')) {
    const m = /^data:([^;]+);base64,(.+)$/.exec(storageKey);
    if (!m) return null;
    return {
      buffer: Buffer.from(m[2], 'base64'),
      mimeType: m[1],
      originalName: 'asset',
    };
  }
  const cleanKey = storageKey.replace(/^\/+/, '').replace(/^assets\//, '');
  try {
    const absPath = resolveSafeStoragePath(UPLOADS_DIR, cleanKey);
    if (fs.existsSync(absPath)) {
      return {
        buffer: fs.readFileSync(absPath),
        mimeType: cleanKey.endsWith('.png') ? 'image/png' : 'image/jpeg',
        originalName: path.basename(absPath),
      };
    }
  } catch {
    return null;
  }
  return null;
}
