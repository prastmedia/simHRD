import { AttendanceRecord } from '../../types';
import { BIOMETRIC_MODEL_VERSION } from './constants';

const DB_NAME = 'hrd_biometric_offline_db';
const DB_VERSION = 1;
const QUEUE_STORE = 'pending_attendance_queue';
const NONCE_STORE = 'used_transaction_nonces';

export interface OfflineAttendanceTransaction {
  transactionId: string;
  nonce: string;
  createdAtIso: string;
  createdAtEpochMs: number;
  bioMode: 'masuk' | 'pulang' | 'istirahat' | 'kembali';
  record: Omit<AttendanceRecord, 'id'>;
  existingRecordId?: string;
  verificationProof: {
    modelVersion: string;
    matchMethod: '1:1' | '1:N';
    similarityScore: number;
    livenessPassed: boolean;
    livenessScore: number;
    challengesCompleted: string[];
    qualityScore: number;
    deviceAgent: string;
  };
  payloadHash: string;
  syncStatus: 'pending' | 'syncing' | 'synced' | 'rejected';
  retryCount: number;
  lastError?: string;
  syncedAtIso?: string;
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash only for environments without WebCrypto (e.g. non-secure test context)
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  );
}

export function generateTransactionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `tx-${crypto.randomUUID()}`;
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

