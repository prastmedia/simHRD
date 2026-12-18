import {
  BIOMETRIC_MODEL_VERSION,
  BIOMETRIC_THRESHOLDS,
  EMBEDDING_DIMENSION,
  THRESHOLD_CALIBRATION_NOTICE,
} from './constants';
import { cosineSimilarity, deserializeEmbedding } from './faceMath';
import { getEmployeeSfaceTemplates } from './faceMatcher';
import { Employee } from '../../types';

export type CalibrationDeviceType =
  | 'Android'
  | 'iPhone'
  | 'Laptop'
  | 'Desktop'
  | 'Tablet';

export type CalibrationLightingCondition =
  | 'Terang Merata'
  | 'Redup / Indoor'
  | 'Backlight'
  | 'Outdoor';

export interface CalibrationSampleEntry {
  id: string;
  subjectNik: string;
  subjectName: string;
  deviceType: CalibrationDeviceType;
  lightingCondition: CalibrationLightingCondition;
  consentConfirmed: boolean;
  embedding: number[]; // 128-d L2-normalized
  qualityScore?: number;
  capturedAt?: string;
}

export interface GenuineImpostorPair {
  sampleAId: string;
  sampleBId: string;
  nikA: string;
  nikB: string;
  isGenuine: boolean;
  similarity: number;
  devicePair: string;
  lightingPair: string;
}

export interface RocOperatingPoint {
  threshold: number;
  far: number; // False Acceptance Rate (impostors >= threshold / total impostors)
  frr: number; // False Rejection Rate (genuine < threshold / total genuine)
  tar: number; // True Acceptance Rate (1 - frr)
  trr: number; // True Rejection Rate (1 - far)
  falseAccepts: number;
  falseRejects: number;
  trueAccepts: number;
  trueRejects: number;
}

export interface CalibrationReport {
  generatedAt: string;
  modelVersion: string;
  sampleCount: number;
  uniqueSubjects: number;
  genuinePairsCount: number;
  impostorPairsCount: number;
  devicesCovered: CalibrationDeviceType[];
  lightingCovered: CalibrationLightingCondition[];
  baselineVerify1To1Metrics: RocOperatingPoint;
  baselineIdentify1ToNMetrics: RocOperatingPoint;
  eer: number;
  eerThreshold: number;
  recommendedVerifyThreshold: number;
  recommendedIdentifyThreshold: number;
  aucApprox: number;
  rocCurve: RocOperatingPoint[];
  deviceBreakdown: Array<{
    deviceType: CalibrationDeviceType;
    sampleCount: number;
    genuinePairs: number;
    meanGenuineSim: number;
    baseline1To1Frr: number;
  }>;
  lightingBreakdown: Array<{
    lightingCondition: CalibrationLightingCondition;
    sampleCount: number;
    genuinePairs: number;
    meanGenuineSim: number;
    baseline1To1Frr: number;
  }>;
  adequacyWarnings: string[];
  calibrationDisclosure: string;
}

function toVec(arr: number[]): Float32Array | null {
  if (!Array.isArray(arr) || arr.length !== EMBEDDING_DIMENSION) return null;
  const vec = new Float32Array(arr);
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    if (!Number.isFinite(vec[i])) return null;
    normSq += vec[i] * vec[i];
  }
  return normSq > 0.01 ? vec : null;
}

export function generateGenuineImpostorPairs(
  entries: CalibrationSampleEntry[]
): GenuineImpostorPair[] {
  const validEntries = entries.filter(
    (e) => e.consentConfirmed && Boolean(toVec(e.embedding))
  );
  const pairs: GenuineImpostorPair[] = [];

  for (let i = 0; i < validEntries.length; i++) {
    const a = validEntries[i];
    const vecA = toVec(a.embedding);
    if (!vecA) continue;
    for (let j = i + 1; j < validEntries.length; j++) {
      const b = validEntries[j];
      const vecB = toVec(b.embedding);
      if (!vecB) continue;

      const sim = Number(cosineSimilarity(vecA, vecB).toFixed(5));
      pairs.push({
        sampleAId: a.id,
        sampleBId: b.id,
        nikA: a.subjectNik,
        nikB: b.subjectNik,
        isGenuine: a.subjectNik === b.subjectNik,
        similarity: sim,
        devicePair:
          a.deviceType === b.deviceType
            ? a.deviceType
            : `${a.deviceType} vs ${b.deviceType}`,
        lightingPair:
          a.lightingCondition === b.lightingCondition
            ? a.lightingCondition
            : `${a.lightingCondition} vs ${b.lightingCondition}`,
      });
    }
  }

  return pairs;
}

