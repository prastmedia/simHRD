import type { Express, Request, Response } from 'express';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { getDatabasePool } from './db.ts';

function deriveKey(password: string, salt: Buffer, keyLength: number, options?: { N: number; r: number; p: number; maxmem: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const callback = (error: Error | null, derivedKey: Buffer) => error ? reject(error) : resolve(derivedKey);
    if (options) scryptCallback(password, salt, keyLength, options, callback);
    else scryptCallback(password, salt, keyLength, callback);
  });
}
const SESSION_COOKIE = 'hrd_session';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export type SafeUser = {
  id: string;
  email: string;
  username: string;
  nama: string;
  role: 'Admin' | 'Manajer' | 'Direktur' | 'Karyawan';
  nik?: string;
  permissions?: unknown[];
};

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt, 64);
  return `scrypt:16384:8:1:${salt.toString('hex')}:${derived.toString('hex')}`;
}

async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const parts = encoded.split(':');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltHex, hashHex] = parts;
  if (n !== '16384' || r !== '8' || p !== '1' || !/^[a-f0-9]{32}$/i.test(saltHex) || !/^[a-f0-9]{128}$/i.test(hashHex)) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await deriveKey(password, Buffer.from(saltHex, 'hex'), expected.length, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const item of raw.split(';')) {
    const index = item.indexOf('=');
    if (index < 0) continue;
    if (item.slice(0, index).trim() === name) {
      try { return decodeURIComponent(item.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
}

function setSessionCookie(res: Response, token: string): void {
  const secure = process.env.HRD_COOKIE_SECURE === 'true' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${secure}`);
}

function clearSessionCookie(res: Response): void {
  const secure = process.env.HRD_COOKIE_SECURE === 'true' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
}

function assertSameOrigin(req: Request, res: Response): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    if (new URL(origin).host === req.headers.host) return true;
  } catch { /* reject malformed origin */ }
  res.status(403).json({ error: 'Origin tidak diizinkan.' });
  return false;
}

async function ensureBootstrapAdmin(): Promise<void> {
  const username = process.env.HRD_BOOTSTRAP_ADMIN_USERNAME?.trim();
  const password = process.env.HRD_BOOTSTRAP_ADMIN_PASSWORD;
  if (!username || !password) return;
  if (password.length < 14) throw new Error('HRD_BOOTSTRAP_ADMIN_PASSWORD must contain at least 14 characters');

  const db = getDatabasePool();
  const [rows] = await db.execute(
    "SELECT document_id FROM hrd_documents WHERE collection_name = 'users' LIMIT 1"
  );
  if ((rows as Array<{ document_id: string }>).length > 0) return;

  const passwordHash = await hashPassword(password);
  const id = 'admin-bootstrap';
  const payload = JSON.stringify({
    id,
    email: process.env.HRD_BOOTSTRAP_ADMIN_EMAIL || '',
    username,
    passwordHash,
    nama: process.env.HRD_BOOTSTRAP_ADMIN_NAME || 'Administrator HRD',
    role: 'Admin',
  });
  await db.execute(
    "INSERT IGNORE INTO hrd_documents (collection_name, document_id, payload) VALUES ('users', ?, ?)",
    [id, payload],
  );
}

export async function getSessionUser(req: Request): Promise<SafeUser | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return null;
  const db = getDatabasePool();
  const [rows] = await db.execute(
    `SELECT s.user_id, d.payload
       FROM hrd_sessions s
       JOIN hrd_documents d ON d.collection_name = 'users' AND d.document_id = s.user_id
      WHERE s.session_id = ? AND s.expires_at > UTC_TIMESTAMP(3)
      LIMIT 1`,
    [hashToken(token)],
  );
  const row = (rows as Array<{ user_id: string; payload: unknown }>)[0];
  if (!row) return null;
  const user = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload as Record<string, unknown>;
  if (!user || typeof user !== 'object') return null;
  const safe: SafeUser = {
    id: String(user.id || row.user_id),
    email: String(user.email || ''),
    username: String(user.username || ''),
    nama: String(user.nama || ''),
    role: (['Admin', 'Manajer', 'Direktur', 'Karyawan'].includes(String(user.role)) ? user.role : 'Karyawan') as SafeUser['role'],
  };
  if (typeof user.nik === 'string') safe.nik = user.nik;
  if (Array.isArray(user.permissions)) safe.permissions = user.permissions;
  return safe;
}

export function registerAuthRoutes(app: Express): void {
  app.post('/api/auth/login', async (req, res) => {
    if (!assertSameOrigin(req, res)) return;
    try {
      await ensureBootstrapAdmin();
      const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLocaleLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!username || !password || username.length > 191 || password.length > 1024) {
        return res.status(400).json({ error: 'Username dan password wajib diisi.' });
      }
      const db = getDatabasePool();
      const [rows] = await db.execute(
        "SELECT document_id, payload FROM hrd_documents WHERE collection_name = 'users'",
      );
      const users = (rows as Array<{ document_id: string; payload: unknown }>).map(row => ({
        id: row.document_id,
        data: typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload as Record<string, unknown>,
      }));
      const match = users.find(item => String(item.data?.username || '').trim().toLocaleLowerCase() === username);
      const storedHash = typeof match?.data?.passwordHash === 'string' ? match.data.passwordHash : '';
      if (!match || !storedHash || !(await verifyPassword(password, storedHash))) {
        return res.status(401).json({ error: 'Username atau password salah.' });
      }

      const token = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await db.execute(
        'INSERT INTO hrd_sessions (session_id, user_id, expires_at) VALUES (?, ?, ?)',
        [hashToken(token), match.id, expiresAt],
      );
      setSessionCookie(res, token);
      const user = match.data;
      return res.json({
        success: true,
        user: {
          id: match.id,
          email: String(user.email || ''),
          username: String(user.username || ''),
          nama: String(user.nama || ''),
          role: user.role,
          ...(typeof user.nik === 'string' ? { nik: user.nik } : {}),
          ...(Array.isArray(user.permissions) ? { permissions: user.permissions } : {}),
        },
      });
    } catch (error) {
      console.error('HRD login failed:', error instanceof Error ? error.message : 'unknown error');
      return res.status(503).json({ error: 'Layanan autentikasi belum siap. Periksa konfigurasi MariaDB dan akun administrator.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const user = await getSessionUser(req);
      if (!user) {
        clearSessionCookie(res);
        return res.status(401).json({ authenticated: false });
      }
      return res.json({ authenticated: true, user });
    } catch {
      return res.status(503).json({ error: 'Layanan autentikasi belum tersedia.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    if (!assertSameOrigin(req, res)) return;
    try {
      const token = readCookie(req, SESSION_COOKIE);
      if (token && /^[a-f0-9]{64}$/i.test(token)) {
        await getDatabasePool().execute('DELETE FROM hrd_sessions WHERE session_id = ?', [hashToken(token)]);
      }
      clearSessionCookie(res);
      return res.json({ success: true });
    } catch {
      clearSessionCookie(res);
      return res.status(503).json({ error: 'Sesi tidak dapat ditutup di server.' });
    }
  });
}