// In-memory fallback for non-IndexedDB environments (e.g., Node/Vitest)
const memoryQueue = new Map<string, OfflineAttendanceTransaction>();
const memoryNonces = new Set<string>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        const store = db.createObjectStore(QUEUE_STORE, { keyPath: 'transactionId' });
        store.createIndex('syncStatus', 'syncStatus', { unique: false });
        store.createIndex('createdAtEpochMs', 'createdAtEpochMs', { unique: false });
      }
      if (!db.objectStoreNames.contains(NONCE_STORE)) {
        db.createObjectStore(NONCE_STORE, { keyPath: 'nonce' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function createSignedOfflineTransaction(params: {
  bioMode: 'masuk' | 'pulang' | 'istirahat' | 'kembali';
  record: Omit<AttendanceRecord, 'id'>;
  existingRecordId?: string;
  matchMethod: '1:1' | '1:N';
  similarityScore: number;
  livenessPassed: boolean;
  livenessScore: number;
  challengesCompleted: string[];
  qualityScore: number;
}): Promise<OfflineAttendanceTransaction> {
  const transactionId = generateTransactionId();
  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const createdAtEpochMs = Date.now();
  const createdAtIso = new Date(createdAtEpochMs).toISOString();

  const verificationProof = {
    modelVersion: BIOMETRIC_MODEL_VERSION,
    matchMethod: params.matchMethod,
    similarityScore: Number(params.similarityScore.toFixed(5)),
    livenessPassed: params.livenessPassed,
    livenessScore: params.livenessScore,
    challengesCompleted: [...params.challengesCompleted],
    qualityScore: params.qualityScore,
    deviceAgent:
      typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : 'unknown',
  };

  const canonical = JSON.stringify({
    transactionId,
    nonce,
    createdAtEpochMs,
    bioMode: params.bioMode,
    nik: params.record.nik,
    tanggal: params.record.tanggal,
    timestamp: params.record.timestamp,
    verificationProof,
  });

  const payloadHash = await sha256Hex(canonical);

  return {
    transactionId,
    nonce,
    createdAtIso,
    createdAtEpochMs,
    bioMode: params.bioMode,
    record: {
      ...params.record,
      syncTransactionId: transactionId,
    },
    existingRecordId: params.existingRecordId,
    verificationProof,
    payloadHash,
    syncStatus: 'pending',
    retryCount: 0,
  };
}

export async function verifyTransactionIntegrity(
  tx: OfflineAttendanceTransaction
): Promise<{ valid: boolean; reason?: string }> {
  if (!tx.transactionId || !tx.nonce || !tx.payloadHash) {
    return { valid: false, reason: 'Transaction metadata incomplete' };
  }
  if (!tx.verificationProof?.livenessPassed) {
    return { valid: false, reason: 'Liveness check not passed' };
  }
  const canonical = JSON.stringify({
    transactionId: tx.transactionId,
    nonce: tx.nonce,
    createdAtEpochMs: tx.createdAtEpochMs,
    bioMode: tx.bioMode,
    nik: tx.record.nik,
    tanggal: tx.record.tanggal,
    timestamp: tx.record.timestamp,
    verificationProof: tx.verificationProof,
  });
  const expectedHash = await sha256Hex(canonical);
  if (expectedHash !== tx.payloadHash) {
    return { valid: false, reason: 'Payload integrity hash mismatch (possible tampering)' };
  }
  // Reject stale replay > 7 days old or timestamps > 5 minutes in the future
  const now = Date.now();
  if (tx.createdAtEpochMs > now + 5 * 60 * 1000) {
    return { valid: false, reason: 'Future timestamp detected' };
  }
  if (now - tx.createdAtEpochMs > 7 * 24 * 60 * 60 * 1000) {
    return { valid: false, reason: 'Offline transaction expired (> 7 days)' };
  }
  return { valid: true };
}

export async function enqueueOfflineAttendance(
  tx: OfflineAttendanceTransaction
): Promise<void> {
  const integrity = await verifyTransactionIntegrity(tx);
  if (!integrity.valid) {
    throw new Error(`Transaksi presensi ditolak: ${integrity.reason}`);
  }

  const db = await openDb();
  if (!db) {
    if (memoryNonces.has(tx.nonce)) {
      throw new Error('Anti-replay: Transaksi duplikat terdeteksi.');
    }
    memoryNonces.add(tx.nonce);
    memoryQueue.set(tx.transactionId, tx);
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const txn = db.transaction([QUEUE_STORE, NONCE_STORE], 'readwrite');
    const nonceStore = txn.objectStore(NONCE_STORE);
    const getNonce = nonceStore.get(tx.nonce);
    getNonce.onsuccess = () => {
      if (getNonce.result) {
        reject(new Error('Anti-replay: Nonce transaksi sudah pernah digunakan.'));
        return;
      }
      nonceStore.put({ nonce: tx.nonce, createdAtEpochMs: tx.createdAtEpochMs });
      txn.objectStore(QUEUE_STORE).put(tx);
    };
    txn.oncomplete = () => resolve();
    txn.onerror = () => reject(txn.error);
  });
}

export async function getAllQueuedTransactions(): Promise<OfflineAttendanceTransaction[]> {
  const db = await openDb();
  if (!db) {
    return Array.from(memoryQueue.values()).sort(
      (a, b) => a.createdAtEpochMs - b.createdAtEpochMs
    );
  }
  return new Promise((resolve, reject) => {
    const txn = db.transaction(QUEUE_STORE, 'readonly');
    const req = txn.objectStore(QUEUE_STORE).getAll();
    req.onsuccess = () => {
      const list = (req.result || []) as OfflineAttendanceTransaction[];
      list.sort((a, b) => a.createdAtEpochMs - b.createdAtEpochMs);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function updateQueuedTransaction(
  tx: OfflineAttendanceTransaction
): Promise<void> {
  const db = await openDb();
  if (!db) {
    memoryQueue.set(tx.transactionId, tx);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const txn = db.transaction(QUEUE_STORE, 'readwrite');
    txn.objectStore(QUEUE_STORE).put(tx);
    txn.oncomplete = () => resolve();
    txn.onerror = () => reject(txn.error);
  });
}

export async function removeSyncedTransactions(): Promise<void> {
  const all = await getAllQueuedTransactions();
  const db = await openDb();
  if (!db) {
    for (const tx of all) {
      if (tx.syncStatus === 'synced') memoryQueue.delete(tx.transactionId);
    }
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const txn = db.transaction(QUEUE_STORE, 'readwrite');
    const store = txn.objectStore(QUEUE_STORE);
    for (const tx of all) {
      if (tx.syncStatus === 'synced') {
        store.delete(tx.transactionId);
      }
    }
    txn.oncomplete = () => resolve();
    txn.onerror = () => reject(txn.error);
  });
}

export async function clearOfflineQueueForTesting(): Promise<void> {
  memoryQueue.clear();
  memoryNonces.clear();
}

/**
 * Flush pending offline transactions to backend validation + Firestore persistence.
 */
export async function syncPendingOfflineQueue(
  onPersistAttendance: (tx: OfflineAttendanceTransaction) => Promise<void>
): Promise<{
  synced: number;
  rejected: number;
  remaining: number;
}> {
  const all = await getAllQueuedTransactions();
  const pending = all.filter((t) => t.syncStatus === 'pending' || t.syncStatus === 'syncing');

  let synced = 0;
  let rejected = 0;

  for (const tx of pending) {
    const check = await verifyTransactionIntegrity(tx);
    if (!check.valid) {
      await updateQueuedTransaction({
        ...tx,
        syncStatus: 'rejected',
        lastError: check.reason,
      });
      rejected++;
      continue;
    }

    try {
      await updateQueuedTransaction({ ...tx, syncStatus: 'syncing' });

      // Validate transaction via server anti-replay endpoint when reachable
      if (typeof fetch === 'function') {
        const resp = await fetch('/api/attendance/verify-sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(tx),
        });
        if (resp.status === 400 || resp.status === 403 || resp.status === 409) {
          const errJson = await resp.json().catch(() => ({}));
          await updateQueuedTransaction({
            ...tx,
            syncStatus: 'rejected',
            lastError: errJson.error || `Ditolak server (HTTP ${resp.status})`,
          });
          rejected++;
          continue;
        }
        if (!resp.ok) {
          throw new Error(`Server sync temporary error HTTP ${resp.status}`);
        }
      }

      await onPersistAttendance(tx);

      await updateQueuedTransaction({
        ...tx,
        syncStatus: 'synced',
        syncedAtIso: new Date().toISOString(),
        lastError: undefined,
      });
      synced++;
    } catch (err: any) {
      await updateQueuedTransaction({
        ...tx,
        syncStatus: 'pending',
        retryCount: tx.retryCount + 1,
        lastError: err?.message || 'Menunggu koneksi stabil',
      });
    }
  }

  const latest = await getAllQueuedTransactions();
  const remaining = latest.filter((t) => t.syncStatus === 'pending').length;
  return { synced, rejected, remaining };
}
