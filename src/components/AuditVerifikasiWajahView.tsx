import React, { useState, useEffect, useRef } from 'react';
import { useApp } from './AppContext';
import { Employee, AttendanceStatus } from '../types';
import { useFaceDetector, extractDeepBiometricTemplate } from '../hooks/useFaceDetector';
import { biometricEngine } from '../lib/biometric/biometricEngine';
import { verifyFace1To1, getEmployeeSfaceTemplates } from '../lib/biometric/faceMatcher';
import {
  LivenessChallengeSession,
  LivenessVerificationResult,
  evaluateStaticImageSpoofSignals
} from '../lib/biometric/livenessDetector';
import { analyzeFaceRegionImageQuality } from '../lib/biometric/faceQuality';
import {
  acquireFrontCameraStream,
  bindStreamToVideoElement,
  stopCameraStream
} from '../lib/biometric/cameraManager';
import {
  BIOMETRIC_MODEL_VERSION,
  BIOMETRIC_THRESHOLDS,
  THRESHOLD_CALIBRATION_NOTICE,
} from '../lib/biometric/constants';
import { BIOMETRIC_PAD_DISCLOSURE } from '../lib/biometric/livenessDetector';
import { ThresholdCalibrationPanel } from './ThresholdCalibrationPanel';
import { 
  Camera, 
  Scan, 
  UserCheck, 
  ShieldAlert, 
  Sparkles, 
  CheckCircle2, 
  ArrowRight, 
  FileText, 
  RefreshCw, 
  AlertCircle, 
  ShieldCheck, 
  Upload, 
  Trash2,
  Calendar,
  Check,
  Printer
} from 'lucide-react';
import { formatIndonesianDate } from '../utils';

