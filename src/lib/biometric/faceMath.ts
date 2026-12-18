import {
  ALIGNMENT_INPUT_SIZE,
  BIOMETRIC_MODEL_VERSION,
  EMBEDDING_DIMENSION,
  SFACE_DST_LANDMARKS,
} from './constants';

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D extends Point2D {
  z?: number;
}

export interface HeadPoseAngles {
  yaw: number;   // degrees (-left, +right)
  pitch: number; // degrees (-up, +down)
  roll: number;  // degrees (head tilt)
}

export interface CalibrationSample {
  label: 0 | 1; // 1 = genuine same identity, 0 = impostor different identity
  similarity: number;
}

export interface ThresholdEvaluation {
  threshold: number;
  far: number;  // False Acceptance Rate (impostors accepted / total impostors)
  frr: number;  // False Rejection Rate (genuine rejected / total genuine)
  fmr: number;  // Alias of FAR
  fnmr: number; // Alias of FRR
  accuracy: number;
}

export interface CalibrationReport {
  recommendedThreshold: number;
  eer: number;
  eerThreshold: number;
  sweep: ThresholdEvaluation[];
}

/**
 * L2-normalize a vector into unit length Float32Array.
 * Returns null if input is empty, contains non-finite numbers, or has near-zero norm.
 */
export function l2Normalize(vec: ArrayLike<number>): Float32Array | null {
  if (!vec || vec.length === 0) return null;
  let normSq = 0;
  for (let i = 0; i < vec.length; i++) {
    const v = Number(vec[i]);
    if (!Number.isFinite(v)) return null;
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq);
  if (norm < 1e-6 || !Number.isFinite(norm)) return null;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = Number(vec[i]) / norm;
  }
  return out;
}

/**
 * Compute mean centroid of multiple valid embeddings and L2-normalize the result.
 */
export function computeNormalizedCentroid(embeddings: ArrayLike<number>[]): Float32Array | null {
  if (!embeddings || embeddings.length === 0) return null;
  const dim = embeddings[0].length;
  if (dim === 0) return null;
  const sum = new Float64Array(dim);
  let validCount = 0;

  for (const emb of embeddings) {
    const norm = l2Normalize(emb);
    if (!norm || norm.length !== dim) continue;
    for (let i = 0; i < dim; i++) {
      sum[i] += norm[i];
    }
    validCount++;
  }
  if (validCount === 0) return null;
  return l2Normalize(sum);
}

/**
 * Strict validation against empty, corrupted, wrong-dimension, zero-norm, or constant embeddings.
 */
export function isValidEmbedding(
  vec: ArrayLike<number> | null | undefined,
  expectedDim: number = EMBEDDING_DIMENSION
): boolean {
  if (!vec || vec.length !== expectedDim) return false;
  let normSq = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let i = 0; i < vec.length; i++) {
    const v = Number(vec[i]);
    if (!Number.isFinite(v)) return false;
    normSq += v * v;
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
  }

  const norm = Math.sqrt(normSq);
  if (norm < 0.01 || !Number.isFinite(norm)) return false;
  if (maxVal - minVal < 1e-4) return false; // constant vector is invalid
  return true;
}

export function serializeEmbedding(vec: ArrayLike<number>): string {
  const normalized = l2Normalize(vec);
  if (!normalized) {
    throw new Error('Cannot serialize invalid or zero-norm embedding');
  }
  return Array.from(normalized, (v) => v.toFixed(6)).join(',');
}

export function deserializeEmbedding(
  serialized: string | number[] | Float32Array | null | undefined,
  expectedDim?: number
): Float32Array | null {
  if (!serialized) return null;
  let raw: number[];
  if (typeof serialized === 'string') {
    const trimmed = serialized.trim();
    if (!trimmed) return null;
    raw = trimmed.split(',').map((s) => Number(s.trim()));
  } else {
    raw = Array.from(serialized, Number);
  }

  if (expectedDim !== undefined && raw.length !== expectedDim) {
    return null;
  }
  if (!isValidEmbedding(raw, expectedDim ?? raw.length)) {
    return null;
  }
  return l2Normalize(raw);
}

export function isLegacyTemplateString(serialized?: string | null): boolean {
  if (!serialized) return false;
  const len = serialized.split(',').length;
  return len !== EMBEDDING_DIMENSION;
}

