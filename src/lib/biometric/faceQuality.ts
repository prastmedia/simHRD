import { QUALITY_THRESHOLDS } from './constants';
import { HeadPoseAngles, Point2D } from './faceMath';

export interface FaceBoundingBoxPx {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type QualityIssueCode =
  | 'NO_FACE'
  | 'MULTIPLE_FACES'
  | 'TOO_DARK'
  | 'TOO_BRIGHT'
  | 'LOW_CONTRAST'
  | 'BLURRY'
  | 'TOO_FAR'
  | 'TOO_CLOSE'
  | 'OFF_CENTER'
  | 'BAD_POSE'
  | 'OCCLUDED_OR_EDGE';

export interface FaceQualityReport {
  passed: boolean;
  score: number; // 0..100
  issues: QualityIssueCode[];
  guidanceMessage: string;
  metrics: {
    faceCount: number;
    meanLuma: number;
    contrastStd: number;
    overexposedRatio: number;
    underexposedRatio: number;
    laplacianVariance: number;
    interOcularPx: number;
    faceBoxRatio: number;
    headPose: HeadPoseAngles;
  };
}

/**
 * Compute image sharpness (Laplacian variance) and exposure metrics over the face ROI
 * directly on raw RGBA pixel buffer. Runs fast in pure TypeScript (no external deps).
 */
export function analyzeFaceRegionImageQuality(
  rgba: Uint8ClampedArray,
  frameW: number,
  frameH: number,
  box: FaceBoundingBoxPx
): {
  meanLuma: number;
  contrastStd: number;
  overexposedRatio: number;
  underexposedRatio: number;
  laplacianVariance: number;
} {
  const x0 = Math.max(0, Math.floor(box.x));
  const y0 = Math.max(0, Math.floor(box.y));
  const x1 = Math.min(frameW - 1, Math.floor(box.x + box.width));
  const y1 = Math.min(frameH - 1, Math.floor(box.y + box.height));

  const roiW = x1 - x0 + 1;
  const roiH = y1 - y0 + 1;
  if (roiW < 12 || roiH < 12) {
    return {
      meanLuma: 0,
      contrastStd: 0,
      overexposedRatio: 0,
      underexposedRatio: 1,
      laplacianVariance: 0,
    };
  }

  // Downsample stride to keep per-frame evaluation under ~1ms even on 1080p mobile webcams
  const step = Math.max(1, Math.floor(Math.min(roiW, roiH) / 64));
  const gridW = Math.floor(roiW / step);
  const gridH = Math.floor(roiH / step);
  const lumaGrid = new Float32Array(gridW * gridH);

  let sum = 0;
  let sumSq = 0;
  let overexposed = 0;
  let underexposed = 0;
  let count = 0;

  for (let gy = 0; gy < gridH; gy++) {
    const py = y0 + gy * step;
    for (let gx = 0; gx < gridW; gx++) {
      const px = x0 + gx * step;
      const idx = (py * frameW + px) * 4;
      const yVal = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      lumaGrid[gy * gridW + gx] = yVal;
      sum += yVal;
      sumSq += yVal * yVal;
      if (yVal >= 246) overexposed++;
      if (yVal <= 28) underexposed++;
      count++;
    }
  }

  if (count === 0) {
    return {
      meanLuma: 0,
      contrastStd: 0,
      overexposedRatio: 0,
      underexposedRatio: 1,
      laplacianVariance: 0,
    };
  }

  const meanLuma = sum / count;
  const variance = Math.max(0, sumSq / count - meanLuma * meanLuma);
  const contrastStd = Math.sqrt(variance);

  // 4-neighbor Laplacian variance for focus/blur detection
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;

  for (let gy = 1; gy < gridH - 1; gy++) {
    for (let gx = 1; gx < gridW - 1; gx++) {
      const center = lumaGrid[gy * gridW + gx];
      const lap =
        lumaGrid[(gy - 1) * gridW + gx] +
        lumaGrid[(gy + 1) * gridW + gx] +
        lumaGrid[gy * gridW + (gx - 1)] +
        lumaGrid[gy * gridW + (gx + 1)] -
        4 * center;
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount++;
    }
  }

  const lapMean = lapCount > 0 ? lapSum / lapCount : 0;
  const laplacianVariance =
    lapCount > 0 ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean) : 0;