export function evaluateThresholdPoint(
  pairs: GenuineImpostorPair[],
  threshold: number
): RocOperatingPoint {
  let genuineTotal = 0;
  let impostorTotal = 0;
  let trueAccepts = 0;
  let falseRejects = 0;
  let falseAccepts = 0;
  let trueRejects = 0;

  for (const p of pairs) {
    if (p.isGenuine) {
      genuineTotal++;
      if (p.similarity >= threshold) trueAccepts++;
      else falseRejects++;
    } else {
      impostorTotal++;
      if (p.similarity >= threshold) falseAccepts++;
      else trueRejects++;
    }
  }

  const far = impostorTotal > 0 ? Number((falseAccepts / impostorTotal).toFixed(5)) : 0;
  const frr = genuineTotal > 0 ? Number((falseRejects / genuineTotal).toFixed(5)) : 0;

  return {
    threshold: Number(threshold.toFixed(2)),
    far,
    frr,
    tar: Number((1 - frr).toFixed(5)),
    trr: Number((1 - far).toFixed(5)),
    falseAccepts,
    falseRejects,
    trueAccepts,
    trueRejects,
  };
}

export function evaluateCalibrationDataset(
  entries: CalibrationSampleEntry[]
): CalibrationReport {
  const consented = entries.filter(
    (e) => e.consentConfirmed && Boolean(toVec(e.embedding))
  );
  const pairs = generateGenuineImpostorPairs(consented);
  const genuinePairs = pairs.filter((p) => p.isGenuine);
  const impostorPairs = pairs.filter((p) => !p.isGenuine);

  const uniqueSubjects = new Set(consented.map((e) => e.subjectNik)).size;
  const devicesCovered = Array.from(new Set(consented.map((e) => e.deviceType)));
  const lightingCovered = Array.from(
    new Set(consented.map((e) => e.lightingCondition))
  );

  // ROC sweep across cosine thresholds 0.10 .. 0.90 (step 0.02)
  const rocCurve: RocOperatingPoint[] = [];
  for (let t = 10; t <= 90; t += 2) {
    rocCurve.push(evaluateThresholdPoint(pairs, t / 100));
  }

  // Equal Error Rate (EER): point minimizing |FAR - FRR|
  let eerPoint = rocCurve[0] || evaluateThresholdPoint(pairs, BIOMETRIC_THRESHOLDS.verify1To1);
  let minDiff = Infinity;
  for (const pt of rocCurve) {
    const diff = Math.abs(pt.far - pt.frr);
    if (diff < minDiff) {
      minDiff = diff;
      eerPoint = pt;
    }
  }
  const eer = Number(((eerPoint.far + eerPoint.frr) / 2).toFixed(5));

  // Trapezoidal AUC over ROC (x = FAR ascending, y = TAR) with canonical (0,0) and (1,1) bounds
  const sortedForAuc = [
    { far: 0, tar: 0 },
    ...[...rocCurve]
      .sort((a, b) => (a.far !== b.far ? a.far - b.far : a.tar - b.tar))
      .map((p) => ({ far: p.far, tar: p.tar })),
    { far: 1, tar: 1 },
  ];
  let auc = 0;
  for (let i = 1; i < sortedForAuc.length; i++) {
    const dx = sortedForAuc[i].far - sortedForAuc[i - 1].far;
    const avgY = (sortedForAuc[i].tar + sortedForAuc[i - 1].tar) / 2;
    auc += dx * avgY;
  }

  // Operating point targeting low FAR (FAR <= 1% for 1:1, FAR <= 0.1% for 1:N) with minimum FRR
  const lowFar1To1 = rocCurve.find((p) => p.far <= 0.01 && p.threshold >= eerPoint.threshold);
  const lowFar1ToN = rocCurve.find((p) => p.far <= 0.001 && p.threshold >= eerPoint.threshold);

  const baselineVerify1To1Metrics = evaluateThresholdPoint(
    pairs,
    BIOMETRIC_THRESHOLDS.verify1To1
  );
  const baselineIdentify1ToNMetrics = evaluateThresholdPoint(
    pairs,
    BIOMETRIC_THRESHOLDS.identify1ToN
  );

  // Device breakdown (evaluates genuine intra-subject pairs involving that device)
  const deviceBreakdown = devicesCovered.map((dev) => {
    const devSamples = consented.filter((e) => e.deviceType === dev);
    const devSampleIds = new Set(devSamples.map((s) => s.id));
    const devGenuine = genuinePairs.filter(
      (p) => devSampleIds.has(p.sampleAId) || devSampleIds.has(p.sampleBId)
    );
    const meanSim =
      devGenuine.length > 0
        ? Number(
            (
              devGenuine.reduce((acc, p) => acc + p.similarity, 0) /
              devGenuine.length
            ).toFixed(4)
          )
        : 0;
    const frrCount = devGenuine.filter(
      (p) => p.similarity < BIOMETRIC_THRESHOLDS.verify1To1
    ).length;
    return {
      deviceType: dev,
      sampleCount: devSamples.length,
      genuinePairs: devGenuine.length,
      meanGenuineSim: meanSim,
      baseline1To1Frr:
        devGenuine.length > 0
          ? Number((frrCount / devGenuine.length).toFixed(4))
          : 0,
    };
  });

  // Lighting breakdown
  const lightingBreakdown = lightingCovered.map((light) => {
    const lSamples = consented.filter((e) => e.lightingCondition === light);
    const lSampleIds = new Set(lSamples.map((s) => s.id));
    const lGenuine = genuinePairs.filter(
      (p) => lSampleIds.has(p.sampleAId) || lSampleIds.has(p.sampleBId)
    );
    const meanSim =
      lGenuine.length > 0
        ? Number(
            (
              lGenuine.reduce((acc, p) => acc + p.similarity, 0) /
              lGenuine.length
            ).toFixed(4)
          )
        : 0;
    const frrCount = lGenuine.filter(
      (p) => p.similarity < BIOMETRIC_THRESHOLDS.verify1To1
    ).length;
    return {
      lightingCondition: light,
      sampleCount: lSamples.length,
      genuinePairs: lGenuine.length,
      meanGenuineSim: meanSim,
      baseline1To1Frr:
        lGenuine.length > 0
          ? Number((frrCount / lGenuine.length).toFixed(4))
          : 0,
    };
  });

  const adequacyWarnings: string[] = [];
  if (uniqueSubjects < 5) {
    adequacyWarnings.push(
      `Subjek unik baru ${uniqueSubjects} (disarankan minimal 5–20 karyawan berizin agar FAR impostor bermakna).`
    );
  }
  if (genuinePairs.length < 10) {
    adequacyWarnings.push(
      `Pasangan genuine baru ${genuinePairs.length} (disarankan >= 10 pasangan foto ulang lintas kondisi).`
    );
  }
  if (impostorPairs.length < 20) {
    adequacyWarnings.push(
      `Pasangan impostor baru ${impostorPairs.length} (untuk memvalidasi FAR <= 1%, disarankan >= 100 pasangan impostor).`
    );
  }
  if (devicesCovered.length < 2) {
    adequacyWarnings.push(
      'Dataset baru mencakup 1 jenis perangkat. Uji juga kamera Android, iPhone, dan Laptop.'
    );
  }
  if (lightingCovered.length < 2) {
    adequacyWarnings.push(
      'Dataset baru mencakup 1 kondisi pencahayaan. Tambahkan sampel Redup/Indoor, Backlight, dan Terang Merata.'
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    modelVersion: BIOMETRIC_MODEL_VERSION,
    sampleCount: consented.length,
    uniqueSubjects,
    genuinePairsCount: genuinePairs.length,
    impostorPairsCount: impostorPairs.length,
    devicesCovered,
    lightingCovered,
    baselineVerify1To1Metrics,
    baselineIdentify1ToNMetrics,
    eer,
    eerThreshold: eerPoint.threshold,
    recommendedVerifyThreshold:
      lowFar1To1?.threshold ?? Math.max(BIOMETRIC_THRESHOLDS.verify1To1, eerPoint.threshold),
    recommendedIdentifyThreshold:
      lowFar1ToN?.threshold ?? Math.max(BIOMETRIC_THRESHOLDS.identify1ToN, eerPoint.threshold + 0.04),
    aucApprox: Number(auc.toFixed(4)),
    rocCurve,
    deviceBreakdown,
    lightingBreakdown,
    adequacyWarnings,
    calibrationDisclosure: THRESHOLD_CALIBRATION_NOTICE,
  };
}

/**
 * Extract consented calibration entries from existing enrolled multi-sample employees
 * (requires explicit HR/Admin consent confirmation before inclusion).
 */
export function buildCalibrationEntriesFromEmployees(
  employees: Employee[],
  consentConfirmed: boolean,
  defaultDevice: CalibrationDeviceType = 'Laptop',
  defaultLighting: CalibrationLightingCondition = 'Terang Merata'
): CalibrationSampleEntry[] {
  const entries: CalibrationSampleEntry[] = [];
  for (const emp of employees) {
    const tpl = getEmployeeSfaceTemplates(emp);
    if (!tpl.valid) continue;
    if (Array.isArray(emp.faceSamples) && emp.faceSamples.length > 0) {
      emp.faceSamples.forEach((sample, idx) => {
        const vec = deserializeEmbedding(sample.embedding, EMBEDDING_DIMENSION);
        if (!vec) return;
        entries.push({
          id: `${emp.nik}-${sample.id || idx}`,
          subjectNik: emp.nik,
          subjectName: emp.nama,
          deviceType: defaultDevice,
          lightingCondition: defaultLighting,
          consentConfirmed,
          embedding: Array.from(vec),
          qualityScore: sample.qualityScore,
          capturedAt: sample.capturedAt,
        });
      });
    } else if (tpl.vectors.length > 0) {
      tpl.vectors.forEach((vec, idx) => {
        entries.push({
          id: `${emp.nik}-vec-${idx}`,
          subjectNik: emp.nik,
          subjectName: emp.nama,
          deviceType: defaultDevice,
          lightingCondition: defaultLighting,
          consentConfirmed,
          embedding: Array.from(vec),
        });
      });
    }
  }
  return entries;
}

export function formatCalibrationMarkdownReport(report: CalibrationReport): string {
  const lines = [
    `# Laporan Kalibrasi Threshold Biometrik SFace (${report.modelVersion})`,
    `- Waktu Evaluasi: ${report.generatedAt}`,
    `- Catatan Kepatuhan: ${report.calibrationDisclosure}`,
    `- Sampel Berizin: ${report.sampleCount} sampel | Subjek Unik: ${report.uniqueSubjects}`,
    `- Pasangan Genuine: ${report.genuinePairsCount} | Pasangan Impostor: ${report.impostorPairsCount}`,
    `- Perangkat Teruji: ${report.devicesCovered.join(', ') || '-'}`,
    `- Kondisi Pencahayaan Teruji: ${report.lightingCovered.join(', ') || '-'}`,
    ``,
    `## Ringkasan Metrik`,
    `- Equal Error Rate (EER): ${(report.eer * 100).toFixed(2)}% pada threshold ${report.eerThreshold.toFixed(2)}`,
    `- Estimasi ROC AUC: ${report.aucApprox.toFixed(4)}`,
    `- Baseline 1:1 (${BIOMETRIC_THRESHOLDS.verify1To1}): FAR=${(report.baselineVerify1To1Metrics.far * 100).toFixed(2)}% | FRR=${(report.baselineVerify1To1Metrics.frr * 100).toFixed(2)}%`,
    `- Baseline 1:N (${BIOMETRIC_THRESHOLDS.identify1ToN}): FAR=${(report.baselineIdentify1ToNMetrics.far * 100).toFixed(2)}% | FRR=${(report.baselineIdentify1ToNMetrics.frr * 100).toFixed(2)}%`,
    `- Rekomendasi Kalibrasi Lokal: 1:1=${report.recommendedVerifyThreshold.toFixed(2)} | 1:N=${report.recommendedIdentifyThreshold.toFixed(2)}`,
  ];

  if (report.adequacyWarnings.length > 0) {
    lines.push('', '## Peringatan Kecukupan Dataset');
    report.adequacyWarnings.forEach((w) => lines.push(`- ${w}`));
  }

  lines.push('', '## Rincian Perangkat');
  report.deviceBreakdown.forEach((d) =>
    lines.push(
      `- ${d.deviceType}: ${d.sampleCount} sampel, ${d.genuinePairs} pasangan genuine, rata-rata sim=${d.meanGenuineSim.toFixed(4)}, FRR@0.44=${(d.baseline1To1Frr * 100).toFixed(2)}%`
    )
  );

  lines.push('', '## Rincian Pencahayaan');
  report.lightingBreakdown.forEach((l) =>
    lines.push(
      `- ${l.lightingCondition}: ${l.sampleCount} sampel, ${l.genuinePairs} pasangan genuine, rata-rata sim=${l.meanGenuineSim.toFixed(4)}, FRR@0.44=${(l.baseline1To1Frr * 100).toFixed(2)}%`
    )
  );

  lines.push('', '## Tabel Kurva ROC (Threshold -> FAR / FRR / TAR)');
  report.rocCurve
    .filter((_, idx) => idx % 2 === 0 || report.rocCurve[idx].threshold === report.eerThreshold)
    .forEach((pt) =>
      lines.push(
        `- T=${pt.threshold.toFixed(2)} | FAR=${(pt.far * 100).toFixed(2)}% | FRR=${(pt.frr * 100).toFixed(2)}% | TAR=${(pt.tar * 100).toFixed(2)}%`
      )
    );

  return lines.join('\n');
}
