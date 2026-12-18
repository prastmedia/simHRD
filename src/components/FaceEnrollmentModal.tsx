import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Employee } from '../types';
import {
  acquireFrontCameraStream,
  bindStreamToVideoElement,
  stopCameraStream,
} from '../lib/biometric/cameraManager';
import {
  BIOMETRIC_MODEL_VERSION,
  BIOMETRIC_THRESHOLDS,
  EMBEDDING_DIMENSION,
  EMBEDDING_VERSION,
} from '../lib/biometric/constants';
import {
  computeNormalizedCentroid,
  cosineSimilarity,
  deserializeEmbedding,
  serializeEmbedding,
} from '../lib/biometric/faceMath';
import { getEmployeeSfaceTemplates } from '../lib/biometric/faceMatcher';
import {
  extractDeepBiometricTemplate,
  useFaceDetector,
} from '../hooks/useFaceDetector';

interface EnrollmentSampleDraft {
  id: string;
  poseLabel: 'front' | 'slight_left' | 'slight_right' | 'upload';
  poseTitle: string;
  embeddingVec: Float32Array;
  serializedEmbedding: string;
  portraitDataUrl: string;
  alignedPreviewDataUrl?: string;
  qualityScore: number;
  capturedAt: string;
}

interface FaceEnrollmentModalProps {
  isOpen: boolean;
  employee: Employee;
  allEmployees: Employee[];
  onClose: () => void;
  onSaveEnrollment: (updatedEmployee: Employee, summaryNote: string) => void;
  onDeleteBiometric?: (employee: Employee) => void;
}

const ENROLLMENT_STEPS: Array<{
  poseLabel: 'front' | 'slight_left' | 'slight_right';
  title: string;
  instruction: string;
}> = [
  {
    poseLabel: 'front',
    title: 'Sampel 1: Hadap Lurus Depan',
    instruction: 'Tatap lurus ke kamera depan dengan ekspresi netral dan pencahayaan merata.',
  },
  {
    poseLabel: 'slight_left',
    title: 'Sampel 2: Miring Ringan Kiri (~10°)',
    instruction: 'Tolehkan wajah sedikit ke kiri (±10°) sementara mata tetap terlihat jelas.',
  },
  {
    poseLabel: 'slight_right',
    title: 'Sampel 3: Miring Ringan Kanan (~10°)',
    instruction: 'Tolehkan wajah sedikit ke kanan (±10°) agar variasi sudut presensi lebih stabil.',
  },
];