  return {
    meanLuma: Number(meanLuma.toFixed(1)),
    contrastStd: Number(contrastStd.toFixed(1)),
    overexposedRatio: Number((overexposed / count).toFixed(3)),
    underexposedRatio: Number((underexposed / count).toFixed(3)),
    laplacianVariance: Number(laplacianVariance.toFixed(1)),
  };
}

/**
 * Evaluate full geometric, exposure, blur, single-face, and pose quality gates.
 */
export function evaluateFaceQuality(params: {
  faceCount: number;
  rgba?: Uint8ClampedArray;
  frameWidth: number;
  frameHeight: number;
  box?: FaceBoundingBoxPx;
  fivePoints?: ReadonlyArray<Point2D>;
  headPose?: HeadPoseAngles;
  mode: 'enroll' | 'verify';
}): FaceQualityReport {
  const {
    faceCount,
    rgba,
    frameWidth,
    frameHeight,
    box,
    fivePoints,
    headPose = { yaw: 0, pitch: 0, roll: 0 },
    mode,
  } = params;

  const emptyMetrics = {
    faceCount,
    meanLuma: 0,
    contrastStd: 0,
    overexposedRatio: 0,
    underexposedRatio: 0,
    laplacianVariance: 0,
    interOcularPx: 0,
    faceBoxRatio: 0,
    headPose,
  };

  if (faceCount > 1) {
    return {
      passed: false,
      score: 0,
      issues: ['MULTIPLE_FACES'],
      guidanceMessage: `Terdeteksi ${faceCount} wajah — hanya boleh 1 orang di depan kamera`,
      metrics: emptyMetrics,
    };
  }

  if (faceCount <= 0 || !box || !fivePoints || fivePoints.length < 5) {
    return {
      passed: false,
      score: 0,
      issues: ['NO_FACE'],
      guidanceMessage: 'Wajah tidak terdeteksi — posisikan wajah di dalam frame',
      metrics: emptyMetrics,
    };
  }

  const issues: QualityIssueCode[] = [];
  const interOcularPx = Math.hypot(
    fivePoints[1].x - fivePoints[0].x,
    fivePoints[1].y - fivePoints[0].y
  );
  const frameArea = Math.max(1, frameWidth * frameHeight);
  const faceBoxRatio = (box.width * box.height) / frameArea;

  const centerX = (box.x + box.width * 0.5) / Math.max(1, frameWidth);
  const centerY = (box.y + box.height * 0.5) / Math.max(1, frameHeight);

  // Check bounding edges clipped
  const edgeMargin = 4;
  const nearEdge =
    box.x < edgeMargin ||
    box.y < edgeMargin ||
    box.x + box.width > frameWidth - edgeMargin ||
    box.y + box.height > frameHeight - edgeMargin;

  if (nearEdge) {
    issues.push('OCCLUDED_OR_EDGE');
  }

  if (faceBoxRatio < QUALITY_THRESHOLDS.minFaceBoxRatio || interOcularPx < QUALITY_THRESHOLDS.minInterOcularPixels) {
    issues.push('TOO_FAR');
  } else if (faceBoxRatio > QUALITY_THRESHOLDS.maxFaceBoxRatio) {
    issues.push('TOO_CLOSE');
  }

  if (centerX < 0.22 || centerX > 0.78 || centerY < 0.2 || centerY > 0.82) {
    issues.push('OFF_CENTER');
  }

  const maxYaw = mode === 'enroll' ? QUALITY_THRESHOLDS.maxEnrollYawDeg : QUALITY_THRESHOLDS.maxVerifyYawDeg;
  const maxPitch = mode === 'enroll' ? QUALITY_THRESHOLDS.maxEnrollPitchDeg : QUALITY_THRESHOLDS.maxVerifyPitchDeg;
  const maxRoll = mode === 'enroll' ? QUALITY_THRESHOLDS.maxEnrollRollDeg : QUALITY_THRESHOLDS.maxVerifyRollDeg;

  if (
    Math.abs(headPose.yaw) > maxYaw ||
    Math.abs(headPose.pitch) > maxPitch ||
    Math.abs(headPose.roll) > maxRoll
  ) {
    issues.push('BAD_POSE');
  }

  let imgMetrics = {
    meanLuma: 128,
    contrastStd: 48,
    overexposedRatio: 0,
    underexposedRatio: 0,
    laplacianVariance: 90,
  };

  if (rgba && rgba.length >= frameWidth * frameHeight * 4) {
    imgMetrics = analyzeFaceRegionImageQuality(rgba, frameWidth, frameHeight, box);
    if (
      imgMetrics.meanLuma < QUALITY_THRESHOLDS.minMeanLuma ||
      imgMetrics.underexposedRatio > QUALITY_THRESHOLDS.maxUnderexposedRatio
    ) {
      issues.push('TOO_DARK');
    } else if (
      imgMetrics.meanLuma > QUALITY_THRESHOLDS.maxMeanLuma ||
      imgMetrics.overexposedRatio > QUALITY_THRESHOLDS.maxOverexposedRatio
    ) {
      issues.push('TOO_BRIGHT');
    }

    if (imgMetrics.contrastStd < QUALITY_THRESHOLDS.minContrastStd) {
      issues.push('LOW_CONTRAST');
    }
    if (imgMetrics.laplacianVariance < QUALITY_THRESHOLDS.minLaplacianVariance) {
      issues.push('BLURRY');
    }
  }

  // Score composition (0..100)
  let score = 100;
  if (issues.includes('TOO_DARK') || issues.includes('TOO_BRIGHT')) score -= 28;
  if (issues.includes('BLURRY')) score -= 25;
  if (issues.includes('LOW_CONTRAST')) score -= 18;
  if (issues.includes('TOO_FAR') || issues.includes('TOO_CLOSE')) score -= 22;
  if (issues.includes('BAD_POSE')) score -= 22;
  if (issues.includes('OFF_CENTER')) score -= 15;
  if (issues.includes('OCCLUDED_OR_EDGE')) score -= 18;
  score = Math.max(0, Math.min(100, Math.round(score)));

  let guidanceMessage = 'Wajah siap diverifikasi';
  if (issues.includes('TOO_DARK')) {
    guidanceMessage = 'Wajah terlalu gelap — tambah pencahayaan';
  } else if (issues.includes('TOO_BRIGHT')) {
    guidanceMessage = 'Cahaya terlalu terang / silau — hindari backlight';
  } else if (issues.includes('TOO_FAR')) {
    guidanceMessage = 'Mendekat sedikit ke kamera';
  } else if (issues.includes('TOO_CLOSE')) {
    guidanceMessage = 'Menjauh sedikit dari kamera';
  } else if (issues.includes('OCCLUDED_OR_EDGE') || issues.includes('OFF_CENTER')) {
    guidanceMessage = 'Posisikan wajah tepat di tengah frame';
  } else if (issues.includes('BAD_POSE')) {
    guidanceMessage = 'Hadapkan wajah lurus ke kamera (jangan menoleh berlebihan)';
  } else if (issues.includes('BLURRY')) {
    guidanceMessage = 'Gambar kurang fokus / blur — tahan posisi sejenak';
  } else if (issues.includes('LOW_CONTRAST')) {
    guidanceMessage = 'Kontras wajah terlalu rendah — pastikan pencahayaan merata';
  }

  return {
    passed: issues.length === 0,
    score,
    issues,
    guidanceMessage,
    metrics: {
      faceCount,
      ...imgMetrics,
      interOcularPx: Number(interOcularPx.toFixed(1)),
      faceBoxRatio: Number(faceBoxRatio.toFixed(3)),
      headPose,
    },
  };
}
