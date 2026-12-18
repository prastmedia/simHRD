import {
  BIOMETRIC_THRESHOLDS,
  BIOMETRIC_MODEL_VERSION,
  EMBEDDING_DIMENSION,
  EMBEDDING_VERSION,
} from './constants';
import {
  computeNormalizedCentroid,
  cosineSimilarity,
  deserializeEmbedding,
  isLegacyTemplateString,
} from './faceMath';
import { Employee } from '../../types';

export type TemplateExclusionReason =
  | 'NO_BIOMETRIC_DATA'
  | 'LEGACY_TEMPLATE_DETECTED'
  | 'MISSING_BIOMETRIC_METADATA'
  | 'METADATA_IDENTITY_MISMATCH'
  | 'MODEL_VERSION_MISMATCH'
  | 'EMBEDDING_VERSION_MISMATCH'
  | 'INVALID_EMBEDDING_DIMENSION'
  | 'BIOMETRIC_STATUS_INACTIVE'
  | 'CORRUPT_OR_EMPTY_EMBEDDING';

export interface BiometricTemplateAuditEvent {
  employeeId: string;
  nik: string;
  nama: string;
  reasonCode: TemplateExclusionReason;
  message: string;
  metadataEmployeeId?: string;
  metadataNik?: string;
  metadataModelVersion?: string;
  metadataEmbeddingVersion?: string;
  metadataDimension?: number;
  metadataStatus?: string;
}

export interface EmployeeTemplateValidationResult {
  valid: boolean;
  vectors: Float32Array[];
  centroid: Float32Array | null;
  hasLegacyOnly: boolean;
  exclusionReason?: TemplateExclusionReason;
  auditEvent?: BiometricTemplateAuditEvent;
}

export interface BiometricMatchCandidate {
  employee: Employee;
  similarity: number;
  templateSource: 'centroid' | 'multi-sample' | 'legacy-embedding';
}

export interface VerificationResult1To1 {
  matched: boolean;
  reasonCode:
    | 'MATCH_CONFIRMED'
    | 'BELOW_THRESHOLD'
    | 'NO_BIOMETRIC_TEMPLATE'
    | 'LEGACY_TEMPLATE_REENROLL_REQUIRED'
    | 'MISSING_BIOMETRIC_METADATA'
    | 'METADATA_IDENTITY_MISMATCH'
    | 'MODEL_VERSION_MISMATCH'
    | 'EMBEDDING_VERSION_MISMATCH'
    | 'INVALID_EMBEDDING_DIMENSION'
    | 'BIOMETRIC_STATUS_INACTIVE'
    | 'CORRUPT_OR_EMPTY_EMBEDDING'
    | 'EMPLOYEE_INACTIVE'
    | 'INVALID_PROBE';
  similarity: number;
  threshold: number;
  employee: Employee | null;
  message: string;
  auditEvents: BiometricTemplateAuditEvent[];
}

export interface IdentificationResult1ToN {
  matched: boolean;
  reasonCode:
    | 'IDENTIFIED'
    | 'BELOW_THRESHOLD'
    | 'AMBIGUOUS_CANDIDATE_MARGIN'
    | 'NO_ENROLLED_EMPLOYEES'
    | 'LEGACY_ONLY_DATABASE'
    | 'INVALID_PROBE';
  employee: Employee | null;
  top1Similarity: number;
  top2Similarity: number;
  margin: number;
  threshold: number;
  requiredMargin: number;
  candidatesEvaluated: number;
  legacyEmployeesCount: number;
  excludedTemplatesCount: number;
  topCandidates: Array<{ nik: string; nama: string; similarity: number }>;
  message: string;
  auditEvents: BiometricTemplateAuditEvent[];
}