export const FaceEnrollmentModal: React.FC<FaceEnrollmentModalProps> = ({
  isOpen,
  employee,
  allEmployees,
  onClose,
  onSaveEnrollment,
  onDeleteBiometric,
}) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraInfo, setCameraInfo] = useState<string>('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [samples, setSamples] = useState<EnrollmentSampleDraft[]>([]);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [consistencyScore, setConsistencyScore] = useState<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isCameraActive = Boolean(stream);
  const {
    faceDetected,
    faceCount,
    isModelLoading,
    qualityReport,
    headPose,
    engineStatus,
  } = useFaceDetector(videoRef, isOpen && isCameraActive, 'enroll');

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream(stream);
      setStream(null);
      setSamples([]);
      setActiveStepIdx(0);
      setStatusError(null);
      setConsistencyScore(null);
      return;
    }

    let cancelled = false;
    (async () => {
      setCameraError(null);
      const res = await acquireFrontCameraStream();
      if (cancelled) {
        stopCameraStream(res.stream);
        return;
      }
      if (!res.success || !res.stream) {
        setCameraError(res.errorMessage || 'Kamera tidak dapat diakses.');
        return;
      }
      setStream(res.stream);
      if (res.settings) {
        setCameraInfo(
          `${res.settings.width}×${res.settings.height} • ${res.settings.frameRate}fps (${res.settings.orientation})`
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  useEffect(() => {
    if (stream && videoRef.current) {
      bindStreamToVideoElement(videoRef.current, stream);
    }
  }, [stream]);

  useEffect(() => {
    return () => {
      stopCameraStream(stream);
    };
  }, [stream]);

  if (!isOpen) return null;

  const currentStep = ENROLLMENT_STEPS[Math.min(activeStepIdx, ENROLLMENT_STEPS.length - 1)];
  const existingTemplates = getEmployeeSfaceTemplates(employee);
  const isEngineReady =
    engineStatus.ready &&
    engineStatus.onnxReady &&
    engineStatus.checksumVerified &&
    engineStatus.tensorSpecVerified &&
    !engineStatus.error;

  const evaluateInterSampleConsistency = (list: EnrollmentSampleDraft[]): number | null => {
    if (list.length < 2) return null;
    let minPairSim = 1;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const sim = cosineSimilarity(list[i].embeddingVec, list[j].embeddingVec);
        if (sim < minPairSim) minPairSim = sim;
      }
    }
    return Number(minPairSim.toFixed(4));
  };

  const checkCrossEmployeeDuplicate = (
    probeVec: Float32Array
  ): { duplicate: boolean; conflictEmployee?: Employee; score: number } => {
    let bestConflict: Employee | undefined;
    let bestScore = 0;

    for (const other of allEmployees) {
      if (other.nik === employee.nik || other.id === employee.id) continue;
      const { centroid, vectors } = getEmployeeSfaceTemplates(other);
      if (vectors.length === 0 || !centroid) continue;

      const simCentroid = cosineSimilarity(probeVec, centroid);
      let maxSample = simCentroid;
      for (const v of vectors) {
        const s = cosineSimilarity(probeVec, v);
        if (s > maxSample) maxSample = s;
      }
      const combined = 0.6 * simCentroid + 0.4 * maxSample;
      if (combined > bestScore) {
        bestScore = combined;
        bestConflict = other;
      }
    }

    return {
      duplicate: bestScore >= BIOMETRIC_THRESHOLDS.duplicateFaceReject,
      conflictEmployee: bestScore >= BIOMETRIC_THRESHOLDS.duplicateFaceReject ? bestConflict : undefined,
      score: Number(bestScore.toFixed(4)),
    };
  };

  const handleCaptureSample = async () => {
    if (!videoRef.current || !isCameraActive || isCapturing) return;
    setStatusError(null);
    setIsCapturing(true);

    try {
      const allowMildAngle = currentStep.poseLabel !== 'front';
      const extraction = await extractDeepBiometricTemplate(videoRef.current, {
        mode: 'enroll',
        bypassPoseGateForSlightAngle: allowMildAngle,
        capturePortrait: true,
      });

      if (!extraction.success || !extraction.embedding || !extraction.serializedEmbedding || !extraction.portraitDataUrl) {
        setStatusError(
          extraction.error || 'Kualitas sampel wajah belum memenuhi syarat. Perbaiki posisi atau pencahayaan.'
        );
        setIsCapturing(false);
        return;
      }

      // Enforce mild pose bounds on angled steps so user doesn't turn too far away
      if (allowMildAngle && extraction.headPose && Math.abs(extraction.headPose.yaw) > 25) {
        setStatusError('Sudut kepala terlalu jauh ke samping (>25°). Hadapkan sedikit lebih ke depan.');
        setIsCapturing(false);
        return;
      }

      // Check cross-employee duplicate BEFORE accepting sample
      const dupCheck = checkCrossEmployeeDuplicate(extraction.embedding);
      if (dupCheck.duplicate && dupCheck.conflictEmployee) {
        setStatusError(
          `PENOLAKAN KEAMANAN: Wajah ini sudah terdaftar pada karyawan ${dupCheck.conflictEmployee.nama} (NIK: ${dupCheck.conflictEmployee.nik}, kemiripan ${(dupCheck.score * 100).toFixed(1)}%). Satu wajah hanya boleh terikat ke satu NIK.`
        );
        setIsCapturing(false);
        return;
      }

      // Check consistency against already captured samples in this session
      if (samples.length > 0) {
        const minSimWithExisting = Math.min(
          ...samples.map((s) => cosineSimilarity(extraction.embedding!, s.embeddingVec))
        );
        if (minSimWithExisting < BIOMETRIC_THRESHOLDS.enrollmentConsistency) {
          setStatusError(
            `Konsistensi antar-sampel terlalu rendah (${(minSimWithExisting * 100).toFixed(1)}% < ${(BIOMETRIC_THRESHOLDS.enrollmentConsistency * 100).toFixed(0)}%). Pastikan orang yang sama berada di depan kamera dan pencahayaan stabil.`
          );
          setIsCapturing(false);
          return;
        }
      }

      const nextDraft: EnrollmentSampleDraft = {
        id: `smp-${Date.now()}-${activeStepIdx}`,
        poseLabel: currentStep.poseLabel,
        poseTitle: currentStep.title,
        embeddingVec: extraction.embedding,
        serializedEmbedding: extraction.serializedEmbedding,
        portraitDataUrl: extraction.portraitDataUrl,
        alignedPreviewDataUrl: extraction.alignedPreviewDataUrl,
        qualityScore: extraction.quality.score,
        capturedAt: new Date().toISOString(),
      };

      const nextSamples = [...samples];
      if (activeStepIdx < nextSamples.length) {
        nextSamples[activeStepIdx] = nextDraft;
      } else {
        nextSamples.push(nextDraft);
      }

      setSamples(nextSamples);
      setConsistencyScore(evaluateInterSampleConsistency(nextSamples));
      if (activeStepIdx < ENROLLMENT_STEPS.length - 1) {
        setActiveStepIdx(activeStepIdx + 1);
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Gagal mengekstrak embedding wajah dari kamera.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleUploadPhotoSample = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setStatusError(null);
    setIsCapturing(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file foto'));
        reader.readAsDataURL(file);
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Format gambar tidak didukung'));
        el.src = dataUrl;
      });

      const extraction = await extractDeepBiometricTemplate(img, {
        mode: 'enroll',
        capturePortrait: true,
      });

      if (!extraction.success || !extraction.embedding || !extraction.serializedEmbedding || !extraction.portraitDataUrl) {
        setStatusError(
          extraction.error || 'Foto unggahan ditolak: pastikan hanya terdapat 1 wajah jelas & tajam.'
        );
        setIsCapturing(false);
        return;
      }

      const dupCheck = checkCrossEmployeeDuplicate(extraction.embedding);
      if (dupCheck.duplicate && dupCheck.conflictEmployee) {
        setStatusError(
          `Foto ditolak: wajah cocok dengan ${dupCheck.conflictEmployee.nama} (NIK: ${dupCheck.conflictEmployee.nik}).`
        );
        setIsCapturing(false);
        return;
      }

      if (samples.length > 0) {
        const minSim = Math.min(
          ...samples.map((s) => cosineSimilarity(extraction.embedding!, s.embeddingVec))
        );
        if (minSim < BIOMETRIC_THRESHOLDS.enrollmentConsistency) {
          setStatusError(
            `Foto unggahan tidak konsisten dengan sampel sebelumnya (${(minSim * 100).toFixed(1)}%).`
          );
          setIsCapturing(false);
          return;
        }
      }

      const nextDraft: EnrollmentSampleDraft = {
        id: `smp-upload-${Date.now()}`,
        poseLabel: 'upload',
        poseTitle: `Sampel ${samples.length + 1}: Foto Unggahan Tervalidasi`,
        embeddingVec: extraction.embedding,
        serializedEmbedding: extraction.serializedEmbedding,
        portraitDataUrl: extraction.portraitDataUrl,
        alignedPreviewDataUrl: extraction.alignedPreviewDataUrl,
        qualityScore: extraction.quality.score,
        capturedAt: new Date().toISOString(),
      };

      const nextSamples = [...samples, nextDraft].slice(0, 4);
      setSamples(nextSamples);
      setConsistencyScore(evaluateInterSampleConsistency(nextSamples));
      if (activeStepIdx < ENROLLMENT_STEPS.length - 1) {
        setActiveStepIdx(Math.min(ENROLLMENT_STEPS.length - 1, nextSamples.length));
      }
    } catch (err: any) {
      setStatusError(err?.message || 'Gagal memproses foto unggahan.');
    } finally {
      setIsCapturing(false);
    }
  };

  const handleCommitEnrollment = () => {
    if (samples.length < 2) {
      setStatusError('Minimal 2 sampel wajah valid wajib direkam agar template biometrik akurat.');
      return;
    }

    const pairConsistency = evaluateInterSampleConsistency(samples) ?? 1;
    if (pairConsistency < BIOMETRIC_THRESHOLDS.enrollmentConsistency) {
      setStatusError(
        `Skor konsistensi antar sampel (${(pairConsistency * 100).toFixed(1)}%) di bawah batas keamanan ${(BIOMETRIC_THRESHOLDS.enrollmentConsistency * 100).toFixed(0)}%.`
      );
      return;
    }

    const centroid = computeNormalizedCentroid(samples.map((s) => s.embeddingVec));
    if (!centroid) {
      setStatusError('Gagal menghitung centroid embedding ternormalisasi.');
      return;
    }

    const avgQuality = Math.round(
      samples.reduce((acc, s) => acc + s.qualityScore, 0) / samples.length
    );

    const legacyPhoto =
      employee.legacyFacePhotoBackup ||
      (existingTemplates.hasLegacyOnly ? employee.facePhoto : undefined);
    const legacyEmb =
      employee.legacyFaceEmbeddingBackup ||
      (existingTemplates.hasLegacyOnly ? employee.faceEmbedding : undefined);

    const updatedEmployee: Employee = {
      ...employee,
      facePhoto: samples[0].portraitDataUrl,
      facePhoto2: samples[1]?.portraitDataUrl || samples[0].portraitDataUrl,
      faceEmbedding: serializeEmbedding(centroid),
      faceEmbedding2: samples[samples.length - 1].serializedEmbedding,
      legacyFacePhotoBackup: legacyPhoto,
      legacyFaceEmbeddingBackup: legacyEmb,
      faceSamples: samples.map((s) => ({
        id: s.id,
        poseLabel: s.poseLabel,
        embedding: s.serializedEmbedding,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        qualityScore: s.qualityScore,
        capturedAt: s.capturedAt,
      })),
      biometricMetadata: {
        employeeId: employee.id,
        nik: employee.nik,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        embeddingVersion: EMBEDDING_VERSION,
        embeddingDimension: EMBEDDING_DIMENSION,
        enrolledAt: new Date().toISOString(),
        qualityScore: avgQuality,
        consistencyScore: Math.round(pairConsistency * 100),
        sampleCount: samples.length,
        biometricStatus: 'active',
      },
    };

    stopCameraStream(stream);
    setStream(null);
    onSaveEnrollment(
      updatedEmployee,
      `Enrollment ${samples.length} sampel SFace 128-d (kualitas ${avgQuality}%, konsistensi ${(pairConsistency * 100).toFixed(1)}%)`
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-500">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
                Studio Enrollment Biometrik SFace (128-D)
              </h3>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {employee.nama} • NIK: {employee.nik} • Model: {BIOMETRIC_MODEL_VERSION}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCameraStream(stream);
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Camera Column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="relative aspect-[4/3] bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center">
              {cameraError ? (
                <div className="p-6 text-center space-y-2">
                  <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto" />
                  <p className="text-xs font-bold text-rose-300">{cameraError}</p>
                  <p className="text-[11px] text-slate-400">
                    Anda tetap dapat mengunggah minimal 2 foto wajah beresolusi jelas melalui tombol Unggah Foto.
                  </p>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="w-full h-full object-cover scale-x-[-1]"
                  />

                  {/* Face Frame Guide */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div
                      className={`w-52 h-64 rounded-[44%] border-2 transition-colors ${
                        qualityReport?.passed
                          ? 'border-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.35)]'
                          : faceDetected
                          ? 'border-amber-400'
                          : 'border-slate-500/60 border-dashed'
                      }`}
                    />
                  </div>

                  {/* Top Telemetry Strip */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 text-[10px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-950/80 text-slate-200 border border-slate-700/80">
                      {isModelLoading
                        ? 'Memuat Model SFace & Verifikasi SHA-256...'
                        : isEngineReady
                        ? `ONNX ${engineStatus.executionProvider.toUpperCase()} • SHA-256 Valid`
                        : 'Engine Belum Siap (Fail-Closed)'}
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-lg border ${
                        faceCount === 1 && qualityReport?.passed
                          ? 'bg-emerald-950/85 text-emerald-300 border-emerald-500/40'
                          : faceCount > 1
                          ? 'bg-rose-950/85 text-rose-300 border-rose-500/40'
                          : 'bg-slate-950/80 text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {faceCount === 0
                        ? 'Menunggu Wajah'
                        : faceCount > 1
                        ? `${faceCount} Wajah (Harus 1)`
                        : `Kualitas ${qualityReport?.score ?? 0}%`}
                    </span>
                  </div>

                  {/* Bottom Real-time Quality Prompt */}
                  <div className="absolute bottom-3 left-3 right-3 bg-slate-950/85 backdrop-blur-sm border border-slate-800 rounded-xl p-2.5 text-center">
                    <p
                      className={`text-xs font-extrabold ${
                        qualityReport?.passed ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {qualityReport?.guidanceMessage || 'Memposisikan wajah...'}
                    </p>
                    {cameraInfo && (
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        Kamera: {cameraInfo} • Yaw: {headPose.yaw}° | Pitch: {headPose.pitch}°
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Capture Controls */}
            <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-400">
                    Langkah {Math.min(activeStepIdx + 1, ENROLLMENT_STEPS.length)} dari {ENROLLMENT_STEPS.length}
                  </span>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white mt-0.5">
                    {currentStep.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {currentStep.instruction}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCaptureSample}
                  disabled={!isCameraActive || isModelLoading || !isEngineReady || isCapturing || !faceDetected}
                  className="flex-1 min-w-[180px] py-2.5 px-4 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isCapturing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Mengekstrak Embedding...
                    </>
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      Rekam {currentStep.title.split(':')[0]}
                    </>
                  )}
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadPhotoSample}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isModelLoading || !isEngineReady || isCapturing}
                  className="py-2.5 px-3 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  Unggah Foto
                </button>
              </div>

              {!isEngineReady && !isModelLoading && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Engine SFace ONNX belum siap ({engineStatus.error || 'Model belum lolos verifikasi SHA-256'}). Pendaftaran diblokir sampai model tersedia.
                  </span>
                </div>
              )}

              {statusError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{statusError}</span>
                </div>
              )}
            </div>
          </div>

          {/* Samples & Commit Column */}
          <div className="lg:col-span-5 space-y-4 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Sampel Biometrik Tervalidasi ({samples.length}/3)
                </h4>
                {consistencyScore !== null && (
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-lg ${
                      consistencyScore >= BIOMETRIC_THRESHOLDS.enrollmentConsistency
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    Konsistensi: {(consistencyScore * 100).toFixed(1)}%
                  </span>
                )}
              </div>

              {existingTemplates.hasLegacyOnly && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300">
                  <strong>Migrasi Template Lama:</strong> Foto referensi lama akan tetap dicadangkan sampai Anda menyelesaikan registrasi SFace baru.
                </div>
              )}

              <div className="space-y-2.5">
                {[0, 1, 2].map((idx) => {
                  const s = samples[idx];
                  return (
                    <div
                      key={idx}
                      onClick={() => setActiveStepIdx(idx)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                        activeStepIdx === idx
                          ? 'border-sky-500 bg-sky-500/5'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                      }`}
                    >
                      <div className="w-12 h-14 rounded-lg overflow-hidden bg-slate-900 border border-slate-700 shrink-0 flex items-center justify-center">
                        {s ? (
                          <img
                            src={s.portraitDataUrl}
                            alt={s.poseTitle}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] font-bold text-slate-500">#{idx + 1}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                          {s ? s.poseTitle : ENROLLMENT_STEPS[idx].title}
                        </p>
                        {s ? (
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                            ✓ 128-d L2 Valid • Kualitas {s.qualityScore}%
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {idx < 2 ? 'Wajib direkam' : 'Direkomendasikan untuk stabilitas sudut'}
                          </p>
                        )}
                      </div>
                      {s && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleCommitEnrollment}
                disabled={samples.length < 2 || isCapturing}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                Simpan & Ikat Template Biometrik ke NIK
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSamples([]);
                    setActiveStepIdx(0);
                    setConsistencyScore(null);
                    setStatusError(null);
                  }}
                  className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Ulangi Sampel
                </button>

                {onDeleteBiometric && (employee.facePhoto || employee.faceEmbedding) && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteBiometric(employee);
                      stopCameraStream(stream);
                      onClose();
                    }}
                    className="py-2 px-3 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus Data Wajah
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
