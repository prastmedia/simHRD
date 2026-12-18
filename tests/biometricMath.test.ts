import { describe, it, expect } from 'vitest';
import {
  l2Normalize,
  isValidEmbedding,
  cosineSimilarity,
  euclideanDistanceL2,
  computeNormalizedCentroid,
  serializeEmbedding,
  deserializeEmbedding,
  estimateSimilarityTransform2D,
  invertAffine2x3,
  warpAlignedFaceToSfaceTensor,
  evaluateThresholdCalibration,
  Point2D,
} from '../src/lib/biometric/faceMath';
import { SFACE_DST_LANDMARKS } from '../src/lib/biometric/constants';

describe('Biometric Math & Umeyama Alignment', () => {
  it('normalizes vectors to unit length and rejects invalid/zero vectors', () => {
    const raw = Array.from({ length: 128 }, (_, i) => i + 1);
    const norm = l2Normalize(raw);
    expect(norm).not.toBeNull();
    expect(norm!.length).toBe(128);

    const lenSq = Array.from(norm!).reduce((acc, v) => acc + v * v, 0);
    expect(lenSq).toBeCloseTo(1.0, 5);

    expect(l2Normalize([])).toBeNull();
    expect(l2Normalize(new Array(128).fill(0))).toBeNull();
    expect(l2Normalize([1, NaN, 3])).toBeNull();
  });

  it('validates 128-d embeddings strictly against wrong dimension, constant values, and NaN', () => {
    const valid = l2Normalize(Array.from({ length: 128 }, (_, i) => Math.sin(i + 1)))!;
    expect(isValidEmbedding(valid, 128)).toBe(true);

    expect(isValidEmbedding(new Array(1024).fill(0.5), 128)).toBe(false);
    expect(isValidEmbedding(new Array(128).fill(0.088), 128)).toBe(false); // constant vector
    expect(isValidEmbedding(new Array(128).fill(0), 128)).toBe(false);
    const broken = Float32Array.from(valid);
    broken[5] = Infinity;
    expect(isValidEmbedding(broken, 128)).toBe(false);
  });

  it('computes scale-invariant cosine similarity and L2 distance', () => {
    const a = Array.from({ length: 128 }, (_, i) => (i % 2 === 0 ? 2 : -1));
    const b = Array.from({ length: 128 }, (_, i) => (i % 2 === 0 ? 10 : -5)); // positive scalar multiple
    const ortho = Array.from({ length: 128 }, (_, i) => (i % 2 === 0 ? 1 : 2));

    expect(cosineSimilarity(a, b)).toBeCloseTo(1.0, 5);
    expect(cosineSimilarity(a, ortho)).toBeCloseTo(0.0, 5);
    expect(cosineSimilarity(a, [1, 2, 3])).toBe(-1); // dimension mismatch
    expect(euclideanDistanceL2(a, b)).toBeCloseTo(0.0, 5);
  });

  it('serializes and deserializes 128-d L2 templates without losing fidelity', () => {
    const vec = l2Normalize(Array.from({ length: 128 }, (_, i) => Math.cos(i * 0.37)))!;
    const serialized = serializeEmbedding(vec);
    const restored = deserializeEmbedding(serialized, 128);
    expect(restored).not.toBeNull();
    expect(cosineSimilarity(vec, restored!)).toBeGreaterThan(0.99999);
    expect(deserializeEmbedding('0.1,0.2,0.3', 128)).toBeNull();
  });

  it('computes normalized centroid across multi-angle embeddings', () => {
    const e1 = l2Normalize(Array.from({ length: 128 }, (_, i) => (i === 0 ? 1 : 0.02)))!;
    const e2 = l2Normalize(Array.from({ length: 128 }, (_, i) => (i === 0 ? 1 : -0.02)))!;
    const centroid = computeNormalizedCentroid([e1, e2]);
    expect(centroid).not.toBeNull();
    expect(cosineSimilarity(centroid!, e1)).toBeGreaterThan(0.95);
    expect(cosineSimilarity(centroid!, e2)).toBeGreaterThan(0.95);
  });

  it('recovers exact 2D similarity transform (rotation + scale + translation) and inverts cleanly', () => {
    const angle = (15 * Math.PI) / 180;
    const scale = 2.4;
    const tx = 140;
    const ty = 85;
    const cosA = Math.cos(angle) * scale;
    const sinA = Math.sin(angle) * scale;

    // Create source points by applying known forward mapping to canonical SFACE points
    const srcPts: Point2D[] = SFACE_DST_LANDMARKS.map(([x, y]) => ({
      x: cosA * x - sinA * y + tx,
      y: sinA * x + cosA * y + ty,
    }));

    const forward = estimateSimilarityTransform2D(srcPts, SFACE_DST_LANDMARKS);
    const inv = invertAffine2x3(forward);

    for (let i = 0; i < SFACE_DST_LANDMARKS.length; i++) {
      const [dx, dy] = SFACE_DST_LANDMARKS[i];
      const mappedX = forward[0] * srcPts[i].x + forward[1] * srcPts[i].y + forward[2];
      const mappedY = forward[3] * srcPts[i].x + forward[4] * srcPts[i].y + forward[5];
      expect(mappedX).toBeCloseTo(dx, 3);
      expect(mappedY).toBeCloseTo(dy, 3);

      const backX = inv[0] * mappedX + inv[1] * mappedY + inv[2];
      const backY = inv[3] * mappedX + inv[4] * mappedY + inv[5];
      expect(backX).toBeCloseTo(srcPts[i].x, 3);
      expect(backY).toBeCloseTo(srcPts[i].y, 3);
    }
  });

  it('warps an RGBA frame into an NCHW [1,3,112,112] tensor preserving landmarks', () => {
    const W = 240;
    const H = 240;
    const rgba = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;
        rgba[idx] = 180;
        rgba[idx + 1] = 120;
        rgba[idx + 2] = 90;
        rgba[idx + 3] = 255;
      }
    }
    const srcPts: Point2D[] = SFACE_DST_LANDMARKS.map(([x, y]) => ({
      x: x + 60,
      y: y + 60,
    }));
    const { tensorData, alignedRgba } = warpAlignedFaceToSfaceTensor(rgba, W, H, srcPts, 112);
    expect(tensorData.length).toBe(3 * 112 * 112);
    expect(alignedRgba.length).toBe(112 * 112 * 4);
    // Center pixel at (56, 56) should preserve exact RGB values [180, 120, 90]
    const centerOff = 56 * 112 + 56;
    expect(tensorData[centerOff]).toBeCloseTo(180, 1);
    expect(tensorData[112 * 112 + centerOff]).toBeCloseTo(120, 1);
    expect(tensorData[2 * 112 * 112 + centerOff]).toBeCloseTo(90, 1);
  });

  it('computes FAR, FRR, FMR, FNMR and EER across threshold calibration sweep', () => {
    const samples = [
      { label: 1 as const, similarity: 0.72 },
      { label: 1 as const, similarity: 0.64 },
      { label: 1 as const, similarity: 0.55 },
      { label: 1 as const, similarity: 0.51 },
      { label: 0 as const, similarity: 0.12 },
      { label: 0 as const, similarity: 0.21 },
      { label: 0 as const, similarity: 0.31 },
      { label: 0 as const, similarity: 0.38 },
    ];
    const report = evaluateThresholdCalibration(samples, 0.2, 0.7, 0.05);
    expect(report.eer).toBeLessThanOrEqual(0.05);
    expect(report.recommendedThreshold).toBeGreaterThanOrEqual(0.4);
    expect(report.recommendedThreshold).toBeLessThanOrEqual(0.55);
    expect(report.sweep.length).toBeGreaterThan(5);
  });
});