/**
 * Cosine similarity between two vectors (clamped to [-1, 1]).
 * Rejects mismatched dimensions by returning -1.
 */
export function cosineSimilarity(
  a: ArrayLike<number>,
  b: ArrayLike<number>
): number {
  if (!a || !b || a.length === 0 || a.length !== b.length) return -1;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = Number(a[i]);
    const vb = Number(b[i]);
    if (!Number.isFinite(va) || !Number.isFinite(vb)) return -1;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom < 1e-8) return -1;
  return Math.max(-1, Math.min(1, dot / denom));
}

export function euclideanDistanceL2(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const na = l2Normalize(a);
  const nb = l2Normalize(b);
  if (!na || !nb || na.length !== nb.length) return Infinity;
  let sumSq = 0;
  for (let i = 0; i < na.length; i++) {
    const d = na[i] - nb[i];
    sumSq += d * d;
  }
  return Math.sqrt(sumSq);
}

/**
 * Extract the 5 canonical landmarks in pixel coordinates from MediaPipe's 478-point mesh.
 * Handles anatomical vs viewer coordinate mapping on unmirrored frame:
 *  - [0] Viewer-left eye = midpoint of subject's right eye corners (33, 133)
 *  - [1] Viewer-right eye = midpoint of subject's left eye corners (362, 263)
 *  - [2] Nose tip = landmark 4 (fallback 1)
 *  - [3] Viewer-left mouth corner = landmark 61
 *  - [4] Viewer-right mouth corner = landmark 291
 */
export function extractFivePointsFrom478(
  landmarks: ReadonlyArray<Point3D>,
  imageWidth: number,
  imageHeight: number
): Point2D[] | null {
  if (!landmarks || landmarks.length < 468) return null;

  const p33 = landmarks[33];
  const p133 = landmarks[133];
  const p362 = landmarks[362];
  const p263 = landmarks[263];
  const pNose = landmarks[4] || landmarks[1];
  const pMouthL = landmarks[61];
  const pMouthR = landmarks[291];

  if (!p33 || !p133 || !p362 || !p263 || !pNose || !pMouthL || !pMouthR) {
    return null;
  }

  const eyeLeft: Point2D = {
    x: ((p33.x + p133.x) * 0.5) * imageWidth,
    y: ((p33.y + p133.y) * 0.5) * imageHeight,
  };
  const eyeRight: Point2D = {
    x: ((p362.x + p263.x) * 0.5) * imageWidth,
    y: ((p362.y + p263.y) * 0.5) * imageHeight,
  };
  const nose: Point2D = { x: pNose.x * imageWidth, y: pNose.y * imageHeight };
  const mouthLeft: Point2D = { x: pMouthL.x * imageWidth, y: pMouthL.y * imageHeight };
  const mouthRight: Point2D = { x: pMouthR.x * imageWidth, y: pMouthR.y * imageHeight };

  // Sanity guard: ensure eyes are ordered left-to-right; if image was mirrored externally, preserve physical anatomy correspondence
  if (eyeLeft.x > eyeRight.x) {
    return [eyeRight, eyeLeft, nose, mouthRight, mouthLeft];
  }
  return [eyeLeft, eyeRight, nose, mouthLeft, mouthRight];
}

/**
 * Similarity transform estimation (2D rotation, uniform scale, translation — 4 DOF)
 * Least-squares Umeyama closed-form solver mapping `src` -> `dst` (e.g., SFACE_DST_LANDMARKS).
 * Returns 2x3 row-major matrix [a, -b, tx, b, a, ty].
 */
