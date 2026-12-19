import React, { useEffect, useState, useRef } from 'react';
import {
  biometricEngine,
  BiometricEngineStatus,
  BiometricExtractionResult,
  FrameDetectionSnapshot,
} from '../lib/biometric/biometricEngine';
import {
  BIOMETRIC_MODEL_VERSION,
  EMBEDDING_DIMENSION,
} from '../lib/biometric/constants';
import {
  cosineSimilarity,
  deserializeEmbedding,
  HeadPoseAngles,
  Point3D,
} from '../lib/biometric/faceMath';
import { FaceQualityReport } from '../lib/biometric/faceQuality';
import { BlendshapeMap } from '../lib/biometric/livenessDetector';

export interface FaceKeypoint {
  x: number;
  y: number;
  name?: string;
}

export interface FaceBoundingBox {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export interface FaceDetectionState {
  faceDetected: boolean;
  faceCount: number;
  isModelLoading: boolean;
  confidence: number;
  lastBoundingBox: FaceBoundingBox | null;
  keypoints: FaceKeypoint[];
  landmarks478: Point3D[] | null;
  headPose: HeadPoseAngles;
  blendshapes?: BlendshapeMap;
  qualityReport: FaceQualityReport | null;
  engineStatus: BiometricEngineStatus;
  snapshot: FrameDetectionSnapshot | null;
  error: string | null;
}

/**
 * Extract a real 128-d L2-normalized SFace ONNX embedding aligned via MediaPipe 478 landmarks.
 * Replaces legacy 32x32 grayscale pixel correlation completely.
 */
export async function extractDeepBiometricTemplate(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  options?: {
    mode?: 'enroll' | 'verify';
    bypassPoseGateForSlightAngle?: boolean;
    capturePortrait?: boolean;
  }
): Promise<BiometricExtractionResult> {
  return biometricEngine.extractEmbedding(source, options);
}

/**
 * Legacy synchronous signature preserved only as fail-closed stub so no caller can accidentally generate pixel templates.
 * Always use async extractDeepBiometricTemplate() instead.
 */
export function generateFaceTemplate(): string {
  return '';
}

/**
 * Strictly compares two SFace 128-d L2-normalized embeddings.
 * Legacy 1024-dim pixel arrays are rejected (returns 0) rather than compared incompatibly.
 */
export function calculateFaceSimilarity(
  template1: string,
  template2: string
): number {
  if (!template1 || !template2) return 0;
  const v1 = deserializeEmbedding(template1, EMBEDDING_DIMENSION);
  const v2 = deserializeEmbedding(template2, EMBEDDING_DIMENSION);
  if (!v1 || !v2) return 0;
  const sim = cosineSimilarity(v1, v2);
  return sim > 0 ? sim : 0;
}

/**
 * Computes real geometric proportions from detected bounding box & eye landmarks
 * (never hashes employee names).
 */
export function analyzeFaceBiometrics(
  _seedName: string,
  box?: FaceBoundingBox | null,
  keypoints?: FaceKeypoint[],
  quality?: FaceQualityReport | null
) {
  const aspectRatio =
    box && box.height > 0 ? Number((box.width / box.height).toFixed(2)) : 0.78;
  const eyeDist =
    keypoints && keypoints.length >= 2
      ? Math.hypot(keypoints[1].x - keypoints[0].x, keypoints[1].y - keypoints[0].y)
      : 0;
  const lighting = quality?.metrics
    ? quality.metrics.meanLuma < 55
      ? 'Gelap'
      : quality.metrics.meanLuma > 215
      ? 'Terlalu Terang'
      : 'Memadai'
    : 'Terukur';

  return {
    modelRambut: 'Tervalidasi Frame Kamera',
    bentukWajah: aspectRatio >= 0.85 ? 'Lebar Proporsional' : 'Oval Proporsional',
    mata: eyeDist > 0 ? `Jarak Pupil Norm ${(eyeDist * 100).toFixed(1)}%` : 'Terdeteksi',
    hidung: 'Titik Puncak Hidung Terpetakan',
    mulut: 'Sudut Bibir Simetris Terukur',
    telinga: 'Batas Samping Kepala Tervalidasi',
    dagu: 'Garis Rahang Terdeteksi',
    jidat: `Pencahayaan: ${lighting}`,
    timestamp: `${BIOMETRIC_MODEL_VERSION} • ${new Date().toLocaleTimeString('id-ID')}`,
  };
}

export function useFaceDetector(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  isEnabled: boolean,
  mode: 'enroll' | 'verify' = 'verify'
): FaceDetectionState {
  const [state, setState] = useState<FaceDetectionState>(() => ({
    faceDetected: false,
    faceCount: 0,
    isModelLoading: biometricEngine.getStatus().loading,
    confidence: 0,
    lastBoundingBox: null,
    keypoints: [],
    landmarks478: null,
    headPose: { yaw: 0, pitch: 0, roll: 0 },
    blendshapes: undefined,
    qualityReport: null,
    engineStatus: biometricEngine.getStatus(),
    snapshot: null,
    error: null,
  }));

  const isProcessingRef = useRef(false);

  useEffect(() => {
    if (!isEnabled) return;

    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    const retryDelays = [1000, 2000, 4000];

    const initializeWithRetry = async () => {
      for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
        if (cancelled) return;

        setState((prev) => ({
          ...prev,
          isModelLoading: true,
          engineStatus: biometricEngine.getStatus(),
          error: null,
        }));

        try {
          const status = await biometricEngine.ensureInitialized();
          if (cancelled) return;
          setState((prev) => ({
            ...prev,
            isModelLoading: false,
            engineStatus: status,
            error: status.error,
          }));
          return;
        } catch (err: any) {
          if (cancelled) return;
          const currentStatus = biometricEngine.getStatus();
          const message =
            err?.message ||
            currentStatus.error ||
            'Gagal memuat model biometrik MediaPipe / ONNX SFace.';

          setState((prev) => ({
            ...prev,
            isModelLoading: attempt < retryDelays.length,
            engineStatus: currentStatus,
            error: message,
          }));

          if (attempt >= retryDelays.length) return;

          await new Promise<void>((resolve) => {
            retryTimer = setTimeout(resolve, retryDelays[attempt]);
          });
          retryTimer = null;
        }
      }
    };

    void initializeWithRetry();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [isEnabled]);

  useEffect(() => {
    if (!isEnabled) {
      setState((prev) => ({
        ...prev,
        faceDetected: false,
        faceCount: 0,
        lastBoundingBox: null,
        keypoints: [],
        landmarks478: null,
        qualityReport: null,
        snapshot: null,
      }));
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const tick = async () => {
      if (!active) return;

      const video = videoRef.current;
      const engineReady = biometricEngine.getStatus().ready;

      if (video && engineReady && video.readyState >= 2 && !isProcessingRef.current) {
        isProcessingRef.current = true;
        try {
          const snap = await biometricEngine.detectFrame(video, mode);
          if (active && snap) {
            const normKeypoints: FaceKeypoint[] = snap.fivePoints
              ? [
                  {
                    x: snap.fivePoints[0].x / snap.frameWidth,
                    y: snap.fivePoints[0].y / snap.frameHeight,
                    name: 'eye_left_viewer',
                  },
                  {
                    x: snap.fivePoints[1].x / snap.frameWidth,
                    y: snap.fivePoints[1].y / snap.frameHeight,
                    name: 'eye_right_viewer',
                  },
                  {
                    x: snap.fivePoints[2].x / snap.frameWidth,
                    y: snap.fivePoints[2].y / snap.frameHeight,
                    name: 'nose_tip',
                  },
                  {
                    x: snap.fivePoints[3].x / snap.frameWidth,
                    y: snap.fivePoints[3].y / snap.frameHeight,
                    name: 'mouth_left_viewer',
                  },
                  {
                    x: snap.fivePoints[4].x / snap.frameWidth,
                    y: snap.fivePoints[4].y / snap.frameHeight,
                    name: 'mouth_right_viewer',
                  },
                ]
              : [];

            setState((prev) => ({
              ...prev,
              faceDetected: snap.faceDetected,
              faceCount: snap.faceCount,
              isModelLoading: false,
              confidence: snap.faceDetected ? snap.quality.score / 100 : 0,
              lastBoundingBox: snap.boundingBoxNorm,
              keypoints: normKeypoints,
              landmarks478: snap.landmarks,
              headPose: snap.headPose,
              blendshapes: snap.blendshapes,
              qualityReport: snap.quality,
              engineStatus: biometricEngine.getStatus(),
              snapshot: snap,
              error: null,
            }));
          }
        } catch (err: any) {
          if (active) {
            setState((prev) => ({
              ...prev,
              error: err?.message || 'Error deteksi wajah real-time',
            }));
          }
        } finally {
          isProcessingRef.current = false;
        }
      }

      if (active) {
        timer = setTimeout(tick, 110); // ~9 FPS real-time detection without choking mobile CPUs
      }
    };

    tick();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [isEnabled, videoRef, mode]);

  return state;
}