function buildAuditEvent(
  emp: Employee,
  reasonCode: TemplateExclusionReason,
  message: string
): BiometricTemplateAuditEvent {
  const meta = emp.biometricMetadata;
  return {
    employeeId: emp.id,
    nik: emp.nik,
    nama: emp.nama,
    reasonCode,
    message,
    metadataEmployeeId: meta?.employeeId,
    metadataNik: meta?.nik,
    metadataModelVersion: meta?.modelVersion,
    metadataEmbeddingVersion: meta?.embeddingVersion,
    metadataDimension: meta?.embeddingDimension,
    metadataStatus: meta?.biometricStatus,
  };
}

/**
 * Strictly extract & validate 128-d SFace templates stored on an Employee record.
 * Fail-closed rules enforced:
 *  - biometricMetadata MUST exist (templates without metadata are NEVER treated as valid).
 *  - biometricMetadata.employeeId MUST equal employee.id.
 *  - biometricMetadata.nik MUST equal employee.nik.
 *  - biometricMetadata.modelVersion MUST equal BIOMETRIC_MODEL_VERSION.
 *  - biometricMetadata.embeddingVersion MUST equal EMBEDDING_VERSION.
 *  - biometricMetadata.embeddingDimension MUST equal 128.
 *  - biometricMetadata.biometricStatus MUST equal 'active'.
 *  - Deserialized vectors MUST be valid non-zero 128-d L2-normalized embeddings.
 * Any discrepancy excludes the template from matching and emits an audit event.
 */
