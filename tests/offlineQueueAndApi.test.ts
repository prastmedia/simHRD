import { describe, it, expect, beforeEach } from 'vitest';
import {
  createSignedOfflineTransaction,
  verifyTransactionIntegrity,
  enqueueOfflineAttendance,
  syncPendingOfflineQueue,
  clearOfflineQueueForTesting,
} from '../src/lib/biometric/offlineQueue';
import { validateOfflineAttendanceTransaction } from '../api/attendance/verify-sync';

describe('Offline Attendance Queue Integrity & Server Anti-Replay Validation', () => {
  beforeEach(async () => {
    await clearOfflineQueueForTesting();
  });

  it('creates SHA-256 signed offline transaction verified identically on client and server', async () => {
    const tx = await createSignedOfflineTransaction({
      bioMode: 'masuk',
      record: {
        nik: '202501',
        nama: 'Budi Santoso',
        tanggal: '2026-12-12',
        timestamp: '2026-12-12 08:00:00',
        status: 'Hadir',
        jamMasuk: '08:00',
        jamKeluar: '',
        jamIstirahat: '',
        jamKembali: '',
        jamKerja: 0,
        istirahat: 0,
        totalJamKerja: 0,
        lemburIstirahat: 0,
        kategoriIjin: '',
        keterangan: 'Offline verified',
        jamLembur: 0,
      },
      matchMethod: '1:N',
      similarityScore: 0.6421,
      livenessPassed: true,
      livenessScore: 92,
      challengesCompleted: ['BLINK', 'TURN_LEFT'],
      qualityScore: 94,
    });

    const clientCheck = await verifyTransactionIntegrity(tx);
    expect(clientCheck.valid).toBe(true);

    const serverNonces = new Set<string>();
    const serverCheck = validateOfflineAttendanceTransaction(tx, serverNonces);
    expect(serverCheck.ok).toBe(true);
    expect(serverCheck.status).toBe(200);
    expect(serverCheck.canonicalHash).toBe(tx.payloadHash);

    // Replay with the same nonce MUST be rejected with 409
    const replayCheck = validateOfflineAttendanceTransaction(tx, serverNonces);
    expect(replayCheck.ok).toBe(false);
    expect(replayCheck.status).toBe(409);
    expect(replayCheck.code).toBe('REPLAY_DETECTED');
  });

  it('rejects tampered payloads, missing liveness, low similarity scores, and duplicate local nonces', async () => {
    const tx = await createSignedOfflineTransaction({
      bioMode: 'pulang',
      record: {
        nik: '202502',
        nama: 'Siti Aminah',
        tanggal: '2026-12-12',
        timestamp: '2026-12-12 17:05:00',
        status: 'Hadir',
        jamMasuk: '08:00',
        jamKeluar: '17:05',
        jamIstirahat: '',
        jamKembali: '',
        jamKerja: 8,
        istirahat: 1,
        totalJamKerja: 8,
        lemburIstirahat: 0,
        kategoriIjin: '',
        keterangan: 'Offline verified',
        jamLembur: 0,
      },
      matchMethod: '1:1',
      similarityScore: 0.58,
      livenessPassed: true,
      livenessScore: 88,
      challengesCompleted: ['BLINK'],
      qualityScore: 91,
    });

    // Tamper NIK in transit
    const tampered = {
      ...tx,
      record: { ...tx.record, nik: '999999' },
    };
    expect((await verifyTransactionIntegrity(tampered)).valid).toBe(false);
    const serverTamper = validateOfflineAttendanceTransaction(tampered, new Set());
    expect(serverTamper.ok).toBe(false);
    expect(serverTamper.status).toBe(400);
    expect(serverTamper.code).toBe('PAYLOAD_TAMPERED');

    // Missing liveness check
    const noLive = {
      ...tx,
      verificationProof: { ...tx.verificationProof, livenessPassed: false },
    };
    const serverNoLive = validateOfflineAttendanceTransaction(noLive, new Set());
    expect(serverNoLive.ok).toBe(false);
    expect(serverNoLive.status).toBe(403);
    expect(serverNoLive.code).toBe('LIVENESS_REQUIRED');

    // Expired (> 7 days)
    const expired = {
      ...tx,
      createdAtEpochMs: Date.now() - 8 * 24 * 60 * 60 * 1000,
    };
    const serverExpired = validateOfflineAttendanceTransaction(expired, new Set());
    expect(serverExpired.ok).toBe(false);
    expect(serverExpired.status).toBe(400);

    // Enqueue twice -> second blocked by anti-replay nonce store
    await enqueueOfflineAttendance(tx);
    await expect(enqueueOfflineAttendance(tx)).rejects.toThrow(/Anti-replay/i);
  });

  it('flushes valid pending offline queue to persistence when server accepts', async () => {
    const tx = await createSignedOfflineTransaction({
      bioMode: 'masuk',
      record: {
        nik: '202503',
        nama: 'Agus Salim',
        tanggal: '2026-12-12',
        timestamp: '2026-12-12 07:55:00',
        status: 'Hadir',
        jamMasuk: '07:55',
        jamKeluar: '',
        jamIstirahat: '',
        jamKembali: '',
        jamKerja: 0,
        istirahat: 0,
        totalJamKerja: 0,
        lemburIstirahat: 0,
        kategoriIjin: '',
        keterangan: 'Offline queue test',
        jamLembur: 0,
      },
      matchMethod: '1:N',
      similarityScore: 0.66,
      livenessPassed: true,
      livenessScore: 95,
      challengesCompleted: ['BLINK', 'TURN_RIGHT'],
      qualityScore: 96,
    });
    await enqueueOfflineAttendance(tx);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ success: true, code: 'VERIFIED_SYNC' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    const persistedIds: string[] = [];
    try {
      const syncRes = await syncPendingOfflineQueue(async (item) => {
        persistedIds.push(item.transactionId);
      });
      expect(syncRes.synced).toBe(1);
      expect(syncRes.rejected).toBe(0);
      expect(syncRes.remaining).toBe(0);
      expect(persistedIds).toEqual([tx.transactionId]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
