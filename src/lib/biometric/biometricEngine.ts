import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
import * as ort from 'onnxruntime-web/wasm';
import {
  BIOMETRIC_MODEL_VERSION,
  EMBEDDING_DIMENSION,
  MODEL_PATHS,
  SFACE_MODEL_SPEC,
} from './constants';
import {
  estimateHeadPose,
  extractFivePointsFrom478,
  HeadPoseAngles,
  isValidEmbedding,
  l2Normalize,
  Point2D,
  Point3D,
  serializeEmbedding,
  warpAlignedFaceToSfaceTensor,
} from './faceMath';
import {
  evaluateFaceQuality,
  FaceBoundingBoxPx,
  FaceQualityReport,
} from './faceQuality';
import {
  BlendshapeMap,
  extractBlendshapeMap,
} from './livenessDetector';

export interface BiometricEngineStatus {
  ready: boolean;
  loading: boolean;
  landmarkerReady: boolean;
  onnxReady: boolean;
  executionProvider: 'webgpu' | 'wasm' | 'uninitialized';
  modelVersion: string;
  modelByteSize: number;
  checksumVerified: boolean;
  tensorSpecVerified: boolean;
  error: string | null;
}

export async function verifyOnnxModelIntegrity(modelBuffer: ArrayBuffer): Promise<{
  valid: boolean;
  byteSize: number;
  sha256: string;
  reason?: string;
}> {
  const byteSize = modelBuffer.byteLength;
  if (byteSize < SFACE_MODEL_SPEC.minByteSize) {
    return {
      valid: false,
      byteSize,
      sha256: '',
      reason: `Ukuran file model SFace ONNX tidak valid (${byteSize} bytes < minimal ${SFACE_MODEL_SPEC.minByteSize} bytes). Kemungkinan placeholder atau HTML fallback.`,
    };
  }
  if (byteSize !== SFACE_MODEL_SPEC.expectedByteSize) {
    return {
      valid: false,
      byteSize,
      sha256: '',
      reason: `Ukuran file model SFace ONNX tidak cocok (${byteSize} bytes != ${SFACE_MODEL_SPEC.expectedByteSize} bytes).`,
    };
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return {
      valid: false,
      byteSize,
      sha256: '',
      reason: 'WebCrypto SHA-256 tidak tersedia pada browser ini untuk memverifikasi integritas model ONNX.',
    };
  }
  const digest = await crypto.subtle.digest('SHA-256', modelBuffer);
  const sha256 = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  if (sha256 !== SFACE_MODEL_SPEC.sha256) {
    return {
      valid: false,
      byteSize,
      sha256,
      reason: `Checksum SHA-256 model SFace ONNX tidak cocok (ditemukan ${sha256.slice(0, 12)}..., diharapkan ${SFACE_MODEL_SPEC.sha256.slice(0, 12)}...).`,
    };
  }
  return { valid: true, byteSize, sha256 };
}

export interface FrameDetectionSnapshot {
  faceCount: number;
  faceDetected: boolean;
  landmarks: Point3D[] | null;
  fivePoints: Point2D[] | null;
  boundingBoxNorm: { originX: number; originY: number; width: number; height: number } | null;
  boundingBoxPx: FaceBoundingBoxPx | null;
  headPose: HeadPoseAngles;
  blendshapes?: BlendshapeMap;
  quality: FaceQualityReport;
  frameWidth: number;
  frameHeight: number;
  rawRgba: Uint8ClampedArray;
}

export interface BiometricExtractionResult {
  success: boolean;
  error?: string;
  embedding?: Float32Array;
  serializedEmbedding?: string;
  modelVersion: string;
  quality: FaceQualityReport;
  alignedPreviewDataUrl?: string;
  portraitDataUrl?: string;
  headPose?: HeadPoseAngles;
  inferenceTimeMs?: number;
}

class BiometricEngineSingleton {
  private landmarkerImage: FaceLandmarker | null = null;
  private landmarkerVideo: FaceLandmarker | null = null;
  private onnxSession: ort.InferenceSession | null = null;
  private provider: 'webgpu' | 'wasm' | 'uninitialized' = 'uninitialized';
  private initPromise: Promise<BiometricEngineStatus> | null = null;
  private status: BiometricEngineStatus = {
    ready: false,
    loading: false,
    landmarkerReady: false,
    onnxReady: false,
    executionProvider: 'uninitialized',
    modelVersion: BIOMETRIC_MODEL_VERSION,
    modelByteSize: 0,
    checksumVerified: false,
    tensorSpecVerified: false,
    error: null,
  };