export function getEmployeeSfaceTemplates(emp: Employee): EmployeeTemplateValidationResult {
  const hasRawEmbeddingFields =
    Boolean(emp.faceEmbedding && emp.faceEmbedding.trim().length > 0) ||
    Boolean(emp.faceEmbedding2 && emp.faceEmbedding2.trim().length > 0) ||
    (Array.isArray(emp.faceSamples) && emp.faceSamples.length > 0);

  const hasLegacyString =
    isLegacyTemplateString(emp.faceEmbedding) || isLegacyTemplateString(emp.faceEmbedding2);

  const meta = emp.biometricMetadata;

  if (!meta) {
    if (hasLegacyString) {
      const msg = `Template wajah ${emp.nama} (NIK: ${emp.nik}) masih format lama tanpa metadata SFace. Wajib registrasi ulang.`;
      return {
        valid: false,
        vectors: [],
        centroid: null,
        hasLegacyOnly: true,
        exclusionReason: 'LEGACY_TEMPLATE_DETECTED',
        auditEvent: buildAuditEvent(emp, 'LEGACY_TEMPLATE_DETECTED', msg),
      };
    }

    if (hasRawEmbeddingFields) {
      const msg = `Template biometrik ${emp.nama} (NIK: ${emp.nik}) ditolak karena tidak memiliki biometricMetadata terikat.`;
      return {
        valid: false,
        vectors: [],
        centroid: null,
        hasLegacyOnly: false,
        exclusionReason: 'MISSING_BIOMETRIC_METADATA',
        auditEvent: buildAuditEvent(emp, 'MISSING_BIOMETRIC_METADATA', msg),
      };
    }

    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: false,
      exclusionReason: 'NO_BIOMETRIC_DATA',
    };
  }

  // 1. Strict identity binding check (catches swapped NIK / swapped employeeId templates)
  if (!meta.employeeId || !meta.nik || meta.employeeId !== emp.id || meta.nik !== emp.nik) {
    const msg = `ALERT IDENTITAS BIOMETRIK: Metadata template tidak cocok dengan karyawan ${emp.nama} (record id=${emp.id}, nik=${emp.nik} vs metadata employeeId=${meta.employeeId || '-'}, nik=${meta.nik || '-'}). Template dikeluarkan dari pencocokan.`;
    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: false,
      exclusionReason: 'METADATA_IDENTITY_MISMATCH',
      auditEvent: buildAuditEvent(emp, 'METADATA_IDENTITY_MISMATCH', msg),
    };
  }

  // 2. Biometric status check
  if (meta.biometricStatus !== 'active') {
    const msg = `Status biometrik ${emp.nama} (NIK: ${emp.nik}) tidak aktif (${meta.biometricStatus}). Wajib aktivasi/registrasi ulang.`;
    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: hasLegacyString || meta.biometricStatus === 'needs_re_enroll',
      exclusionReason: 'BIOMETRIC_STATUS_INACTIVE',
      auditEvent: buildAuditEvent(emp, 'BIOMETRIC_STATUS_INACTIVE', msg),
    };
  }

  // 3. Model version check
  if (meta.modelVersion !== BIOMETRIC_MODEL_VERSION) {
    const msg = `Versi model biometrik ${emp.nama} (NIK: ${emp.nik}) tidak cocok (${meta.modelVersion} != ${BIOMETRIC_MODEL_VERSION}).`;
    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: hasLegacyString,
      exclusionReason: 'MODEL_VERSION_MISMATCH',
      auditEvent: buildAuditEvent(emp, 'MODEL_VERSION_MISMATCH', msg),
    };
  }

  // 4. Embedding version check
  if (meta.embeddingVersion !== EMBEDDING_VERSION) {
    const msg = `Versi embedding biometrik ${emp.nama} (NIK: ${emp.nik}) tidak cocok (${meta.embeddingVersion} != ${EMBEDDING_VERSION}).`;
    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: hasLegacyString,
      exclusionReason: 'EMBEDDING_VERSION_MISMATCH',
      auditEvent: buildAuditEvent(emp, 'EMBEDDING_VERSION_MISMATCH', msg),
    };
  }

  // 5. Embedding dimension check
  if (meta.embeddingDimension !== EMBEDDING_DIMENSION) {
    const msg = `Dimensi embedding metadata ${emp.nama} (NIK: ${emp.nik}) tidak valid (${meta.embeddingDimension} != ${EMBEDDING_DIMENSION}).`;
    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: hasLegacyString,
      exclusionReason: 'INVALID_EMBEDDING_DIMENSION',
      auditEvent: buildAuditEvent(emp, 'INVALID_EMBEDDING_DIMENSION', msg),
    };
  }

  // 6. Deserialize & validate actual 128-d L2 vectors (reject corrupt/empty vectors)
  const vectors: Float32Array[] = [];
  let sawCorruptOrMismatchedVector = false;

  if (Array.isArray(emp.faceSamples)) {
    for (const s of emp.faceSamples) {
      if (s.modelVersion !== BIOMETRIC_MODEL_VERSION) {
        sawCorruptOrMismatchedVector = true;
        continue;
      }
      const vec = deserializeEmbedding(s.embedding, EMBEDDING_DIMENSION);
      if (vec) {
        vectors.push(vec);
      } else if (s.embedding && s.embedding.trim().length > 0) {
        sawCorruptOrMismatchedVector = true;
      }
    }
  }

  if (emp.faceEmbedding && emp.faceEmbedding.trim().length > 0) {
    const emb1 = deserializeEmbedding(emp.faceEmbedding, EMBEDDING_DIMENSION);
    if (emb1) vectors.push(emb1);
    else sawCorruptOrMismatchedVector = true;
  }

  if (emp.faceEmbedding2 && emp.faceEmbedding2.trim().length > 0) {
    const emb2 = deserializeEmbedding(emp.faceEmbedding2, EMBEDDING_DIMENSION);
    if (emb2) vectors.push(emb2);
    else sawCorruptOrMismatchedVector = true;
  }

  if (vectors.length === 0) {
    if (hasLegacyString) {
      const msg = `Template ${emp.nama} (NIK: ${emp.nik}) hanya berisi vektor versi lama.`;
      return {
        valid: false,
        vectors: [],
        centroid: null,
        hasLegacyOnly: true,
        exclusionReason: 'LEGACY_TEMPLATE_DETECTED',
        auditEvent: buildAuditEvent(emp, 'LEGACY_TEMPLATE_DETECTED', msg),
      };
    }

    const msg = sawCorruptOrMismatchedVector
      ? `Embedding wajah ${emp.nama} (NIK: ${emp.nik}) rusak, bernilai nol/NaN, atau dimensinya tidak valid.`
      : `Embedding wajah ${emp.nama} (NIK: ${emp.nik}) kosong meskipun metadata berstatus active.`;
    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: false,
      exclusionReason: 'CORRUPT_OR_EMPTY_EMBEDDING',
      auditEvent: buildAuditEvent(emp, 'CORRUPT_OR_EMPTY_EMBEDDING', msg),
    };
  }

  const centroid = computeNormalizedCentroid(vectors);
  if (!centroid) {
    const msg = `Centroid embedding ${emp.nama} (NIK: ${emp.nik}) gagal dihitung (vektor saling meniadakan / rusak).`;
    return {
      valid: false,
      vectors: [],
      centroid: null,
      hasLegacyOnly: false,
      exclusionReason: 'CORRUPT_OR_EMPTY_EMBEDDING',
      auditEvent: buildAuditEvent(emp, 'CORRUPT_OR_EMPTY_EMBEDDING', msg),
    };
  }

  return {
    valid: true,
    vectors,
    centroid,
    hasLegacyOnly: false,
  };
}