export function estimateSimilarityTransform2D(
  src: ReadonlyArray<Point2D>,
  dst: ReadonlyArray<readonly [number, number]> = SFACE_DST_LANDMARKS
): [number, number, number, number, number, number] {
  if (src.length !== dst.length || src.length < 2) {
    throw new Error('At least 2 matching point pairs required for similarity transform');
  }

  const n = src.length;
  let srcMeanX = 0;
  let srcMeanY = 0;
  let dstMeanX = 0;
  let dstMeanY = 0;

  for (let i = 0; i < n; i++) {
    srcMeanX += src[i].x;
    srcMeanY += src[i].y;
    dstMeanX += dst[i][0];
    dstMeanY += dst[i][1];
  }
  srcMeanX /= n;
  srcMeanY /= n;
  dstMeanX /= n;
  dstMeanY /= n;

  // Solve min || s*R*src' - dst' ||^2 directly for 2D similarity (a = s*cosθ, b = s*sinθ):
  // dst_x' = a*src_x' - b*src_y'
  // dst_y' = b*src_x' + a*src_y'
  let numA = 0;
  let numB = 0;
  let den = 0;

  for (let i = 0; i < n; i++) {
    const sx = src[i].x - srcMeanX;
    const sy = src[i].y - srcMeanY;
    const dx = dst[i][0] - dstMeanX;
    const dy = dst[i][1] - dstMeanY;

    den += sx * sx + sy * sy;
    numA += sx * dx + sy * dy;
    numB += sx * dy - sy * dx;
  }

  if (den < 1e-8) {
    throw new Error('Degenerate source landmarks with zero variance');
  }

  const a = numA / den;
  const b = numB / den;

  // [dstMeanX] = [a  -b] [srcMeanX] + [tx]
  // [dstMeanY]   [b   a] [srcMeanY]   [ty]
  const tx = dstMeanX - (a * srcMeanX - b * srcMeanY);
  const ty = dstMeanY - (b * srcMeanX + a * srcMeanY);

  return [a, -b, tx, b, a, ty];
}

/**
 * Invert 2x3 affine matrix M (forward src -> dst) to compute inverse mapping (dst -> src)
 * for artifact-free bilinear inverse warping.
 */
export function invertAffine2x3(
  m: readonly [number, number, number, number, number, number]
): [number, number, number, number, number, number] {
  const [m00, m01, m02, m10, m11, m12] = m;
  const det = m00 * m11 - m01 * m10;
  if (Math.abs(det) < 1e-10) {
    throw new Error('Singular affine matrix cannot be inverted');
  }
  const invDet = 1 / det;
  const i00 = m11 * invDet;
  const i01 = -m01 * invDet;
  const i10 = -m10 * invDet;
  const i11 = m00 * invDet;
  const i02 = -(i00 * m02 + i01 * m12);
  const i12 = -(i10 * m02 + i11 * m12);
  return [i00, i01, i02, i10, i11, i12];
}

/**
 * Bilinear warp from RGBA ImageData into canonical 112x112 RGB NCHW Float32Array [1, 3, 112, 112]
 * Pixel values remain in [0..255] RGB because SFace ONNX embeds `_minusscalar0` (-127.5) and `_mulscalar0` (/128).
 */
export function warpAlignedFaceToSfaceTensor(
  rgbaPixels: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  fivePoints: ReadonlyArray<Point2D>,
  dstSize: number = ALIGNMENT_INPUT_SIZE
): { tensorData: Float32Array; alignedRgba: Uint8ClampedArray; forwardMatrix: number[] } {
  const forward = estimateSimilarityTransform2D(fivePoints, SFACE_DST_LANDMARKS);
  const inv = invertAffine2x3(forward);
  const [i00, i01, i02, i10, i11, i12] = inv;

  const planeSize = dstSize * dstSize;
  const tensorData = new Float32Array(3 * planeSize);
  const alignedRgba = new Uint8ClampedArray(planeSize * 4);

  for (let dy = 0; dy < dstSize; dy++) {
    for (let dx = 0; dx < dstSize; dx++) {
      const sx = i00 * dx + i01 * dy + i02;
      const sy = i10 * dx + i11 * dy + i12;

      let r = 0;
      let g = 0;
      let b = 0;

      if (sx >= 0 && sx <= srcWidth - 1 && sy >= 0 && sy <= srcHeight - 1) {
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const x1 = Math.min(x0 + 1, srcWidth - 1);
        const y1 = Math.min(y0 + 1, srcHeight - 1);
        const fx = sx - x0;
        const fy = sy - y0;

        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const idx00 = (y0 * srcWidth + x0) * 4;
        const idx10 = (y0 * srcWidth + x1) * 4;
        const idx01 = (y1 * srcWidth + x0) * 4;
        const idx11 = (y1 * srcWidth + x1) * 4;

        r =
          rgbaPixels[idx00] * w00 +
          rgbaPixels[idx10] * w10 +
          rgbaPixels[idx01] * w01 +
          rgbaPixels[idx11] * w11;
        g =
          rgbaPixels[idx00 + 1] * w00 +
          rgbaPixels[idx10 + 1] * w10 +
          rgbaPixels[idx01 + 1] * w01 +
          rgbaPixels[idx11 + 1] * w11;
        b =
          rgbaPixels[idx00 + 2] * w00 +
          rgbaPixels[idx10 + 2] * w10 +
          rgbaPixels[idx01 + 2] * w01 +
          rgbaPixels[idx11 + 2] * w11;
      }

      const pixelOffset = dy * dstSize + dx;
      // NCHW RGB [0..255]
      tensorData[pixelOffset] = r;
      tensorData[planeSize + pixelOffset] = g;
      tensorData[2 * planeSize + pixelOffset] = b;

      const rgbaOut = pixelOffset * 4;
      alignedRgba[rgbaOut] = Math.round(r);
      alignedRgba[rgbaOut + 1] = Math.round(g);
      alignedRgba[rgbaOut + 2] = Math.round(b);
      alignedRgba[rgbaOut + 3] = 255;
    }
  }

  return { tensorData, alignedRgba, forwardMatrix: [...forward] };
}

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Eye Aspect Ratio (EAR) for blink detection from 478 MediaPipe landmarks.
 * Right eye: [33, 160, 158, 133, 153, 144]
 * Left eye:  [362, 385, 387, 263, 373, 380]
 */