  private offscreenCanvas: HTMLCanvasElement | null = null;
  private alignCanvas: HTMLCanvasElement | null = null;

  public getStatus(): BiometricEngineStatus {
    return { ...this.status };
  }

  public async ensureInitialized(): Promise<BiometricEngineStatus> {
    if (
      this.status.ready &&
      this.status.checksumVerified &&
      this.status.tensorSpecVerified &&
      this.landmarkerImage &&
      this.onnxSession
    ) {
      return this.getStatus();
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.status.loading = true;
    this.status.error = null;

    this.initPromise = (async () => {
      try {
        // 1. Load MediaPipe FaceLandmarker (Image mode for universal video-frame-via-canvas & static image consistency)
        const vision = await FilesetResolver.forVisionTasks(MODEL_PATHS.mediapipeWasmDir);

        const createLandmarker = async (delegate: 'GPU' | 'CPU') =>
          FaceLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_PATHS.faceLandmarkerTask,
              delegate,
            },
            runningMode: 'IMAGE',
            numFaces: 5,
            minFaceDetectionConfidence: 0.55,
            minFacePresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
          });

        try {
          this.landmarkerImage = await createLandmarker('GPU');
        } catch (gpuErr) {
          console.warn('MediaPipe GPU delegate fallback to CPU:', gpuErr);
          this.landmarkerImage = await createLandmarker('CPU');
        }
        this.status.landmarkerReady = true;

        // 2. Fetch local static ONNX runtime & SFace model (served directly as static assets / Workbox offline cache)
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = true;
        ort.env.logLevel = 'error';

        const [mjsResp, wasmResp, modelResp] = await Promise.all([
          fetch(`${MODEL_PATHS.onnxWasmDir}ort-wasm-simd-threaded.mjs`, { cache: 'force-cache' }),
          fetch(`${MODEL_PATHS.onnxWasmDir}ort-wasm-simd-threaded.wasm`, { cache: 'force-cache' }),
          fetch(MODEL_PATHS.sfaceOnnx, { cache: 'force-cache' }),
        ]);

        if (!mjsResp.ok) {
          throw new Error(
            `Gagal memuat runtime ONNX JS (${MODEL_PATHS.onnxWasmDir}ort-wasm-simd-threaded.mjs): HTTP ${mjsResp.status}`
          );
        }
        if (!wasmResp.ok) {
          throw new Error(
            `Gagal memuat runtime ONNX WASM (${MODEL_PATHS.onnxWasmDir}ort-wasm-simd-threaded.wasm): HTTP ${wasmResp.status}`
          );
        }
        if (!modelResp.ok) {
          throw new Error(
            `Model SFace ONNX (${MODEL_PATHS.sfaceOnnx}) tidak ditemukan (HTTP ${modelResp.status}). Engine biometrik dihentikan (fail-closed).`
          );
        }

        const modelContentType = (modelResp.headers.get('content-type') || '').toLowerCase();
        if (modelContentType.includes('text/html')) {
          throw new Error(
            `Respons model ONNX berupa HTML (fallback SPA), bukan file biner ONNX yang valid. Presensi diblokir.`
          );
        }

        const [mjsCode, wasmBytes, modelBuffer] = await Promise.all([
          mjsResp.text(),
          wasmResp.arrayBuffer(),
          modelResp.arrayBuffer(),
        ]);

        // 3. Strict byte-size & SHA-256 checksum verification before initializing ONNX Runtime
        const integrity = await verifyOnnxModelIntegrity(modelBuffer);
        this.status.modelByteSize = integrity.byteSize;
        if (!integrity.valid) {
          throw new Error(integrity.reason || 'Integritas file model SFace ONNX gagal diverifikasi.');
        }
        this.status.checksumVerified = true;

        const mjsBlobUrl = URL.createObjectURL(
          new Blob([mjsCode], { type: 'application/javascript' })
        );
        try {
          ort.env.wasm.wasmPaths = {
            mjs: mjsBlobUrl,
            wasm: `${MODEL_PATHS.onnxWasmDir}ort-wasm-simd-threaded.wasm`,
          };
          ort.env.wasm.wasmBinary = wasmBytes;

          const modelBytes = new Uint8Array(modelBuffer);

          this.onnxSession = await ort.InferenceSession.create(modelBytes, {
            executionProviders: ['wasm'],
            graphOptimizationLevel: 'all',
          });
        } finally {
          URL.revokeObjectURL(mjsBlobUrl);
        }

        // 4. Verify ONNX input/output names & tensor dimensions match 112x112 RGB -> 128-d spec
        const inputNames = this.onnxSession.inputNames || [];
        const outputNames = this.onnxSession.outputNames || [];
        if (
          !inputNames.includes(SFACE_MODEL_SPEC.inputName) ||
          !outputNames.includes(SFACE_MODEL_SPEC.outputName)
        ) {
          this.onnxSession = null;
          throw new Error(
            `Skema tensor model ONNX tidak sesuai SFace (input=${inputNames.join(',')}, output=${outputNames.join(',')}).`
          );
        }

        const inMetaList = (this.onnxSession as any).inputMetadata as Array<{ name?: string; shape?: number[] }> | undefined;
        const outMetaList = (this.onnxSession as any).outputMetadata as Array<{ name?: string; shape?: number[] }> | undefined;
        const inMeta = inMetaList?.find((m) => m.name === SFACE_MODEL_SPEC.inputName) || inMetaList?.[0];
        const outMeta = outMetaList?.find((m) => m.name === SFACE_MODEL_SPEC.outputName) || outMetaList?.[0];

        if (inMeta?.shape && inMeta.shape.length === 4) {
          const [b, c, h, w] = inMeta.shape;
          if ((b !== 1 && b !== -1) || c !== 3 || h !== 112 || w !== 112) {
            this.onnxSession = null;
            throw new Error(`Dimensi input ONNX tidak valid: [${inMeta.shape.join(',')}], wajib [1,3,112,112].`);
          }
        }
        if (outMeta?.shape && outMeta.shape.length === 2) {
          const [, dim] = outMeta.shape;
          if (dim !== EMBEDDING_DIMENSION) {
            this.onnxSession = null;
            throw new Error(`Dimensi output ONNX tidak valid: ${dim}, wajib ${EMBEDDING_DIMENSION}.`);
          }
        }

        this.status.tensorSpecVerified = true;
        this.provider = 'wasm';
        this.status.executionProvider = 'wasm';
        this.status.onnxReady = true;
        this.status.ready = true;
        this.status.loading = false;
        this.status.error = null;
        return this.getStatus();
      } catch (err: any) {
        // Release partially initialized resources so a later retry starts cleanly.
        try {
          (this.landmarkerImage as any)?.close?.();
        } catch (cleanupError) {
          console.warn('Gagal membersihkan MediaPipe FaceLandmarker:', cleanupError);
        }
        try {
          (this.onnxSession as any)?.release?.();
        } catch (cleanupError) {
          console.warn('Gagal membersihkan sesi ONNX:', cleanupError);
        }
        this.landmarkerImage = null;
        this.landmarkerVideo = null;
        this.onnxSession = null;
        this.provider = 'uninitialized';
        this.status.ready = false;
        this.status.landmarkerReady = false;
        this.status.onnxReady = false;
        this.status.executionProvider = 'uninitialized';
        this.status.checksumVerified = false;
        this.status.tensorSpecVerified = false;
        this.status.loading = false;
        this.status.error =
          err?.message || 'Gagal menginisialisasi engine biometrik ONNX & FaceLandmarker';
        this.initPromise = null;
        throw err;
      }
    })();

    return this.initPromise;
  }

  private getOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
    if (!this.offscreenCanvas) {
      this.offscreenCanvas = document.createElement('canvas');
    }
    this.offscreenCanvas.width = width;
    this.offscreenCanvas.height = height;
    return this.offscreenCanvas;
  }

  /**
   * Draw any HTMLVideoElement / HTMLImageElement / HTMLCanvasElement cleanly into an unmirrored RGBA canvas.
   * Crucially, this guarantees enrollment & verification share the exact same pixel orientation and coordinate frame.
   */
  public captureUnmirroredFrame(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    maxDimension = 720
  ): {
    canvas: HTMLCanvasElement;
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
  } | null {
    let srcW = 0;
    let srcH = 0;

    if (source instanceof HTMLVideoElement) {
      if (source.readyState < 2 || source.videoWidth === 0 || source.videoHeight === 0) {
        return null;
      }
      srcW = source.videoWidth;
      srcH = source.videoHeight;
    } else if (source instanceof HTMLImageElement) {
      srcW = source.naturalWidth || source.width;
      srcH = source.naturalHeight || source.height;
    } else {
      srcW = source.width;
      srcH = source.height;
    }

    if (srcW < 32 || srcH < 32) return null;

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const width = Math.max(32, Math.round(srcW * scale));
    const height = Math.max(32, Math.round(srcH * scale));

    const canvas = this.getOffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(source, 0, 0, width, height);
    ctx.restore();

    const imgData = ctx.getImageData(0, 0, width, height);
    return {
      canvas,
      rgba: imgData.data,
      width,
      height,
    };
  }

  /**
   * Run MediaPipe 478-landmark detection + quality gating on an unmirrored frame.
   */
  public async detectFrame(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    mode: 'enroll' | 'verify' = 'verify'
  ): Promise<FrameDetectionSnapshot | null> {
    await this.ensureInitialized();
    if (!this.landmarkerImage) return null;

    const captured = this.captureUnmirroredFrame(source);
    if (!captured) return null;

    const { canvas, rgba, width, height } = captured;
    const result = this.landmarkerImage.detect(canvas);
    const faceCount = result.faceLandmarks?.length || 0;

    if (faceCount !== 1) {
      const quality = evaluateFaceQuality({
        faceCount,
        frameWidth: width,
        frameHeight: height,
        mode,
      });
      return {
        faceCount,
        faceDetected: false,
        landmarks: null,
        fivePoints: null,
        boundingBoxNorm: null,
        boundingBoxPx: null,
        headPose: { yaw: 0, pitch: 0, roll: 0 },
        quality,
        frameWidth: width,
        frameHeight: height,
        rawRgba: rgba,
      };
    }

    const landmarks = result.faceLandmarks[0] as Point3D[];
    const fivePoints = extractFivePointsFrom478(landmarks, width, height);
    const transformMat = result.facialTransformationMatrixes?.[0]?.data ?? null;
    const headPose = estimateHeadPose(landmarks, transformMat);
    const blendshapes = extractBlendshapeMap(result.faceBlendshapes?.[0]?.categories);

    // Derive tight normalized bounding box from all 468 face landmarks
    let minX = 1;
    let minY = 1;
    let maxX = 0;
    let maxY = 0;
    for (let i = 0; i < Math.min(468, landmarks.length); i++) {
      const lm = landmarks[i];
      if (lm.x < minX) minX = lm.x;
      if (lm.y < minY) minY = lm.y;
      if (lm.x > maxX) maxX = lm.x;
      if (lm.y > maxY) maxY = lm.y;
    }
    minX = Math.max(0, minX);
    minY = Math.max(0, minY);
    maxX = Math.min(1, maxX);
    maxY = Math.min(1, maxY);

    const boundingBoxNorm = {
      originX: minX,
      originY: minY,
      width: Math.max(0.01, maxX - minX),
      height: Math.max(0.01, maxY - minY),
    };

    const boundingBoxPx: FaceBoundingBoxPx = {
      x: boundingBoxNorm.originX * width,
      y: boundingBoxNorm.originY * height,
      width: boundingBoxNorm.width * width,
      height: boundingBoxNorm.height * height,
    };

    const quality = evaluateFaceQuality({
      faceCount: 1,
      rgba,
      frameWidth: width,
      frameHeight: height,
      box: boundingBoxPx,
      fivePoints: fivePoints || undefined,
      headPose,
      mode,
    });

    return {
      faceCount: 1,
      faceDetected: true,
      landmarks,
      fivePoints,
      boundingBoxNorm,
      boundingBoxPx,
      headPose,
      blendshapes,
      quality,
      frameWidth: width,
      frameHeight: height,
      rawRgba: rgba,
    };
  }

  /**
   * Align face via 5-point Umeyama similarity transform -> 112x112 RGB -> run SFace ONNX inference ->
   * L2-normalize & validate 128-d embedding.
   * FAIL-CLOSED: Rejects immediately if faceCount !== 1, quality fails, alignment fails, or embedding is invalid.
   */
  public async extractEmbedding(
    source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
    options?: {
      mode?: 'enroll' | 'verify';
      bypassPoseGateForSlightAngle?: boolean;
      capturePortrait?: boolean;
    }
  ): Promise<BiometricExtractionResult> {
    const mode = options?.mode ?? 'verify';
    const snapshot = await this.detectFrame(source, mode);

    if (!snapshot) {
      return {
        success: false,
        error: 'Frame kamera atau gambar tidak valid / belum siap.',
        modelVersion: BIOMETRIC_MODEL_VERSION,
        quality: evaluateFaceQuality({
          faceCount: 0,
          frameWidth: 0,
          frameHeight: 0,
          mode,
        }),
      };
    }

    const quality = snapshot.quality;
    const blockingIssues = options?.bypassPoseGateForSlightAngle
      ? quality.issues.filter((i) => i !== 'BAD_POSE')
      : quality.issues;

    if (!snapshot.faceDetected || !snapshot.fivePoints || blockingIssues.length > 0) {
      return {
        success: false,
        error: quality.guidanceMessage,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        quality,
        headPose: snapshot.headPose,
      };
    }

    if (!this.onnxSession) {
      return {
        success: false,
        error: 'Engine ONNX pengenalan wajah belum siap.',
        modelVersion: BIOMETRIC_MODEL_VERSION,
        quality,
      };
    }

    const t0 = performance.now();
    const { tensorData, alignedRgba } = warpAlignedFaceToSfaceTensor(
      snapshot.rawRgba,
      snapshot.frameWidth,
      snapshot.frameHeight,
      snapshot.fivePoints
    );

    const inputName = this.onnxSession.inputNames[0] || 'data';
    const outputName = this.onnxSession.outputNames[0] || 'fc1';

    const inputTensor = new ort.Tensor('float32', tensorData, [1, 3, 112, 112]);
    const outputs = await this.onnxSession.run({ [inputName]: inputTensor });
    const rawOut = outputs[outputName]?.data as Float32Array | undefined;

    if (!rawOut || rawOut.length !== EMBEDDING_DIMENSION) {
      return {
        success: false,
        error: 'Output embedding ONNX rusak atau dimensi tidak sesuai (wajib 128-d).',
        modelVersion: BIOMETRIC_MODEL_VERSION,
        quality,
      };
    }

    const normalized = l2Normalize(rawOut);
    if (!normalized || !isValidEmbedding(normalized, EMBEDDING_DIMENSION)) {
      return {
        success: false,
        error: 'Embedding hasil inferensi tidak valid (norma nol atau NaN).',
        modelVersion: BIOMETRIC_MODEL_VERSION,
        quality,
      };
    }

    const inferenceTimeMs = Math.round(performance.now() - t0);

    // Optional visual previews (112x112 aligned crop + 3:4 portrait crop)
    let alignedPreviewDataUrl: string | undefined;
    let portraitDataUrl: string | undefined;

    if (options?.capturePortrait && snapshot.boundingBoxPx) {
      if (!this.alignCanvas) this.alignCanvas = document.createElement('canvas');
      this.alignCanvas.width = 112;
      this.alignCanvas.height = 112;
      const actx = this.alignCanvas.getContext('2d');
      if (actx) {
        actx.putImageData(new ImageData(new Uint8ClampedArray(alignedRgba), 112, 112), 0, 0);
        alignedPreviewDataUrl = this.alignCanvas.toDataURL('image/jpeg', 0.9);
      }

      const portraitCanvas = document.createElement('canvas');
      portraitCanvas.width = 240;
      portraitCanvas.height = 320;
      const pctx = portraitCanvas.getContext('2d');
      const srcCanvas = this.offscreenCanvas;
      if (pctx && srcCanvas) {
        const box = snapshot.boundingBoxPx;
        const padH = box.height * 0.42;
        const padW = box.width * 0.32;
        let cropY = Math.max(0, box.y - padH * 0.7);
        let cropH = Math.min(snapshot.frameHeight - cropY, box.height + padH * 1.3);
        let cropW = Math.round((cropH * 3) / 4);
        let cropX = Math.max(0, box.x + box.width * 0.5 - cropW * 0.5);
        if (cropX + cropW > snapshot.frameWidth) {
          cropX = Math.max(0, snapshot.frameWidth - cropW);
        }
        cropW = Math.min(cropW, snapshot.frameWidth - cropX);
        if (cropW > 10 && cropH > 10) {
          pctx.drawImage(srcCanvas, cropX, cropY, cropW, cropH, 0, 0, 240, 320);
          portraitDataUrl = portraitCanvas.toDataURL('image/jpeg', 0.88);
        }
      }
    }

    return {
      success: true,
      embedding: normalized,
      serializedEmbedding: serializeEmbedding(normalized),
      modelVersion: BIOMETRIC_MODEL_VERSION,
      quality,
      alignedPreviewDataUrl,
      portraitDataUrl,
      headPose: snapshot.headPose,
      inferenceTimeMs,
    };
  }

  /**
   * Helper for extracting embedding from a static image URL / DataURL (for audit uploads / verification).
   */
  public async extractEmbeddingFromImageUrl(
    imageUrl: string,
    mode: 'enroll' | 'verify' = 'verify'
  ): Promise<BiometricExtractionResult> {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca file gambar wajah.'));
      el.src = imageUrl;
    });

    return this.extractEmbedding(img, {
      mode,
      capturePortrait: true,
    });
  }
}

export const biometricEngine = new BiometricEngineSingleton();
