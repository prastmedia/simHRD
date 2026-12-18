/**
 * Calibrated Biometric Constants & Model Specifications
 * Model: OpenCV Zoo SFace (MobileFaceNet trained with Sigmoid-Constrained Hypersphere Loss)
 * License: Apache-2.0
 */

export const BIOMETRIC_MODEL_VERSION = 'sface-mobilefacenet-2021dec-v1';
export const LANDMARK_MODEL_VERSION = 'mediapipe-face_landmarker-478-v1';
export const EMBEDDING_VERSION = 'v2-sface-128d-l2';
export const EMBEDDING_DIMENSION = 128;
export const ALIGNMENT_INPUT_SIZE = 112;

/**
 * Verified OpenCV Zoo SFace ONNX Artifact Specification (Apache-2.0 License)
 * Model source: opencv/opencv_zoo face_recognition_sface_2021dec.onnx
 * Verified static binary size & SHA-256 checksum to reject placeholder/HTML/corrupt files.
 */
export const SFACE_MODEL_SPEC = {
  modelVersion: BIOMETRIC_MODEL_VERSION,
  embeddingVersion: EMBEDDING_VERSION,
  source: 'OpenCV Zoo (face_recognition_sface_2021dec.onnx)',
  license: 'Apache-2.0',
  expectedByteSize: 38696353,
  minByteSize: 30000000,
  sha256: '0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79',
  inputName: 'data',
  inputShape: [1, 3, 112, 112] as const,
  outputName: 'fc1',
  outputDimension: 128,
} as const;

// Local self-hosted model & WASM runtime paths (Vercel static assets + offline Workbox cache)
export const MODEL_PATHS = {
  sfaceOnnx: '/models/face_recognition_sface_2021dec.onnx',
  faceLandmarkerTask: '/models/face_landmarker.task',
  mediapipeWasmDir: '/mediapipe/wasm',
  onnxWasmDir: '/onnxruntime/',
} as const;

/**
 * Canonical 5-point destination coordinates in 112x112 aligned crop space
 * Exact match to OpenCV FaceRecognizerSFImpl::getSimilarityTransformMatrix
 * Order:
 *  0: Viewer-left eye center (subject's right eye)
 *  1: Viewer-right eye center (subject's left eye)
 *  2: Nose tip
 *  3: Viewer-left mouth corner (subject's right mouth corner)
 *  4: Viewer-right mouth corner (subject's left mouth corner)
 */
export const SFACE_DST_LANDMARKS: ReadonlyArray<readonly [number, number]> = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

/**
 * Baseline security operating points for L2-normalized SFace 128-d cosine similarity.
 * IMPORTANT DISCLOSURE:
 * Values 0.44 / 0.48 are conservative initial baselines above OpenCV SFace LFW reference (0.363).
 * They are NOT yet empirically proven for your specific company cameras/lighting until calibrated
 * via Audit Verifikasi Wajah -> Kalibrasi Threshold Dataset using consented company device samples.
 */
export const BIOMETRIC_THRESHOLDS = {
  /** Initial baseline cosine similarity for 1:1 Verification (pending local dataset calibration) */
  verify1To1: 0.44,
  /** Initial baseline cosine similarity for 1:N Identification across enrolled employees */
  identify1ToN: 0.48,
  /** Minimum separation required between Top-1 and Top-2 candidates in 1:N search */
  minTop1Top2Margin: 0.08,
  /** Minimum pairwise cosine similarity across multi-angle samples during enrollment */
  enrollmentConsistency: 0.56,
  /** Threshold above which a new face is rejected as already belonging to another employee */
  duplicateFaceReject: 0.49,
  /** Minimum passive/challenge liveness score (0..100) required before identity match */
  minLivenessScore: 70,
} as const;

export const THRESHOLD_CALIBRATION_NOTICE =
  'Nilai ambang 0.44 (1:1) & 0.48 (1:N) adalah baseline awal (referensi LFW 0.363), belum dikalibrasi terhadap dataset kamera perusahaan Anda.';

/**
 * Image & geometry quality thresholds enforced consistently at BOTH enrollment and verification
 */
export const QUALITY_THRESHOLDS = {
  minInterOcularPixels: 42,
  minFaceBoxRatio: 0.075,
  maxFaceBoxRatio: 0.72,
  minMeanLuma: 48,
  maxMeanLuma: 222,
  maxOverexposedRatio: 0.22,
  maxUnderexposedRatio: 0.45,
  minContrastStd: 22,
  minLaplacianVariance: 38,
  maxVerifyYawDeg: 20,
  maxVerifyPitchDeg: 18,
  maxVerifyRollDeg: 18,
  maxEnrollYawDeg: 16,
  maxEnrollPitchDeg: 14,
  maxEnrollRollDeg: 14,
} as const;
