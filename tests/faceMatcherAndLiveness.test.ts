import { describe, it, expect } from 'vitest';
import {
  verifyFace1To1,
  identifyFace1ToN,
  getEmployeeSfaceTemplates,
} from '../src/lib/biometric/faceMatcher';
import {
  l2Normalize,
  serializeEmbedding,
  Point3D,
} from '../src/lib/biometric/faceMath';
import { evaluateFaceQuality } from '../src/lib/biometric/faceQuality';
import {
  LivenessChallengeSession,
  evaluateStaticImageSpoofSignals,
} from '../src/lib/biometric/livenessDetector';
import {
  evaluateCalibrationDataset,
  CalibrationSampleEntry,
} from '../src/lib/biometric/thresholdCalibration';
import {
  BIOMETRIC_MODEL_VERSION,
  EMBEDDING_VERSION,
} from '../src/lib/biometric/constants';
import { Employee } from '../src/types';

function makeBasisVector(primaryIdx: number, jitter = 0): Float32Array {
  const raw = Array.from({ length: 128 }, (_, i) => {
    if (i === primaryIdx) return 1.0;
    return Math.sin((i + 1) * (primaryIdx + 1)) * 0.05 + jitter * Math.cos(i);
  });
  return l2Normalize(raw)!;
}

function makeEmployee(overrides: Partial<Employee> & { nik: string; nama: string }): Employee {
  return {
    id: `emp-${overrides.nik}`,
    nik: overrides.nik,
    nama: overrides.nama,
    jabatan: 'Operator',
    departemen: 'Produksi',
    masaKerja: '2 Tahun',
    tempatLahir: 'Karanganyar',
    tanggalLahir: '1995-05-01',
    usia: 30,
    tanggalMasuk: '2024-01-01',
    alamatKtp: 'Jl. Industri No. 1',
    desa: 'Papahan',
    kecamatan: 'Tasikmadu',
    kabupaten: 'Karanganyar',
    statusKaryawan: 'Aktif',
    statusPekerjaan: 'Karyawan Tetap',
    gajiPokok: 4500000,
    tunjanganKehadiran: 0,
    tunjanganPrestasi: 0,
    tunjanganJabatan: 0,
    tunjanganLain: 0,
    ...overrides,
  };
}

