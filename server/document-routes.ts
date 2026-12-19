import type { Express, Request, Response } from 'express';
import { getDocumentStore } from './document-store.ts';
import { getSessionUser, type SafeUser } from './auth.ts';

const COLLECTIONS = new Set([
  'employees', 'attendance', 'periods', 'users', 'holidays', 'overtime',
  'leave_categories', 'leave_records', 'mutations', 'prestasi',
  'pelanggaran_sp', 'jenis_potongan', 'period_deductions',
  'biometric_audit_logs', 'config',
]);

const PRIVILEGED_ROLES = new Set(['Admin', 'Manajer', 'Direktur']);

function canReadCollection(user: SafeUser, collection: string): boolean {
  if (collection === 'users') return user.role === 'Admin';
  if (PRIVILEGED_ROLES.has(user.role)) return true;
  return user.role === 'Karyawan' &&
    ['employees', 'attendance'].includes(collection);
}

function canWriteCollection(user: SafeUser, collection: string): boolean {
  if (collection === 'users') return user.role === 'Admin';
  if (PRIVILEGED_ROLES.has(user.role)) return true;
  // Employees may submit/update only their own attendance; they cannot delete it.
  return user.role === 'Karyawan' && collection === 'attendance';
}

function canWriteDocument(user: SafeUser, collection: string, data: Record<string, unknown>): boolean {
  if (PRIVILEGED_ROLES.has(user.role)) return true;
  return user.role === 'Karyawan' && collection === 'attendance' && ownRecord(user, data);
}

function ownRecord(user: SafeUser, data: Record<string, unknown>): boolean {
  return Boolean(user.nik) && String(data.nik || '') === user.nik;
}

function stripCredentialFields(data: Record<string, unknown>): Record<string, unknown> {
  const safe = { ...data };
  delete safe.password;
  delete safe.passwordHash;
  return safe;
}

async function hashUserPassword(password: string): Promise<string> {
  const { scrypt, randomBytes } = await import('node:crypto');
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16);
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) return reject(error);
      resolve(`scrypt:16384:8:1:${salt.toString('hex')}:${key.toString('hex')}`);
    });
  });
}

async function prepareUserDocument(id: string, incoming: Record<string, unknown>, merge: boolean): Promise<Record<string, unknown>> {
  const store = getDocumentStore();
  const existing = merge ? await store.get<Record<string, unknown>>('users', id) : null;
  const next: Record<string, unknown> = { ...(existing?.data || {}), ...incoming, id };
  const suppliedPassword = typeof incoming.password === 'string' ? incoming.password : '';
  if (suppliedPassword) {
    const meetsPasswordPolicy =
      suppliedPassword.length >= 6 &&
      suppliedPassword.length <= 1024 &&
      /[a-z]/.test(suppliedPassword) &&
      /[A-Z]/.test(suppliedPassword) &&
      /[0-9]/.test(suppliedPassword);
    if (!meetsPasswordPolicy) {
      throw new Error('Password harus minimal 6 karakter dan mengandung huruf besar, huruf kecil, serta angka.');
    }
    next.passwordHash = await hashUserPassword(suppliedPassword);
  } else if (!existing?.data?.passwordHash && !next.passwordHash) {
    throw new Error('Password baru wajib diisi saat membuat akun.');
  }
  delete next.password;
  return next;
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

async function authenticatedUser(req: Request, res: Response): Promise<SafeUser | null> {
  const user = await getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sesi login tidak valid atau sudah berakhir.' });
    return null;
  }
  return user;
}