export default function AuditVerifikasiWajahView() {
  const {
    employees,
    speakText,
    companyProfile,
    logBiometricAudit,
    recordBiometricAttendance,
    attendance
  } = useApp();

  // State Management
  const [selectedNik, setSelectedNik] = useState<string>(() => employees[0]?.nik || '');
  const [sourceMode, setSourceMode] = useState<'upload' | 'camera'>('camera');
  const [uploadedPreview, setUploadedPreview] = useState<string>('');
  const [uploadedEmbeddingVec, setUploadedEmbeddingVec] = useState<Float32Array | null>(null);
  const [uploadedExtractError, setUploadedExtractError] = useState<string>('');
  const [uploadedSpoofNotice, setUploadedSpoofNotice] = useState<string>('');
  const [isExtractingUpload, setIsExtractingUpload] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedNik && employees.length > 0) {
      setSelectedNik(employees[0].nik);
    } else if (selectedNik && employees.length > 0 && !employees.some(e => e.nik === selectedNik)) {
      setSelectedNik(employees[0].nik);
    }
  }, [employees, selectedNik]);
  
  // Camera & Liveness state
  const [isCamActive, setIsCamActive] = useState<boolean>(false);
  const [camStream, setCamStream] = useState<MediaStream | null>(null);
  const [camError, setCamError] = useState<string>('');
  const [livenessResult, setLivenessResult] = useState<LivenessVerificationResult | null>(null);
  const livenessSessionRef = useRef<LivenessChallengeSession>(new LivenessChallengeSession());

  const [attendanceMode, setAttendanceMode] = useState<AttendanceStatus>('Hadir');
  const [checkMode, setCheckMode] = useState<'masuk' | 'pulang' | 'istirahat' | 'kembali'>('masuk');

  // Scanning animation state
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [verifyResult, setVerifyResult] = useState<{
    success: boolean;
    score: number;
    livenessScore: number;
    livenessPassed: boolean;
    message: string;
    timestamp: string;
    source: string;
    matchedEmployee?: Employee;
  } | null>(null);

  // Report status
  const [reportPublished, setReportPublished] = useState<boolean>(false);
  const [publishedRecord, setPublishedRecord] = useState<any | null>(null);

  // Drag and drop state
  const [dragActive, setDragActive] = useState<boolean>(false);

  // Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Audit sub-tab ('verify' = 1:1 Audit, 'calibration' = Threshold Dataset Calibration)
  const [auditTab, setAuditTab] = useState<'verify' | 'calibration'>('verify');

  // Active face detector for webcam mode
  const {
    faceDetected,
    faceCount,
    isModelLoading,
    lastBoundingBox,
    landmarks478,
    headPose,
    blendshapes,
    qualityReport,
    engineStatus,
    error: detectorError
  } = useFaceDetector(
    videoRef,
    auditTab === 'verify' && sourceMode === 'camera' && isCamActive && !isVerifying,
    'verify'
  );

  const isEngineReady =
    engineStatus.ready &&
    engineStatus.onnxReady &&
    engineStatus.checksumVerified &&
    engineStatus.tensorSpecVerified &&
    !engineStatus.error &&
    !detectorError;

  // Fetch active employee metadata
  const currentEmp = employees.find(e => e.nik === selectedNik) || employees[0];

  // Resolve reference photo & SFace readiness strictly from registered biometric database records
  const getReferenceData = (emp: Employee) => {
    const tpl = getEmployeeSfaceTemplates(emp);
    if (tpl.vectors.length > 0 && emp.facePhoto) {
      return {
        photo: emp.facePhoto,
        sfaceReady: true,
        needsReEnroll: false,
        sampleCount: tpl.vectors.length,
        source: `Database SFace 128-D (${tpl.vectors.length} sampel)`
      };
    }
    if (tpl.hasLegacyOnly) {
      return {
        photo: emp.facePhoto || '',
        sfaceReady: false,
        needsReEnroll: true,
        sampleCount: 0,
        source: 'Template Lama (Wajib Registrasi Ulang SFace)'
      };
    }
    return {
      photo: '',
      sfaceReady: false,
      needsReEnroll: false,
      sampleCount: 0,
      source: 'Belum Terdaftar'
    };
  };

  const refData = currentEmp
    ? getReferenceData(currentEmp)
    : { photo: '', sfaceReady: false, needsReEnroll: false, sampleCount: 0, source: 'Kosong' };

  // Handle active webcam toggles cleanly across mobile/desktop
  useEffect(() => {
    let isMounted = true;
    let activeStream: MediaStream | null = null;

    const startWebcam = async () => {
      if (sourceMode === 'camera' && isCamActive) {
        setCamError('');
        const res = await acquireFrontCameraStream();
        if (!isMounted) {
          stopCameraStream(res.stream);
          return;
        }
        if (res.success && res.stream) {
          activeStream = res.stream;
          setCamStream(res.stream);
          bindStreamToVideoElement(videoRef.current, res.stream);
          bindStreamToVideoElement(previewVideoRef.current, res.stream);
          livenessSessionRef.current.reset();
          setLivenessResult(null);
        } else {
          setIsCamActive(false);
          setCamError(res.errorMessage || 'Gagal mengakses kamera depan.');
        }
      }
    };

    startWebcam();

    return () => {
      isMounted = false;
      stopCameraStream(activeStream);
      setCamStream(null);
    };
  }, [sourceMode, isCamActive]);

  useEffect(() => {
    if (camStream) {
      if (videoRef.current) {
        bindStreamToVideoElement(videoRef.current, camStream);
      }
      if (previewVideoRef.current) {
        bindStreamToVideoElement(previewVideoRef.current, camStream);
      }
    }
  }, [camStream]);

  // Live PAD liveness challenge tracker when webcam is active
  useEffect(() => {
    if (sourceMode !== 'camera' || !isCamActive || isVerifying) return;
    if (!faceDetected || faceCount !== 1 || !landmarks478 || !qualityReport?.passed) return;

    const res = livenessSessionRef.current.processFrame({
      timestampMs: Date.now(),
      landmarks: landmarks478,
      headPose,
      blendshapes,
      meanLuma: qualityReport.metrics.meanLuma,
      overexposedRatio: qualityReport.metrics.overexposedRatio,
      contrastStd: qualityReport.metrics.contrastStd
    });
    setLivenessResult(res);
  }, [
    sourceMode,
    isCamActive,
    isVerifying,
    faceDetected,
    faceCount,
    landmarks478,
    headPose,
    blendshapes,
    qualityReport
  ]);

  // Handle scanning visual animation updates
  useEffect(() => {
    let animId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawGrid = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!isVerifying) return;

      // Draw futuristic face analysis tracking lines
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.25)';
      ctx.lineWidth = 1;

      // Vertical & horizontal grid
      const gridSpacing = 20;
      for (let x = 0; x < canvas.width; x += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += gridSpacing) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      // Draw horizontal scanning laser line
      const scanY = (progress / 100) * canvas.height;
      ctx.strokeStyle = 'rgba(14, 165, 233, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = 'rgba(14, 165, 233, 0.8)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(0, scanY);
      ctx.lineTo(canvas.width, scanY);
      ctx.stroke();

      // Reset shadows
      ctx.shadowBlur = 0;

      // Staggered box overlays at face landmarks
      ctx.fillStyle = 'rgba(14, 165, 233, 0.45)';
      const landmarks = [
        { x: 0.3, y: 0.35 }, { x: 0.7, y: 0.35 }, // eyes
        { x: 0.5, y: 0.55 },                     // nose
        { x: 0.4, y: 0.75 }, { x: 0.6, y: 0.75 }  // mouth corners
      ];

      landmarks.forEach((pt, i) => {
        // Draw blinker spots as we progress
        if (progress > i * 15) {
          const lX = pt.x * canvas.width;
          const lY = pt.y * canvas.height;
          ctx.beginPath();
          ctx.arc(lX, lY, 5, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#0ea5e9';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(lX, lY, 12, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      animId = requestAnimationFrame(drawGrid);
    };

    drawGrid();

    return () => cancelAnimationFrame(animId);
  }, [isVerifying, progress]);

  // Execute SFace 1:1 verification calculations (strictly fail-closed)
  const runVerificationCheck = () => {
    if (!isEngineReady) {
      setCamError(
        detectorError ||
          engineStatus.error ||
          'Engine SFace ONNX belum siap atau gagal verifikasi SHA-256 (fail-closed).'
      );
      return;
    }
    if (!currentEmp) {
      setCamError('Silakan pilih karyawan terlebih dahulu.');
      return;
    }

    if (!refData.sfaceReady) {
      setCamError(
        refData.needsReEnroll
          ? 'Template wajah karyawan ini masih format lama. Wajib registrasi ulang wajah SFace di Data Karyawan.'
          : 'Karyawan ini belum memiliki template biometrik SFace 128-D aktif!'
      );
      return;
    }

    if (sourceMode === 'camera') {
      if (!isCamActive || !videoRef.current) {
        setCamError('Aktifkan kamera browser terlebih dahulu.');
        return;
      }
      if (!livenessResult?.passed) {
        setCamError(
          livenessResult?.promptMessage ||
            'Selesaikan tantangan liveness (kedip / gerak kepala) di kamera sebelum verifikasi.'
        );
        return;
      }
    }

    setCamError('');
    setIsVerifying(true);
    setProgress(25);
    setVerifyResult(null);
    setReportPublished(false);
    void completeVerification();
  };

  const completeVerification = async () => {
    let similarityScore = 0;
    let isMatch = false;
    let livenessScore = 0;
    let livenessPassed = false;
    let message = '';
    let sourceUsed = '';
    let reasonCode = 'BELOW_THRESHOLD';

    if (!currentEmp || !refData.sfaceReady) {
      setIsVerifying(false);
      return;
    }

    if (sourceMode === 'upload') {
      setProgress(70);
      if (!uploadedPreview || !uploadedEmbeddingVec) {
        similarityScore = 0;
        isMatch = false;
        sourceUsed = 'Audit File Upload Statis (Gagal Ekstraksi Wajah)';
        message = uploadedExtractError || 'Wajah tidak dapat diekstrak dari foto yang diunggah.';
        reasonCode = 'EXTRACTION_FAILED';
      } else {
        const res1 = verifyFace1To1(uploadedEmbeddingVec, currentEmp);
        res1.auditEvents.forEach((evt) => {
          logBiometricAudit({
            action: 'VERIFY_1_TO_1',
            outcome: 'REJECTED',
            employeeId: evt.employeeId,
            nik: evt.nik,
            nama: evt.nama,
            reasonCode: evt.reasonCode,
            modelVersion: evt.metadataModelVersion || BIOMETRIC_MODEL_VERSION,
            message: evt.message,
          });
        });
        similarityScore = res1.similarity;
        isMatch = res1.matched;
        reasonCode = res1.reasonCode;
        sourceUsed = 'Audit File Foto Statis (SFace 128-D, Tanpa Active/Neural PAD)';
        message = res1.matched
          ? `${res1.message} Catatan: mode file upload tidak melalui liveness live sehingga tidak dapat menerbitkan log hadir otomatis.`
          : res1.message;
      }
    } else if (sourceMode === 'camera') {
      setProgress(55);
      if (!videoRef.current || !isCamActive) {
        setIsVerifying(false);
        return;
      }

      const extraction = await extractDeepBiometricTemplate(videoRef.current, {
        mode: 'verify',
        capturePortrait: true
      });
      setProgress(85);

      if (!extraction.success || !extraction.embedding) {
        similarityScore = 0;
        isMatch = false;
        reasonCode = 'EXTRACTION_FAILED';
        sourceUsed = 'Kamera Langsung SFace 128-D (Kualitas/Wajah Gagal)';
        message = extraction.error || 'Gagal mengekstrak embedding SFace dari kamera.';
      } else if (!livenessResult?.passed) {
        similarityScore = 0;
        isMatch = false;
        reasonCode = 'LIVENESS_FAILED';
        sourceUsed = 'Kamera Langsung SFace 128-D (Liveness PAD Gagal)';
        message = 'Verifikasi ditolak karena pemeriksaan liveness PAD belum lolos.';
      } else {
        livenessPassed = true;
        livenessScore = livenessResult.score;
        const res1 = verifyFace1To1(extraction.embedding, currentEmp);
        res1.auditEvents.forEach((evt) => {
          logBiometricAudit({
            action: 'VERIFY_1_TO_1',
            outcome: 'REJECTED',
            employeeId: evt.employeeId,
            nik: evt.nik,
            nama: evt.nama,
            reasonCode: evt.reasonCode,
            modelVersion: evt.metadataModelVersion || BIOMETRIC_MODEL_VERSION,
            message: evt.message,
          });
        });
        similarityScore = res1.similarity;
        isMatch = res1.matched;
        reasonCode = res1.reasonCode;
        sourceUsed = `Kamera Langsung ${BIOMETRIC_MODEL_VERSION} + Active Liveness (${livenessScore}%, PAD Heuristik)`;
        message = res1.message;
      }
    }

    setProgress(100);

    if (isMatch) {
      speakText(`Verifikasi audit cocok untuk ${currentEmp.nama}.`);
    } else {
      speakText('Audit verifikasi gagal. Wajah tidak cocok atau liveness ditolak.');
    }

    logBiometricAudit({
      action: 'VERIFY_1_TO_1',
      outcome: isMatch ? 'SUCCESS' : 'REJECTED',
      employeeId: currentEmp.id,
      nik: currentEmp.nik,
      nama: currentEmp.nama,
      reasonCode,
      similarityScore,
      livenessScore,
      livenessPassed,
      qualityScore: qualityReport?.score || 0,
      modelVersion: BIOMETRIC_MODEL_VERSION,
      message
    });

    setVerifyResult({
      success: isMatch,
      score: similarityScore,
      livenessScore,
      livenessPassed,
      message,
      timestamp: new Date().toLocaleTimeString('id-ID'),
      source: sourceUsed,
      matchedEmployee: isMatch ? currentEmp : undefined
    });

    setIsVerifying(false);
  };

  // Drag & drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      if (event.target && event.target.result) {
        const resultBase64 = event.target.result as string;
        setUploadedPreview(resultBase64);
        setUploadedEmbeddingVec(null);
        setUploadedExtractError('');
        setUploadedSpoofNotice('');
        setVerifyResult(null);
        setReportPublished(false);
        setIsExtractingUpload(true);

        try {
          const res = await biometricEngine.extractEmbeddingFromImageUrl(resultBase64, 'verify');
          if (!res.success || !res.embedding) {
            setUploadedExtractError(res.error || 'Wajah tidak terdeteksi pada file foto.');
          } else {
            setUploadedEmbeddingVec(res.embedding);
            // Analyze static image anti-spoof heuristics on uploaded image canvas
            const img = new Image();
            img.src = resultBase64;
            await new Promise<void>((resolve) => {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            });
            if (img.width > 0 && img.height > 0) {
              const c = document.createElement('canvas');
              c.width = img.width;
              c.height = img.height;
              const ctx = c.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0);
                const imgData = ctx.getImageData(0, 0, c.width, c.height);
                const roiMetrics = analyzeFaceRegionImageQuality(imgData.data, c.width, c.height, {
                  x: 0,
                  y: 0,
                  width: c.width,
                  height: c.height
                });
                const spoof = evaluateStaticImageSpoofSignals(roiMetrics);
                if (spoof.suspectedSpoof) {
                  setUploadedSpoofNotice(spoof.note);
                }
              }
            }
          }
        } catch (err: any) {
          setUploadedExtractError(err?.message || 'Gagal mengekstrak SFace dari file foto.');
        } finally {
          setIsExtractingUpload(false);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  // Publish / Save Attendance Report strictly only after live camera SFace + PAD Liveness pass
  const publishAttendanceReport = async () => {
    if (!verifyResult || !verifyResult.success || !verifyResult.livenessPassed || !currentEmp) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const localTimeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const fullTimestampStr = `${todayStr} ${localTimeStr}:00`;

    const existing = attendance.find(r => r.nik === currentEmp.nik && r.tanggal === todayStr);
    const isMasuk = checkMode === 'masuk';
    const isPulang = checkMode === 'pulang';
    const isIstirahat = checkMode === 'istirahat';
    const isKembali = checkMode === 'kembali';

    const recordPayload = {
      nik: currentEmp.nik,
      nama: currentEmp.nama,
      timestamp: fullTimestampStr,
      tanggal: todayStr,
      jamMasuk: isMasuk ? localTimeStr : existing?.jamMasuk || '',
      jamKeluar: isPulang ? localTimeStr : existing?.jamKeluar || '',
      jamIstirahat: isIstirahat ? localTimeStr : existing?.jamIstirahat || '',
      jamKembali: isKembali ? localTimeStr : existing?.jamKembali || '',
      jamKerja: existing?.jamKerja || 0,
      istirahat: existing?.istirahat || 0,
      totalJamKerja: existing?.totalJamKerja || 0,
      status: attendanceMode,
      lemburIstirahat: existing?.lemburIstirahat || 0,
      kategoriIjin: attendanceMode !== 'Hadir' ? 'Terverifikasi Biometrik' : '',
      keterangan: `Audit SFace Terverifikasi (${(verifyResult.score * 100).toFixed(1)}%, Liveness ${verifyResult.livenessScore}%).`,
      jamLembur: existing?.jamLembur || 0
    };

    const res = await recordBiometricAttendance({
      recordData: recordPayload,
      existingId: existing?.id,
      meta: {
        verificationMode: '1:1',
        similarityScore: verifyResult.score,
        livenessScore: verifyResult.livenessScore,
        livenessPassed: verifyResult.livenessPassed,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        employeeId: currentEmp.id
      }
    });

    setPublishedRecord({ ...recordPayload, id: res.transactionId });
    setReportPublished(true);
    speakText(`Laporan kehadiran diterbitkan untuk ${currentEmp.nama}.`);
  };

  return (
    <div className="space-y-6" id="biometric-audit-wrapper">
      
      {/* Title block */}
      <div className="bg-white dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-800/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-sky-500/10 dark:bg-sky-500/10 rounded-2xl flex items-center justify-center text-sky-500 shrink-0 border border-sky-500/20">
            <Scan className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h2 className="text-base font-black uppercase text-slate-800 dark:text-slate-100 tracking-wide">
              Pusat Audit Verifikasi Biometrik &amp; Kalibrasi Threshold
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              Audit kecocokan 1:1 SFace 128-D, pemantauan batasan PAD pasif/aktif, serta kalibrasi kurva ROC (FAR/FRR/EER) pada dataset internal berizin.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setAuditTab('verify')}
            className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all ${
              auditTab === 'verify'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            Audit 1:1 Wajah
          </button>
          <button
            type="button"
            onClick={() => setAuditTab('calibration')}
            className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all ${
              auditTab === 'calibration'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
            }`}
          >
            Kalibrasi Threshold Dataset
          </button>
        </div>
      </div>

      {!isEngineReady && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {isModelLoading || engineStatus.loading
              ? 'Memuat dan memverifikasi SHA-256 model SFace ONNX...'
              : `Engine SFace ONNX belum siap (${detectorError || engineStatus.error || 'Verifikasi model gagal'}). Audit & ekstraksi biometrik diblokir.`}
          </span>
        </div>
      )}

      {auditTab === 'calibration' ? (
        <ThresholdCalibrationPanel
          employees={employees}
          isEngineReady={isEngineReady}
          engineError={detectorError || engineStatus.error}
        />
      ) : (
        <div className="space-y-4">
          <div className="px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-4 gap-y-1">
            <span><strong>Baseline:</strong> {THRESHOLD_CALIBRATION_NOTICE}</span>
            <span><strong>PAD:</strong> {BIOMETRIC_PAD_DISCLOSURE.passiveLimitation}</span>
          </div>
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        
        {/* LEFT COMPONENT: CONFIGURATION & SOURCE INGESTION (cols-5) */}
        <div className="xl:col-span-5 space-y-6 flex flex-col">
          
          {/* STEP 1: CHOOSE TARGET EMPLOYEE */}
          <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <UserCheck className="w-4.5 h-4.5 text-sky-500" />
              1. Pilih Karyawan Audit
            </h3>
            
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-1">
                  Karyawan Terdaftar *
                </label>
                <select
                  value={selectedNik}
                  onChange={(e) => {
                    setSelectedNik(e.target.value);
                    setVerifyResult(null);
                    setReportPublished(false);
                  }}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2.5 rounded-xl text-xs font-bold text-slate-900 dark:text-white shadow-xs cursor-pointer"
                >
                  {employees.map((emp, idx) => (
                    <option key={`${emp.id || emp.nik}-${idx}`} value={emp.nik}>
                      [{emp.nik}] {emp.nama} - {emp.jabatan}
                    </option>
                  ))}
                </select>
              </div>

              {/* Reference Card Preview */}
              {currentEmp && (
                <div className="p-4 bg-slate-50 dark:bg-slate-950/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                  <div className="flex gap-3.5 items-center">
                    <div className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 shrink-0 flex items-center justify-center">
                      {refData.photo ? (
                        <img 
                          src={refData.photo} 
                          alt={currentEmp.nama} 
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="text-[9px] text-slate-500 text-center p-1 uppercase font-bold">Tanpa Foto</div>
                      )}
                    </div>
                    <div className="overflow-hidden">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-1.5 py-0.5 text-[8px] font-black bg-slate-800 text-white rounded-md tracking-wider">NIK: {currentEmp.nik}</span>
                        {refData.sfaceReady ? (
                          <span className="px-1.5 py-0.5 text-[8px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 rounded-md tracking-wider">SFACE 128-D AKTIF</span>
                        ) : refData.needsReEnroll ? (
                          <span className="px-1.5 py-0.5 text-[8px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 rounded-md tracking-wider">PERLU MIGRASI SFACE</span>
                        ) : (
                          <span className="px-1.5 py-0.5 text-[8px] font-black bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-md tracking-wider">POLA KOSONG</span>
                        )}
                      </div>
                      <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-200 mt-1 truncate">{currentEmp.nama}</h4>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold truncate mt-0.5">{currentEmp.jabatan} • {currentEmp.statusPekerjaan}</p>
                    </div>
                  </div>

                  <div className="text-[9px] text-slate-400 flex items-center gap-1 border-t border-slate-200 dark:border-slate-800 pt-2.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Sumber Referensi: <strong className="text-slate-600 dark:text-slate-300">{refData.source}</strong></span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* STEP 2: CHOOSE VERIFICATION SOURCE */}
          <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm space-y-4 flex-1">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Upload className="w-4.5 h-4.5 text-sky-500" />
              2. Sumber Foto Verifikasi
            </h3>

            {/* Source Mode Buttons */}
            <div className="grid grid-cols-2 gap-1.5 bg-slate-50 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
              {[
                { id: 'camera', label: 'Kamera Live', icon: Camera },
                { id: 'upload', label: 'Unggah File (Diagnostik)', icon: Upload }
              ].map(mode => {
                const isSelected = sourceMode === mode.id;
                const Icon = mode.icon;
                return (
                  <button
                    key={mode.id}
                    onClick={() => {
                      setSourceMode(mode.id as 'camera' | 'upload');
                      setVerifyResult(null);
                      setReportPublished(false);
                      setCamError('');
                      if (mode.id !== 'camera') {
                        setIsCamActive(false);
                      }
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      isSelected 
                        ? 'bg-sky-500 text-white shadow-sm' 
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB CONTENT: UPLOAD FILE */}
            {sourceMode === 'upload' && (
              <div className="space-y-3">
                <div 
                  onDragEnter={handleDrag}
                  onDragOver={handleDrag}
                  onDragLeave={handleDrag}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-5 text-center transition-all cursor-pointer flex flex-col items-center justify-center space-y-2 h-44 ${
                    dragActive 
                      ? 'border-sky-500 bg-sky-500/10' 
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 hover:bg-slate-100 dark:hover:bg-slate-950'
                  }`}
                >
                  <input 
                    ref={fileInputRef}
                    type="file" 
                    accept="image/*" 
                    onChange={handleFileChange}
                    className="hidden" 
                  />
                  {uploadedPreview ? (
                    <div className="relative w-full h-full flex items-center justify-center">
                      <img 
                        src={uploadedPreview} 
                        alt="Preview upload" 
                        className="max-h-36 max-w-full rounded-lg object-contain border border-slate-200 dark:border-slate-800"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setUploadedPreview('');
                          setUploadedEmbeddingVec(null);
                          setUploadedExtractError('');
                          setUploadedSpoofNotice('');
                          setVerifyResult(null);
                        }}
                        className="absolute -top-1 -right-1 bg-red-500 text-white p-1 rounded-full hover:bg-red-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="w-10 h-10 rounded-full bg-sky-500/10 text-sky-500 flex items-center justify-center">
                        <Upload className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-700 dark:text-slate-300">Tarik & Lepas Foto di Sini</p>
                        <p className="text-[10px] text-slate-400 mt-1">Ekstraksi SFace 128-D nyata untuk diagnostik kecocokan foto</p>
                      </div>
                    </>
                  )}
                </div>
                {isExtractingUpload && (
                  <p className="text-[10px] text-sky-500 font-bold text-center">Mengekstrak landmark & embedding SFace dari foto...</p>
                )}
                {uploadedExtractError && (
                  <p className="text-[10px] text-rose-500 font-bold text-center">{uploadedExtractError}</p>
                )}
                {uploadedSpoofNotice && (
                  <p className="text-[10px] text-amber-500 font-bold text-center">{uploadedSpoofNotice}</p>
                )}
              </div>
            )}

            {/* TAB CONTENT: WEBCAM LIVE */}
            {sourceMode === 'camera' && (
              <div className="space-y-4">
                {!isCamActive ? (
                  <button
                    onClick={() => {
                      setIsCamActive(true);
                      setCamError('');
                      setVerifyResult(null);
                      setReportPublished(false);
                    }}
                    className="w-full py-4 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex flex-col items-center justify-center gap-2 shadow-sm"
                  >
                    <Camera className="w-6 h-6 shrink-0 animate-bounce" />
                    <span>Aktifkan Kamera Browser</span>
                  </button>
                ) : (
                  <div className="relative aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                    <video
                      ref={videoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                    
                    {/* Live indicator overlay */}
                    <div className="absolute top-3 left-3 bg-red-500 text-white px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider flex items-center gap-1 z-10 animate-pulse">
                      <span className="w-1.5 h-1.5 bg-white rounded-full"></span>
                      <span>Kamera Live</span>
                    </div>

                    {faceDetected && lastBoundingBox && (
                      <div 
                        className="absolute border-2 border-dashed border-sky-400 rounded-lg animate-pulse"
                        style={{
                          left: `${lastBoundingBox.originX * 100}%`,
                          top: `${lastBoundingBox.originY * 100}%`,
                          width: `${lastBoundingBox.width * 100}%`,
                          height: `${lastBoundingBox.height * 100}%`,
                        }}
                      >
                        <span className="absolute -top-4 left-0 bg-sky-400 text-slate-950 text-[8px] font-black uppercase tracking-wider px-1 py-0.2 rounded shadow-sm">
                          SFACE + PAD
                        </span>
                      </div>
                    )}

                    {/* Guidance & Liveness HUD */}
                    <div className="absolute bottom-2 left-2 right-2 bg-slate-950/85 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-[10px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-bold ${qualityReport?.passed ? 'text-emerald-400' : 'text-amber-300'}`}>
                          {qualityReport?.guidanceMessage || 'Hadapkan 1 wajah ke kamera'}
                        </span>
                        {livenessResult && (
                          <span className={`font-black uppercase text-[9px] ${livenessResult.passed ? 'text-emerald-400' : 'text-indigo-300'}`}>
                            {livenessResult.passed ? `Liveness OK (${livenessResult.score}%)` : livenessResult.promptMessage}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {camError && (
                  <div className="p-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 rounded-lg text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{camError}</span>
                  </div>
                )}
                
                {isCamActive && (
                  <button
                    onClick={() => {
                      setIsCamActive(false);
                      setVerifyResult(null);
                      setLivenessResult(null);
                    }}
                    className="w-full py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-black uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                  >
                    Matikan Kamera
                  </button>
                )}
              </div>
            )}

            {/* RUN AUDIT BUTTON */}
            <div className="pt-2">
              <button
                onClick={runVerificationCheck}
                disabled={
                  isVerifying ||
                  isExtractingUpload ||
                  (sourceMode === 'upload' && !uploadedEmbeddingVec) ||
                  (sourceMode === 'camera' && (!isCamActive || !faceDetected))
                }
                className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-40 text-white py-3 px-4 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <Sparkles className={`w-4 h-4 ${isVerifying ? 'animate-spin' : ''}`} />
                {isVerifying ? `Menjalankan Verifikasi SFace... ${progress}%` : "Mulai Verifikasi Wajah"}
              </button>
            </div>

          </div>

        </div>

        {/* RIGHT COMPONENT: COMPARISON STAGE & REPORT ENGINE (cols-7) */}
        <div className="xl:col-span-7 space-y-6">
          
          {/* COMPARISON STAGE */}
          <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm space-y-5">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <RefreshCw className="w-4.5 h-4.5 text-sky-500" />
              Komparasi Pola Biometrik
            </h3>

            <div className="relative grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              
              {/* REFERENCE PHOTO */}
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest block text-center">
                  Foto Referensi Database
                </span>
                <div className="relative aspect-square w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center overflow-hidden">
                  {refData.photo ? (
                    <img 
                      src={refData.photo} 
                      alt="Reference Portrait" 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="p-4 text-center text-slate-500 uppercase text-[10px] font-black">
                      Belum Terdaftar
                    </div>
                  )}

                  {/* High Tech Reticle HUD */}
                  <div className="absolute inset-4 rounded-full border border-sky-500/10 pointer-events-none flex items-center justify-center">
                    <div className="w-6 h-6 border-t border-l border-sky-400 absolute top-0 left-0"></div>
                    <div className="w-6 h-6 border-t border-r border-sky-400 absolute top-0 right-0"></div>
                    <div className="w-6 h-6 border-b border-l border-sky-400 absolute bottom-0 left-0"></div>
                    <div className="w-6 h-6 border-b border-r border-sky-400 absolute bottom-0 right-0"></div>
                  </div>
                </div>
              </div>

              {/* ARROW (hidden on mobile) */}
              <div className="hidden md:flex absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-slate-950 border border-slate-800 items-center justify-center text-sky-400 shadow-lg">
                <ArrowRight className="w-5 h-5" />
              </div>

              {/* VERIFICATION PHOTO */}
              <div className="space-y-2">
                <span className="text-[10px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-widest block text-center">
                  Foto Uji Verifikasi
                </span>
                <div className="relative aspect-square w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center overflow-hidden">
                  
                  {sourceMode === 'upload' && uploadedPreview && (
                    <img 
                      src={uploadedPreview} 
                      alt="Upload Preview" 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  )}

                  {sourceMode === 'camera' && isCamActive && (
                    <video
                      ref={previewVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                  )}

                  {/* Empty fallback states */}
                  {sourceMode === 'upload' && !uploadedPreview && (
                    <div className="p-4 text-center text-slate-500 uppercase text-[10px] font-black">Unggah File Foto</div>
                  )}
                  {sourceMode === 'camera' && !isCamActive && (
                    <div className="p-4 text-center text-slate-500 uppercase text-[10px] font-black">Nyalakan Kamera</div>
                  )}

                  {/* Scanning Overlay (Canvas) */}
                  <canvas 
                    ref={canvasRef} 
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    width={240}
                    height={240}
                  />

                  {/* Reticle HUD */}
                  <div className="absolute inset-4 rounded-full border border-sky-500/10 pointer-events-none flex items-center justify-center">
                    <div className="w-6 h-6 border-t border-l border-sky-400 absolute top-0 left-0"></div>
                    <div className="w-6 h-6 border-t border-r border-sky-400 absolute top-0 right-0"></div>
                    <div className="w-6 h-6 border-b border-l border-sky-400 absolute bottom-0 left-0"></div>
                    <div className="w-6 h-6 border-b border-r border-sky-400 absolute bottom-0 right-0"></div>
                  </div>

                </div>
              </div>

            </div>
          </div>

          {/* VERIFICATION REPORT BOARD */}
          {verifyResult && (
            <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800/60 shadow-sm space-y-4 animate-fade-in" id="report-board">
              
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <FileText className="w-4.5 h-4.5 text-sky-500" />
                  Hasil Audit Kecocokan Wajah
                </h3>
                <span className="text-[10px] font-mono text-slate-400 font-bold uppercase">Audit Waktu: {verifyResult.timestamp}</span>
              </div>

              {/* Big Similarity Circular Indicator / Panel */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                
                <div className="md:col-span-4 flex flex-col items-center justify-center p-4 bg-slate-50 dark:bg-slate-950/40 rounded-xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Similarity Match</span>
                  <div className={`text-3xl font-black mt-1 font-mono tracking-tighter ${verifyResult.success ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {(verifyResult.score * 100).toFixed(1)}%
                  </div>
                  <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden mt-3">
                    <div 
                      className={`h-full rounded-full ${verifyResult.success ? 'bg-emerald-500' : 'bg-rose-500'}`} 
                      style={{ width: `${Math.min(100, Math.max(0, verifyResult.score * 100))}%` }} 
                    />
                  </div>
                  <span className="text-[8px] text-slate-400 mt-1.5 uppercase font-bold">
                    Threshold 1:1 SFace: {(BIOMETRIC_THRESHOLDS.verify1To1 * 100).toFixed(1)}%
                  </span>
                </div>

                <div className="md:col-span-8 space-y-3">
                  <div className="flex items-center gap-2">
                    {verifyResult.success ? (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verifikasi Cocok (MATCH)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-500/20 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Gagal Verifikasi (MISMATCH)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                    {verifyResult.message}
                  </p>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">
                    Source: <strong className="text-slate-600 dark:text-slate-300">{verifyResult.source}</strong>
                  </p>
                </div>

              </div>

              {/* REPORT GENERATION CONFIG / PUBLISH SECTION (Strictly requires Live PAD Liveness!) */}
              {verifyResult.success && verifyResult.livenessPassed && (
                <div className="mt-4 p-4 bg-brand-500/5 border border-brand-500/20 rounded-xl space-y-4 animate-fade-in" id="report-generator-config">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-brand-500" />
                    <h4 className="text-xs font-black text-brand-800 dark:text-brand-400 uppercase tracking-wide">
                      Pengaturan Laporan & Log Absensi Harian
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                        Status Presensi
                      </label>
                      <select
                        value={attendanceMode}
                        onChange={(e) => setAttendanceMode(e.target.value as AttendanceStatus)}
                        className="w-full p-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold"
                      >
                        <option value="Hadir">Hadir (Normal)</option>
                        <option value="Ijin">Ijin Terverifikasi</option>
                        <option value="Sakit">Sakit (Sakit Biometrik)</option>
                        <option value="Cuti">Cuti</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
                        Jenis Tap Terminal
                      </label>
                      <select
                        value={checkMode}
                        onChange={(e) => setCheckMode(e.target.value as any)}
                        className="w-full p-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-semibold"
                      >
                        <option value="masuk">Tap Masuk</option>
                        <option value="pulang">Tap Keluar</option>
                        <option value="istirahat">Tap Istirahat</option>
                        <option value="kembali">Tap Kembali</option>
                      </select>
                    </div>

                    <div className="flex items-end">
                      <button
                        onClick={publishAttendanceReport}
                        disabled={reportPublished}
                        className={`w-full py-2 px-3 rounded-lg text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                          reportPublished 
                            ? 'bg-emerald-600 text-white cursor-not-allowed' 
                            : 'bg-brand-600 hover:bg-brand-700 text-white'
                        }`}
                      >
                        {reportPublished ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Sukses Dilaporkan
                          </>
                        ) : (
                          <>
                            <FileText className="w-3.5 h-3.5" />
                            Terbitkan Laporan
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Official Receipt Paper style */}
                  {reportPublished && publishedRecord && (
                    <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-5 rounded-xl space-y-4 shadow-sm animate-fade-in font-mono text-[10px] text-slate-700 dark:text-slate-300 relative overflow-hidden" id="official-receipt">
                      
                      {/* Diagonal watermark overlay */}
                      <div className="absolute inset-0 flex items-center justify-center opacity-3 pointer-events-none rotate-12 select-none">
                        <span className="text-3xl font-black text-emerald-500 uppercase tracking-widest">VERIFIED BIOMETRIC</span>
                      </div>

                      {/* Header receipt */}
                      <div className="text-center space-y-1 pb-3 border-b border-dashed border-slate-200 dark:border-slate-800">
                        <h4 className="text-xs font-black uppercase tracking-wide">REKAP ABSENSI TERVERIFIKASI</h4>
                        <p className="text-[8px] text-slate-400">ID: {publishedRecord.id} • DOKUMEN DIGITAL SAH</p>
                      </div>

                      {/* Body details */}
                      <div className="space-y-1.5">
                        <div className="flex justify-between">
                          <span>NIK KARYAWAN:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{publishedRecord.nik}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>NAMA KARYAWAN:</span>
                          <span className="font-bold text-slate-900 dark:text-white truncate max-w-[150px]">{publishedRecord.nama}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>JABATAN:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{currentEmp.jabatan}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>HARI / TANGGAL:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{formatIndonesianDate(publishedRecord.tanggal)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>WAKTU TAP:</span>
                          <span className="font-bold text-slate-900 dark:text-white">{publishedRecord.timestamp.split(' ')[1]}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>JENIS TAP:</span>
                          <span className="font-bold text-slate-900 dark:text-white uppercase">{checkMode}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>AKURASI SFACE:</span>
                          <span className="font-bold text-emerald-500 font-black">{(verifyResult.score * 100).toFixed(1)}% (Liveness {verifyResult.livenessScore}%)</span>
                        </div>
                        <div className="flex justify-between">
                          <span>STATUS KEHADIRAN:</span>
                          <span className="font-bold bg-emerald-500/10 text-emerald-600 px-1.5 py-0.2 rounded font-black">{publishedRecord.status}</span>
                        </div>
                      </div>

                      {/* Footer receipt */}
                      <div className="text-center pt-3 border-t border-dashed border-slate-200 dark:border-slate-800 space-y-1 text-[8px] text-slate-400">
                        <p>PENCATATAN BERHASIL DISINKRONISASI</p>
                        <p>SISTEM BIOMETRIK {(companyProfile?.namaPerusahaan || 'SISTEM MANAJEMEN HRD').toUpperCase()}</p>
                      </div>

                      <div className="flex justify-center pt-2">
                        <button
                          onClick={() => window.print()}
                          className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-300 font-bold px-3 py-1 rounded border border-slate-200 dark:border-slate-700 transition-all font-sans"
                        >
                          <Printer className="w-3.5 h-3.5 shrink-0" />
                          Cetak Laporan Kehadiran
                        </button>
                      </div>

                    </div>
                  )}

                </div>
              )}

            </div>
          )}

        </div>

      </div>
        </div>
      )}

    </div>
  );
}