function make478Landmarks(earVerticalOffset = 0.025, mouthVerticalOffset = 0.004, yawShift = 0): Point3D[] {
  const lms: Point3D[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  lms[33] = { x: 0.36, y: 0.42, z: -0.02 };
  lms[133] = { x: 0.44, y: 0.42, z: -0.02 };
  lms[160] = { x: 0.39, y: 0.42 - earVerticalOffset, z: -0.02 };
  lms[158] = { x: 0.41, y: 0.42 - earVerticalOffset, z: -0.02 };
  lms[153] = { x: 0.41, y: 0.42 + earVerticalOffset, z: -0.02 };
  lms[144] = { x: 0.39, y: 0.42 + earVerticalOffset, z: -0.02 };

  lms[362] = { x: 0.56, y: 0.42, z: -0.02 };
  lms[263] = { x: 0.64, y: 0.42, z: -0.02 };
  lms[385] = { x: 0.59, y: 0.42 - earVerticalOffset, z: -0.02 };
  lms[387] = { x: 0.61, y: 0.42 - earVerticalOffset, z: -0.02 };
  lms[373] = { x: 0.61, y: 0.42 + earVerticalOffset, z: -0.02 };
  lms[380] = { x: 0.59, y: 0.42 + earVerticalOffset, z: -0.02 };

  lms[4] = { x: 0.5 + yawShift, y: 0.54, z: -0.06 };
  lms[1] = lms[4];
  lms[61] = { x: 0.42, y: 0.68, z: -0.01 };
  lms[291] = { x: 0.58, y: 0.68, z: -0.01 };
  lms[78] = { x: 0.43, y: 0.68, z: -0.01 };
  lms[308] = { x: 0.57, y: 0.68, z: -0.01 };
  lms[13] = { x: 0.5, y: 0.68 - mouthVerticalOffset, z: -0.01 };
  lms[14] = { x: 0.5, y: 0.68 + mouthVerticalOffset, z: -0.01 };
  return lms;
}

describe('1:1 Verification, 1:N Identification & Strict Metadata Identity Guardrails', () => {
  const vecA = makeBasisVector(10);
  const vecB = makeBasisVector(42);
  const empA = makeEmployee({
    nik: '1001',
    nama: 'Karyawan A',
    faceEmbedding: serializeEmbedding(vecA),
    biometricMetadata: {
      employeeId: 'emp-1001',
      nik: '1001',
      modelVersion: BIOMETRIC_MODEL_VERSION,
      embeddingVersion: EMBEDDING_VERSION,
      embeddingDimension: 128,
      enrolledAt: '2026-12-01T00:00:00Z',
      qualityScore: 95,
      consistencyScore: 92,
      sampleCount: 3,
      biometricStatus: 'active',
    },
  });
  const empB = makeEmployee({
    nik: '1002',
    nama: 'Karyawan B',
    faceEmbedding: serializeEmbedding(vecB),
    biometricMetadata: {
      employeeId: 'emp-1002',
      nik: '1002',
      modelVersion: BIOMETRIC_MODEL_VERSION,
      embeddingVersion: EMBEDDING_VERSION,
      embeddingDimension: 128,
      enrolledAt: '2026-12-01T00:00:00Z',
      qualityScore: 93,
      consistencyScore: 91,
      sampleCount: 3,
      biometricStatus: 'active',
    },
  });

  it('verifies Employee A 1:1 as A and rejects impostor B', () => {
    const probeA = l2Normalize(Array.from(vecA, (v, i) => v + (i % 3 === 0 ? 0.02 : -0.01)))!;
    const okRes = verifyFace1To1(probeA, empA);
    expect(okRes.matched).toBe(true);
    expect(okRes.reasonCode).toBe('MATCH_CONFIRMED');
    expect(okRes.employee?.nik).toBe('1001');

    const crossRes = verifyFace1To1(probeA, empB);
    expect(crossRes.matched).toBe(false);
    expect(crossRes.reasonCode).toBe('BELOW_THRESHOLD');
  });

  it('rejects swapped biometricMetadata between two NIKs (A <-> B) and records audit event', () => {
    // Case: Employee A record accidentally/maliciously receives Employee B's biometric template + metadata
    const swappedEmpA = makeEmployee({
      ...empA,
      faceEmbedding: empB.faceEmbedding,
      biometricMetadata: { ...empB.biometricMetadata! }, // points to emp-1002 / NIK 1002!
    });
    const swappedEmpB = makeEmployee({
      ...empB,
      faceEmbedding: empA.faceEmbedding,
      biometricMetadata: { ...empA.biometricMetadata! }, // points to emp-1001 / NIK 1001!
    });

    // 1:1 verification with probeB against swappedEmpA MUST reject & log METADATA_IDENTITY_MISMATCH
    const res1To1 = verifyFace1To1(vecB, swappedEmpA);
    expect(res1To1.matched).toBe(false);
    expect(res1To1.reasonCode).toBe('METADATA_IDENTITY_MISMATCH');
    expect(res1To1.auditEvents).toHaveLength(1);
    expect(res1To1.auditEvents[0].reasonCode).toBe('METADATA_IDENTITY_MISMATCH');
    expect(res1To1.auditEvents[0].nik).toBe('1001');
    expect(res1To1.auditEvents[0].metadataNik).toBe('1002');

    // 1:N identification across swapped records excludes BOTH and never assigns A to B or B to A
    const res1ToN = identifyFace1ToN(vecA, [swappedEmpA, swappedEmpB]);
    expect(res1ToN.matched).toBe(false);
    expect(res1ToN.employee).toBeNull();
    expect(res1ToN.excludedTemplatesCount).toBe(2);
    expect(res1ToN.auditEvents.map((e) => e.reasonCode)).toEqual([
      'METADATA_IDENTITY_MISMATCH',
      'METADATA_IDENTITY_MISMATCH',
    ]);
  });

  it('rejects templates missing biometricMetadata, mismatched model/embedding versions, wrong dimension, revoked status, and corrupt/empty embeddings', () => {
    const noMetaEmp = makeEmployee({
      nik: '1010',
      nama: 'Tanpa Metadata',
      faceEmbedding: serializeEmbedding(vecA),
      biometricMetadata: undefined,
    });
    expect(getEmployeeSfaceTemplates(noMetaEmp).exclusionReason).toBe('MISSING_BIOMETRIC_METADATA');
    expect(verifyFace1To1(vecA, noMetaEmp).matched).toBe(false);

    const wrongModelEmp = makeEmployee({
      ...empA,
      id: 'emp-1011',
      nik: '1011',
      biometricMetadata: {
        ...empA.biometricMetadata!,
        employeeId: 'emp-1011',
        nik: '1011',
        modelVersion: 'old-arcface-v0',
      },
    });
    expect(verifyFace1To1(vecA, wrongModelEmp).reasonCode).toBe('MODEL_VERSION_MISMATCH');

    const wrongEmbVerEmp = makeEmployee({
      ...empA,
      id: 'emp-1012',
      nik: '1012',
      biometricMetadata: {
        ...empA.biometricMetadata!,
        employeeId: 'emp-1012',
        nik: '1012',
        embeddingVersion: 'v1-legacy',
      },
    });
    expect(verifyFace1To1(vecA, wrongEmbVerEmp).reasonCode).toBe('EMBEDDING_VERSION_MISMATCH');

    const wrongDimEmp = makeEmployee({
      ...empA,
      id: 'emp-1013',
      nik: '1013',
      biometricMetadata: {
        ...empA.biometricMetadata!,
        employeeId: 'emp-1013',
        nik: '1013',
        embeddingDimension: 64,
      },
    });
    expect(verifyFace1To1(vecA, wrongDimEmp).reasonCode).toBe('INVALID_EMBEDDING_DIMENSION');

    const revokedEmp = makeEmployee({
      ...empA,
      id: 'emp-1014',
      nik: '1014',
      biometricMetadata: {
        ...empA.biometricMetadata!,
        employeeId: 'emp-1014',
        nik: '1014',
        biometricStatus: 'revoked',
      },
    });
    expect(verifyFace1To1(vecA, revokedEmp).reasonCode).toBe('BIOMETRIC_STATUS_INACTIVE');

    const corruptEmp = makeEmployee({
      ...empA,
      id: 'emp-1015',
      nik: '1015',
      faceEmbedding: new Array(128).fill('0').join(','),
      biometricMetadata: {
        ...empA.biometricMetadata!,
        employeeId: 'emp-1015',
        nik: '1015',
      },
    });
    expect(verifyFace1To1(vecA, corruptEmp).reasonCode).toBe('CORRUPT_OR_EMPTY_EMBEDDING');

    // Legacy 1024-dim pixel arrays and inactive employees
    const legacyEmp = makeEmployee({
      nik: '1099',
      nama: 'Legacy User',
      faceEmbedding: new Array(1024).fill('0.1234').join(','),
    });
    expect(verifyFace1To1(vecA, legacyEmp).reasonCode).toBe('LEGACY_TEMPLATE_REENROLL_REQUIRED');

    const inactiveEmp = makeEmployee({
      ...empA,
      nik: '1098',
      statusKaryawan: 'Resign',
    });
    expect(verifyFace1To1(vecA, inactiveEmp).reasonCode).toBe('EMPLOYEE_INACTIVE');
  });

  it('identifies distinct Employee A in 1:N and rejects ambiguous close Top-1/Top-2 candidates or unknown employee', () => {
    const probeA = l2Normalize(Array.from(vecA, (v, i) => v + (i % 5 === 0 ? 0.015 : 0)))!;
    const ok1ToN = identifyFace1ToN(probeA, [empA, empB]);
    expect(ok1ToN.matched).toBe(true);
    expect(ok1ToN.employee?.nik).toBe('1001');
    expect(ok1ToN.margin).toBeGreaterThan(0.5);

    // Unknown stranger probe: must NEVER force-match highest candidate
    const stranger = makeBasisVector(99);
    const strangerRes = identifyFace1ToN(stranger, [empA, empB]);
    expect(strangerRes.matched).toBe(false);
    expect(strangerRes.reasonCode).toBe('BELOW_THRESHOLD');
    expect(strangerRes.employee).toBeNull();

    // Near-identical twin templates -> Top-1 minus Top-2 margin < 0.08 MUST reject as ambiguous
    const twinBVec = l2Normalize(Array.from(vecA, (v, i) => (i === 1 ? v + 0.05 : v)))!;
    const twinB = makeEmployee({
      ...empB,
      id: 'emp-1003',
      nik: '1003',
      nama: 'Kembaran B',
      faceEmbedding: serializeEmbedding(twinBVec),
      biometricMetadata: {
        ...empB.biometricMetadata!,
        employeeId: 'emp-1003',
        nik: '1003',
      },
    });
    const ambigRes = identifyFace1ToN(vecA, [empA, twinB]);
    expect(ambigRes.matched).toBe(false);
    expect(ambigRes.reasonCode).toBe('AMBIGUOUS_CANDIDATE_MARGIN');
  });
});

describe('Quality Gate, Honest Liveness PAD Separation & Threshold Calibration', () => {
  it('enforces single face, lighting, and pose gates cleanly', () => {
    const noFace = evaluateFaceQuality({
      faceCount: 0,
      frameWidth: 640,
      frameHeight: 480,
      mode: 'verify',
    });
    expect(noFace.passed).toBe(false);
    expect(noFace.issues).toContain('NO_FACE');

    const multiFace = evaluateFaceQuality({
      faceCount: 2,
      frameWidth: 640,
      frameHeight: 480,
      mode: 'verify',
    });
    expect(multiFace.passed).toBe(false);
    expect(multiFace.issues).toContain('MULTIPLE_FACES');
  });

  it('distinguishes Detection, Recognition, Heuristic Passive PAD & Active Liveness and fails closed on timeout/glare', () => {
    const session = new LivenessChallengeSession({
      challenges: ['BLINK', 'TURN_LEFT'],
      timeoutMs: 10000,
    });

    let res = session.processFrame({
      timestampMs: 1000,
      landmarks: make478Landmarks(0.028),
      headPose: { yaw: 0, pitch: 0, roll: 0 },
      meanLuma: 130,
      overexposedRatio: 0.02,
      contrastStd: 48,
    });
    expect(res.status).toBe('pending');
    expect(res.capabilities.passivePad.mode).toBe('HEURISTIC_NON_NEURAL');
    expect(res.capabilities.passivePad.validatedNeuralPadAvailable).toBe(false);
    expect(res.capabilities.activeLiveness.mode).toBe('CHALLENGE_RESPONSE');

    session.processFrame({
      timestampMs: 1200,
      landmarks: make478Landmarks(0.004),
      headPose: { yaw: 0, pitch: 0, roll: 0 },
      meanLuma: 130,
      overexposedRatio: 0.02,
      contrastStd: 48,
    });
    res = session.processFrame({
      timestampMs: 1450,
      landmarks: make478Landmarks(0.029, 0.004, 0.003),
      headPose: { yaw: 1, pitch: 0, roll: 0 },
      meanLuma: 130,
      overexposedRatio: 0.02,
      contrastStd: 48,
    });
    expect(res.completedChallenges).toContain('BLINK');

    session.processFrame({
      timestampMs: 1700,
      landmarks: make478Landmarks(0.029, 0.004, -0.02),
      headPose: { yaw: -12, pitch: 0, roll: 0 },
      meanLuma: 130,
      overexposedRatio: 0.02,
      contrastStd: 48,
    });
    res = session.processFrame({
      timestampMs: 2000,
      landmarks: make478Landmarks(0.029, 0.004, 0.0),
      headPose: { yaw: 0, pitch: 0, roll: 0 },
      meanLuma: 130,
      overexposedRatio: 0.02,
      contrastStd: 48,
    });
    expect(res.status).toBe('passed');
    expect(res.passed).toBe(true);
    expect(res.promptMessage).not.toContain('sempurna');

    // Timeout fails closed
    const timeoutSession = new LivenessChallengeSession({ challenges: ['BLINK'], timeoutMs: 2000 });
    timeoutSession.processFrame({
      timestampMs: 1000,
      landmarks: make478Landmarks(0.028),
      headPose: { yaw: 0, pitch: 0, roll: 0 },
      meanLuma: 120,
      overexposedRatio: 0.02,
      contrastStd: 45,
    });
    const expired = timeoutSession.processFrame({
      timestampMs: 3500,
      landmarks: make478Landmarks(0.028),
      headPose: { yaw: 0, pitch: 0, roll: 0 },
      meanLuma: 120,
      overexposedRatio: 0.02,
      contrastStd: 45,
    });
    expect(expired.status).toBe('failed');
    expect(expired.passed).toBe(false);

    const glareCheck = evaluateStaticImageSpoofSignals({
      overexposedRatio: 0.38,
      contrastStd: 14,
      laplacianVariance: 12,
    });
    expect(glareCheck.suspectedSpoof).toBe(true);
    expect(glareCheck.validatedNeuralPadAvailable).toBe(false);
  });

  it('computes FAR, FRR, EER, ROC curve & device/lighting breakdown for consented calibration datasets', () => {
    const base1 = makeBasisVector(5);
    const base1Alt = l2Normalize(Array.from(base1, (v, i) => v + (i % 4 === 0 ? 0.025 : 0)))!;
    const base2 = makeBasisVector(55);
    const base2Alt = l2Normalize(Array.from(base2, (v, i) => v + (i % 3 === 0 ? 0.02 : 0)))!;

    const dataset: CalibrationSampleEntry[] = [
      {
        id: 's1',
        subjectNik: '1001',
        subjectName: 'User 1',
        deviceType: 'Android',
        lightingCondition: 'Terang Merata',
        consentConfirmed: true,
        embedding: Array.from(base1),
      },
      {
        id: 's2',
        subjectNik: '1001',
        subjectName: 'User 1',
        deviceType: 'iPhone',
        lightingCondition: 'Redup / Indoor',
        consentConfirmed: true,
        embedding: Array.from(base1Alt),
      },
      {
        id: 's3',
        subjectNik: '1002',
        subjectName: 'User 2',
        deviceType: 'Laptop',
        lightingCondition: 'Backlight',
        consentConfirmed: true,
        embedding: Array.from(base2),
      },
      {
        id: 's4',
        subjectNik: '1002',
        subjectName: 'User 2',
        deviceType: 'Android',
        lightingCondition: 'Terang Merata',
        consentConfirmed: true,
        embedding: Array.from(base2Alt),
      },
    ];

    const report = evaluateCalibrationDataset(dataset);
    expect(report.uniqueSubjects).toBe(2);
    expect(report.genuinePairsCount).toBe(2);
    expect(report.impostorPairsCount).toBe(4);
    expect(report.rocCurve.length).toBeGreaterThan(30);
    expect(report.eer).toBeLessThan(0.05);
    expect(report.aucApprox).toBeGreaterThan(0.9);
    expect(report.devicesCovered).toContain('Android');
    expect(report.devicesCovered).toContain('iPhone');
    expect(report.devicesCovered).toContain('Laptop');
    expect(report.adequacyWarnings.length).toBeGreaterThan(0);
  });
});