export function registerDocumentRoutes(app: Express): void {
  app.get('/api/data/:collection', async (req, res) => {
    try {
      const user = await authenticatedUser(req, res);
      if (!user) return;
      const collection = req.params.collection;
      if (!COLLECTIONS.has(collection) || !canReadCollection(user, collection)) {
        return res.status(403).json({ error: 'Anda tidak memiliki akses membaca data ini.' });
      }
      const documents = await getDocumentStore().list(collection);
      const visible = user.role === 'Karyawan'
        ? documents.filter(doc => ownRecord(user, doc.data as Record<string, unknown>))
        : documents;
      return res.json({ documents: visible.map(doc => ({
        id: doc.id,
        data: collection === 'users' ? stripCredentialFields(doc.data as Record<string, unknown>) : doc.data,
      })) });
    } catch (error) {
      console.error('HRD data list failed:', error instanceof Error ? error.message : 'unknown error');
      return res.status(503).json({ error: 'Data HRD tidak dapat dibaca dari MariaDB.' });
    }
  });

  app.get('/api/data/:collection/:id', async (req, res) => {
    try {
      const user = await authenticatedUser(req, res);
      if (!user) return;
      const collection = req.params.collection;
      if (!COLLECTIONS.has(collection) || !canReadCollection(user, collection)) {
        return res.status(403).json({ error: 'Anda tidak memiliki akses membaca data ini.' });
      }
      const document = await getDocumentStore().get(collection, req.params.id);
      if (!document) return res.json({ document: null });
      if (user.role === 'Karyawan' && !ownRecord(user, document.data as Record<string, unknown>)) {
        return res.status(403).json({ error: 'Anda hanya dapat membaca data milik sendiri.' });
      }
      const data = collection === 'users'
        ? stripCredentialFields(document.data as Record<string, unknown>)
        : document.data;
      return res.json({ document: { id: document.id, data } });
    } catch (error) {
      console.error('HRD data read failed:', error instanceof Error ? error.message : 'unknown error');
      return res.status(503).json({ error: 'Data HRD tidak dapat dibaca dari MariaDB.' });
    }
  });

  app.put('/api/data/:collection/:id', async (req, res) => {
    if (!assertSameOrigin(req, res)) return;
    try {
      const user = await authenticatedUser(req, res);
      if (!user) return;
      const collection = req.params.collection;
      if (!COLLECTIONS.has(collection) || !canWriteCollection(user, collection)) {
        return res.status(403).json({ error: 'Anda tidak memiliki hak mengubah data ini.' });
      }
      if (!req.body || typeof req.body.data !== 'object' || Array.isArray(req.body.data) || req.body.data === null) {
        return res.status(400).json({ error: 'Payload data harus berupa objek.' });
      }
      const merge = req.body.merge === true;
      let payload = req.body.data as Record<string, unknown>;
      if (!canWriteDocument(user, collection, payload)) {
        return res.status(403).json({ error: 'Karyawan hanya dapat menyimpan presensi milik sendiri.' });
      }
      if (collection === 'users') {
        payload = await prepareUserDocument(req.params.id, payload, merge);
      }
      await getDocumentStore().set(collection, req.params.id, payload, merge);
      return res.json({ success: true, id: req.params.id });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      if (message.includes('Password')) return res.status(400).json({ error: message });
      console.error('HRD data write failed:', message);
      return res.status(503).json({ error: 'Data HRD tidak dapat disimpan ke MariaDB.' });
    }
  });

  app.delete('/api/data/:collection/:id', async (req, res) => {
    if (!assertSameOrigin(req, res)) return;
    try {
      const user = await authenticatedUser(req, res);
      if (!user) return;
      const collection = req.params.collection;
      if (!COLLECTIONS.has(collection) || !PRIVILEGED_ROLES.has(user.role) ||
          !canWriteCollection(user, collection)) {
        return res.status(403).json({ error: 'Hanya Admin, Manajer, atau Direktur yang dapat menghapus data.' });
      }
      const deleted = await getDocumentStore().delete(collection, req.params.id);
      return res.json({ success: true, deleted });
    } catch (error) {
      console.error('HRD data delete failed:', error instanceof Error ? error.message : 'unknown error');
      return res.status(503).json({ error: 'Data HRD tidak dapat dihapus dari MariaDB.' });
    }
  });
}