export function computeEyeAspectRatio(landmarks: ReadonlyArray<Point3D>): {
  leftEar: number;
  rightEar: number;
  meanEar: number;
} {
  if (!landmarks || landmarks.length < 400) {
    return { leftEar: 0, rightEar: 0, meanEar: 0 };
  }

  const earFor = (p1: number, p2: number, p3: number, p4: number, p5: number, p6: number) => {
    const v1 = dist2D(landmarks[p2], landmarks[p6]);
    const v2 = dist2D(landmarks[p3], landmarks[p5]);
    const h = dist2D(landmarks[p1], landmarks[p4]);
    return h > 1e-6 ? (v1 + v2) / (2.0 * h) : 0;
  };

  const rightEar = earFor(33, 160, 158, 133, 153, 144);
  const leftEar = earFor(362, 385, 387, 263, 373, 380);
  return {
    leftEar,
    rightEar,
    meanEar: (leftEar + rightEar) * 0.5,
  };
}

/**
 * Mouth Aspect Ratio (MAR) from MediaPipe inner lip landmarks (13, 14, 78, 308).
 */
export function computeMouthAspectRatio(landmarks: ReadonlyArray<Point3D>): number {
  if (!landmarks || landmarks.length < 320) return 0;
  const vertical = dist2D(landmarks[13], landmarks[14]);
  const horizontal = dist2D(landmarks[78], landmarks[308]);
  return horizontal > 1e-6 ? vertical / horizontal : 0;
}

/**
 * Estimate head pose (yaw, pitch, roll in degrees) from 4x4 MediaPipe facial transformation matrix
 * or fallback to 2D/3D landmark ratios when matrix is unavailable.
 */
