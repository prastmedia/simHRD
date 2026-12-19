import { createHash } from 'node:crypto';
import { getDatabasePool } from '../../server/db.ts';

export interface SyncValidationResult {
  ok: boolean;
  status: number;
  code: string;
  error?: string;
  canonicalHash?: string;
}

const defaultSeenNonces = new Set<string>();
const MAX_NONCE_CACHE = 50000;

function trackNonce(nonces: Set<string>, nonce: string): void {
  if (nonces.size >= MAX_NONCE_CACHE) {
    const oldest = nonces.values().next().value;
    if (oldest) nonces.delete(oldest);
  }
  nonces.add(nonce);
}

/**
 * Validates an offline biometric attendance transaction before cloud persistence:
 * 1. Schema completeness
 * 2. Mandatory liveness PAD pass + calibrated threshold enforcement
 * 3. Timestamp anti-replay window check (<= 7 days old, <= 5 mins future)
 * 4. Canonical SHA-256 payload integrity check
 * 5. Anti-replay nonce uniqueness check
 */
export function validateOfflineAttendanceTransaction(
  tx: any,
  seenNonces: Set<string> = defaultSeenNonces
): SyncValidationResult {
  if (!tx || typeof tx !== 'object') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_BODY',
      error: 'Payload transaksi presensi tidak valid.',
    };
  }

  const {
    transactionId,
    nonce,
    createdAtEpochMs,
    bioMode,
    record,
    verificationProof,
    payloadHash,
  } = tx;

  if (
    typeof transactionId !== 'string' ||
    !transactionId ||
    typeof nonce !== 'string' ||
    !nonce ||
    typeof createdAtEpochMs !== 'number' ||
    !Number.isFinite(createdAtEpochMs) ||
    typeof payloadHash !== 'string' ||
    !payloadHash ||
    !record ||
    typeof record.nik !== 'string' ||
    !record.nik ||
    typeof record.tanggal !== 'string' ||
    !record.tanggal ||
    typeof record.timestamp !== 'string' ||
    !record.timestamp ||
    !verificationProof ||
    typeof verificationProof !== 'object'
  ) {
    return {
      ok: false,
      status: 400,
      code: 'INCOMPLETE_TRANSACTION',
      error: 'Metadata transaksi presensi biometrik tidak lengkap.',
    };
  }

  if (verificationProof.livenessPassed !== true) {
    return {
      ok: false,
      status: 403,
      code: 'LIVENESS_REQUIRED',
      error: 'Transaksi ditolak: pemeriksaan liveness PAD belum lolos.',
    };
  }

  const matchMethod = verificationProof.matchMethod === '1:1' ? '1:1' : '1:N';
  const minThreshold = matchMethod === '1:1' ? 0.44 : 0.48;
  const similarityScore = Number(verificationProof.similarityScore ?? 0);

  if (!Number.isFinite(similarityScore) || similarityScore < minThreshold) {
    return {
      ok: false,
      status: 403,
      code: 'SCORE_BELOW_THRESHOLD',
      error: `Transaksi ditolak: skor kecocokan (${similarityScore.toFixed(3)}) di bawah ambang keamanan (${minThreshold}).`,
    };
  }

  const now = Date.now();
  if (createdAtEpochMs > now + 5 * 60 * 1000) {
    return {
      ok: false,
      status: 400,
      code: 'FUTURE_TIMESTAMP',
      error: 'Timestamp transaksi berada di masa depan.',
    };
  }
  if (now - createdAtEpochMs > 7 * 24 * 60 * 60 * 1000) {
    return {
      ok: false,
      status: 400,
      code: 'EXPIRED_TRANSACTION',
      error: 'Transaksi offline sudah kedaluwarsa (> 7 hari).',
    };
  }

  const canonical = JSON.stringify({
    transactionId,
    nonce,
    createdAtEpochMs,
    bioMode,
    nik: record.nik,
    tanggal: record.tanggal,
    timestamp: record.timestamp,
    verificationProof,
  });

  const canonicalHash = createHash('sha256').update(canonical).digest('hex');
  if (canonicalHash !== payloadHash) {
    return {
      ok: false,
      status: 400,
      code: 'PAYLOAD_TAMPERED',
      error: 'Integritas hash transaksi tidak cocok (kemungkinan manipulasi data lokal).',
    };
  }

  if (seenNonces.has(nonce)) {
    return {
      ok: false,
      status: 409,
      code: 'REPLAY_DETECTED',
      error: 'Anti-replay: nonce transaksi sudah pernah disinkronkan.',
    };
  }

  trackNonce(seenNonces, nonce);

  return {
    ok: true,
    status: 200,
    code: 'VERIFIED_SYNC',
    canonicalHash,
  };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method Not Allowed' });
  }

  const result = validateOfflineAttendanceTransaction(req.body, new Set<string>());
  if (!result.ok) {
    return res.status(result.status).json({
      success: false,
      code: result.code,
      error: result.error,
    });
  }

  // Durable anti-replay: a unique nonce hash and transaction ID are reserved in
  // MariaDB so restarts and multiple app instances cannot accept the same proof.
  const nonceHash = createHash('sha256').update(String(req.body.nonce)).digest('hex');
  const transactionId = String(req.body.transactionId);
  const db = getDatabasePool();
  try {
    await db.execute(
      'INSERT INTO hrd_used_nonces (nonce_hash, transaction_id, payload_hash) VALUES (?, ?, ?)',
      [nonceHash, transactionId, result.canonicalHash],
    );
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code !== 'ER_DUP_ENTRY') throw error;
    const [rows] = await db.execute(
      'SELECT nonce_hash, transaction_id, payload_hash FROM hrd_used_nonces WHERE nonce_hash = ? OR transaction_id = ? LIMIT 1',
      [nonceHash, transactionId],
    );
    const existing = (rows as Array<{ nonce_hash: string; transaction_id: string; payload_hash: string }>)[0];
    // Idempotent retry is allowed only for the exact same transaction and nonce.
    if (!existing || existing.nonce_hash !== nonceHash || existing.transaction_id !== transactionId || existing.payload_hash !== result.canonicalHash) {
      return res.status(409).json({
        success: false,
        code: 'REPLAY_DETECTED',
        error: 'Anti-replay: nonce atau ID transaksi sudah digunakan oleh transaksi lain.',
      });
    }
  }

  return res.status(200).json({
    success: true,
    code: result.code,
    transactionId,
    verifiedAt: new Date().toISOString(),
  });
}