/**
 * Score a probe embedding against an employee's validated SFace templates.
 * Combines centroid score (stabilizes across lighting/angle) and best sample score conservatively.
 */
export function scoreProbeAgainstEmployee(
  probe: Float32Array,
  emp: Employee
): { similarity: number; source: 'centroid' | 'multi-sample' | 'none' } {
  const { valid, vectors, centroid } = getEmployeeSfaceTemplates(emp);
  if (!valid || vectors.length === 0 || !centroid) {
    return { similarity: -1, source: 'none' };
  }

  const centroidSim = cosineSimilarity(probe, centroid);
  let maxSampleSim = -1;
  for (const v of vectors) {
    const sim = cosineSimilarity(probe, v);
    if (sim > maxSampleSim) maxSampleSim = sim;
  }

  // Weighted fusion: 60% multi-sample centroid + 40% closest angle sample
  const combined =
    vectors.length > 1 ? 0.6 * centroidSim + 0.4 * maxSampleSim : centroidSim;

  return {
    similarity: Number(combined.toFixed(5)),
    source: vectors.length > 1 ? 'multi-sample' : 'centroid',
  };
}

/**
 * 1:1 Face Verification (when NIK or target employee is already chosen/authenticated).
 */
export function verifyFace1To1(
  probeEmbedding: Float32Array,
  targetEmployee: Employee,
  threshold: number = BIOMETRIC_THRESHOLDS.verify1To1
): VerificationResult1To1 {
  if (!probeEmbedding || probeEmbedding.length !== EMBEDDING_DIMENSION) {
    return {
      matched: false,
      reasonCode: 'INVALID_PROBE',
      similarity: 0,
      threshold,
      employee: null,
      message: 'Embedding wajah kamera tidak valid (dimensi atau kualitas rusak).',
      auditEvents: [],
    };
  }

  if (targetEmployee.statusKaryawan && targetEmployee.statusKaryawan !== 'Aktif') {
    return {
      matched: false,
      reasonCode: 'EMPLOYEE_INACTIVE',
      similarity: 0,
      threshold,
      employee: null,
      message: `Karyawan ${targetEmployee.nama} berstatus ${targetEmployee.statusKaryawan} dan tidak aktif.`,
      auditEvents: [],
    };
  }

  const tpl = getEmployeeSfaceTemplates(targetEmployee);
  const auditEvents = tpl.auditEvent ? [tpl.auditEvent] : [];

  if (!tpl.valid || tpl.vectors.length === 0) {
    const reasonMap: Record<TemplateExclusionReason, VerificationResult1To1['reasonCode']> = {
      NO_BIOMETRIC_DATA: 'NO_BIOMETRIC_TEMPLATE',
      LEGACY_TEMPLATE_DETECTED: 'LEGACY_TEMPLATE_REENROLL_REQUIRED',
      MISSING_BIOMETRIC_METADATA: 'MISSING_BIOMETRIC_METADATA',
      METADATA_IDENTITY_MISMATCH: 'METADATA_IDENTITY_MISMATCH',
      MODEL_VERSION_MISMATCH: 'MODEL_VERSION_MISMATCH',
      EMBEDDING_VERSION_MISMATCH: 'EMBEDDING_VERSION_MISMATCH',
      INVALID_EMBEDDING_DIMENSION: 'INVALID_EMBEDDING_DIMENSION',
      BIOMETRIC_STATUS_INACTIVE: 'BIOMETRIC_STATUS_INACTIVE',
      CORRUPT_OR_EMPTY_EMBEDDING: 'CORRUPT_OR_EMPTY_EMBEDDING',
    };

    const reasonCode = tpl.exclusionReason
      ? reasonMap[tpl.exclusionReason]
      : 'NO_BIOMETRIC_TEMPLATE';

    return {
      matched: false,
      reasonCode,
      similarity: 0,
      threshold,
      employee: null,
      message:
        tpl.auditEvent?.message ||
        `Karyawan ${targetEmployee.nama} belum memiliki template biometrik wajah aktif yang valid.`,
      auditEvents,
    };
  }

  const { similarity } = scoreProbeAgainstEmployee(probeEmbedding, targetEmployee);
  if (similarity >= threshold) {
    return {
      matched: true,
      reasonCode: 'MATCH_CONFIRMED',
      similarity,
      threshold,
      employee: targetEmployee,
      message: `Verifikasi 1:1 terkonfirmasi untuk ${targetEmployee.nama} (skor: ${similarity.toFixed(3)}).`,
      auditEvents,
    };
  }

  return {
    matched: false,
    reasonCode: 'BELOW_THRESHOLD',
    similarity,
    threshold,
    employee: null,
    message: `Wajah tidak cocok dengan ${targetEmployee.nama} (skor ${similarity.toFixed(3)} < ambang keamanan ${threshold}).`,
    auditEvents,
  };
}