export function estimateHeadPose(
  landmarks: ReadonlyArray<Point3D>,
  transformMatrixData?: ArrayLike<number> | null
): HeadPoseAngles {
  if (transformMatrixData && transformMatrixData.length >= 16) {
    // MediaPipe outputs column-major or row-major 4x4 rotation+translation matrix;
    // Upper-left 3x3 rotation block:
    const r00 = transformMatrixData[0];
    const r01 = transformMatrixData[1];
    const r02 = transformMatrixData[2];
    const r10 = transformMatrixData[4];
    const r11 = transformMatrixData[5];
    const r12 = transformMatrixData[6];
    const r20 = transformMatrixData[8];
    const r21 = transformMatrixData[9];
    const r22 = transformMatrixData[10];

    const sy = Math.sqrt(r00 * r00 + r10 * r10);
    const rad2deg = 180 / Math.PI;
    let pitch: number;
    let yaw: number;
    let roll: number;

    if (sy > 1e-6) {
      pitch = Math.atan2(r21, r22) * rad2deg;
      yaw = Math.atan2(-r20, sy) * rad2deg;
      roll = Math.atan2(r10, r00) * rad2deg;
    } else {
      pitch = Math.atan2(-r12, r11) * rad2deg;
      yaw = Math.atan2(-r20, sy) * rad2deg;
      roll = 0;
    }
    return {
      yaw: Number(yaw.toFixed(2)),
      pitch: Number(pitch.toFixed(2)),
      roll: Number(roll.toFixed(2)),
    };
  }

  // Geometric fallback from 478 landmarks
  const leftEye = { x: (landmarks[33].x + landmarks[133].x) * 0.5, y: (landmarks[33].y + landmarks[133].y) * 0.5 };
  const rightEye = { x: (landmarks[362].x + landmarks[263].x) * 0.5, y: (landmarks[362].y + landmarks[263].y) * 0.5 };
  const nose = landmarks[4] || landmarks[1];
  const chin = landmarks[152];
  const forehead = landmarks[10];

  const eyeMidX = (leftEye.x + rightEye.x) * 0.5;
  const eyeMidY = (leftEye.y + rightEye.y) * 0.5;
  const interOcular = Math.max(1e-5, Math.hypot(rightEye.x - leftEye.x, rightEye.y - leftEye.y));

  // Roll from eye slope
  const roll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);
  // Approximate yaw from horizontal displacement of nose tip relative to inter-ocular midpoint
  const yaw = ((nose.x - eyeMidX) / interOcular) * 65;
  // Approximate pitch from vertical nose position between eye midpoint and chin
  const faceHeight = Math.max(1e-5, chin.y - forehead.y);
  const noseOffsetRatio = (nose.y - eyeMidY) / faceHeight - 0.22;
  const pitch = noseOffsetRatio * 80;

  return {
    yaw: Number(yaw.toFixed(2)),
    pitch: Number(pitch.toFixed(2)),
    roll: Number(roll.toFixed(2)),
  };
}

/**
 * Evaluate FAR, FRR, FMR, FNMR across thresholds on labeled genuine/impostor similarity scores.
 */
export function evaluateThresholdCalibration(
  samples: CalibrationSample[],
  minT = 0.25,
  maxT = 0.75,
  step = 0.01
): CalibrationReport {
  const genuine = samples.filter((s) => s.label === 1);
  const impostors = samples.filter((s) => s.label === 0);
  const sweep: ThresholdEvaluation[] = [];

  let bestEerDiff = Infinity;
  let eer = 1;
  let eerThreshold = 0.44;
  let recommendedThreshold = 0.44;
  let lowestFarWithAcceptableFrr = Infinity;

  for (let t = minT; t <= maxT + 1e-9; t += step) {
    const threshold = Number(t.toFixed(3));
    const falseAccepts = impostors.filter((s) => s.similarity >= threshold).length;
    const falseRejects = genuine.filter((s) => s.similarity < threshold).length;

    const far = impostors.length > 0 ? falseAccepts / impostors.length : 0;
    const frr = genuine.length > 0 ? falseRejects / genuine.length : 0;
    const total = samples.length || 1;
    const accuracy = (total - falseAccepts - falseRejects) / total;

    sweep.push({
      threshold,
      far,
      frr,
      fmr: far,
      fnmr: frr,
      accuracy,
    });

    const diff = Math.abs(far - frr);
    if (diff < bestEerDiff) {
      bestEerDiff = diff;
      eer = (far + frr) * 0.5;
      eerThreshold = threshold;
    }

    // Security-first recommendation: pick lowest FAR while keeping FRR <= 0.05 (if achievable)
    if (frr <= 0.05 && far < lowestFarWithAcceptableFrr) {
      lowestFarWithAcceptableFrr = far;
      recommendedThreshold = threshold;
    }
  }

  if (!Number.isFinite(lowestFarWithAcceptableFrr)) {
    recommendedThreshold = Math.max(0.44, eerThreshold);
  }

  return {
    recommendedThreshold,
    eer: Number(eer.toFixed(4)),
    eerThreshold,
    sweep,
  };
}

export function getBiometricEngineSignature(): string {
  return BIOMETRIC_MODEL_VERSION;
}