/**
 * 1:N Face Identification across all active enrolled employees.
 * Strict fail-closed security:
 *  - Excludes templates failing strict metadata binding (id, nik, modelVersion, embeddingVersion, dim=128, status='active')
 *  - Logs every excluded anomaly in auditEvents
 *  - Rejects if Top-1 < threshold
 *  - Rejects if (Top-1 - Top-2) < minMargin (prevents employee A from confusing with B!)
 *  - Rejects legacy/incompatible templates rather than forcing a match
 */
export function identifyFace1ToN(
  probeEmbedding: Float32Array,
  employees: Employee[],
  options?: {
    threshold?: number;
    minMargin?: number;
  }
): IdentificationResult1ToN {
  const threshold = options?.threshold ?? BIOMETRIC_THRESHOLDS.identify1ToN;
  const requiredMargin = options?.minMargin ?? BIOMETRIC_THRESHOLDS.minTop1Top2Margin;

  if (!probeEmbedding || probeEmbedding.length !== EMBEDDING_DIMENSION) {
    return {
      matched: false,
      reasonCode: 'INVALID_PROBE',
      employee: null,
      top1Similarity: 0,
      top2Similarity: 0,
      margin: 0,
      threshold,
      requiredMargin,
      candidatesEvaluated: 0,
      legacyEmployeesCount: 0,
      excludedTemplatesCount: 0,
      topCandidates: [],
      message: 'Embedding kamera tidak valid. Silakan pindai ulang.',
      auditEvents: [],
    };
  }

  let legacyEmployeesCount = 0;
  let excludedTemplatesCount = 0;
  const auditEvents: BiometricTemplateAuditEvent[] = [];
  const scored: Array<{ employee: Employee; similarity: number }> = [];

  for (const emp of employees) {
    if (emp.statusKaryawan && emp.statusKaryawan !== 'Aktif') continue;

    const tpl = getEmployeeSfaceTemplates(emp);
    if (!tpl.valid || tpl.vectors.length === 0) {
      if (tpl.hasLegacyOnly) {
        legacyEmployeesCount++;
      }
      if (tpl.auditEvent) {
        excludedTemplatesCount++;
        auditEvents.push(tpl.auditEvent);
      }
      continue;
    }

    const { similarity } = scoreProbeAgainstEmployee(probeEmbedding, emp);
    if (similarity > -1) {
      scored.push({ employee: emp, similarity });
    }
  }

  if (scored.length === 0) {
    return {
      matched: false,
      reasonCode: legacyEmployeesCount > 0 ? 'LEGACY_ONLY_DATABASE' : 'NO_ENROLLED_EMPLOYEES',
      employee: null,
      top1Similarity: 0,
      top2Similarity: 0,
      margin: 0,
      threshold,
      requiredMargin,
      candidatesEvaluated: 0,
      legacyEmployeesCount,
      excludedTemplatesCount,
      topCandidates: [],
      message:
        legacyEmployeesCount > 0
          ? `Terdapat ${legacyEmployeesCount} karyawan dengan template wajah versi lama. Silakan registrasi ulang wajah di Data Karyawan.`
          : excludedTemplatesCount > 0
          ? `Seluruh ${excludedTemplatesCount} kandidat biometrik dikeluarkan karena gagal validasi integritas metadata.`
          : 'Belum ada karyawan yang memiliki template biometrik wajah aktif.',
      auditEvents,
    };
  }

  scored.sort((a, b) => b.similarity - a.similarity);

  const top1 = scored[0];
  const top2 = scored.length > 1 ? scored[1] : null;
  const top2Similarity = top2 ? top2.similarity : -1;
  const margin = top2 ? Number((top1.similarity - top2Similarity).toFixed(5)) : 1.0;

  const topCandidates = scored.slice(0, 3).map((c) => ({
    nik: c.employee.nik,
    nama: c.employee.nama,
    similarity: c.similarity,
  }));

  if (top1.similarity < threshold) {
    return {
      matched: false,
      reasonCode: 'BELOW_THRESHOLD',
      employee: null,
      top1Similarity: top1.similarity,
      top2Similarity: Math.max(0, top2Similarity),
      margin,
      threshold,
      requiredMargin,
      candidatesEvaluated: scored.length,
      legacyEmployeesCount,
      excludedTemplatesCount,
      topCandidates,
      message: `Identitas tidak meyakinkan (skor tertinggi ${top1.similarity.toFixed(3)} < ambang ${threshold}). Pemindaian ditolak.`,
      auditEvents,
    };
  }

  if (top2 && margin < requiredMargin) {
    return {
      matched: false,
      reasonCode: 'AMBIGUOUS_CANDIDATE_MARGIN',
      employee: null,
      top1Similarity: top1.similarity,
      top2Similarity,
      margin,
      threshold,
      requiredMargin,
      candidatesEvaluated: scored.length,
      legacyEmployeesCount,
      excludedTemplatesCount,
      topCandidates,
      message: `Hasil identifikasi ambigu antara beberapa kandidat (selisih margin ${margin.toFixed(3)} < ${requiredMargin}). Gunakan mode verifikasi NIK 1:1 atau pindai ulang.`,
      auditEvents,
    };
  }

  return {
    matched: true,
    reasonCode: 'IDENTIFIED',
    employee: top1.employee,
    top1Similarity: top1.similarity,
    top2Similarity: Math.max(0, top2Similarity),
    margin,
    threshold,
    requiredMargin,
    candidatesEvaluated: scored.length,
    legacyEmployeesCount,
    excludedTemplatesCount,
    topCandidates,
    message: `Identitas ${top1.employee.nama} terverifikasi (skor ${top1.similarity.toFixed(3)}, margin ${margin.toFixed(3)}).`,
    auditEvents,
  };
}
