import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useApp } from './AppContext';
import { AttendanceRecord, AttendanceStatus, Employee, WORK_ATTENDANCE_CATEGORIES } from '../types';
import { formatIndonesianDate, getIndonesianDayName } from '../utils';
import { useFaceDetector, extractDeepBiometricTemplate, analyzeFaceBiometrics } from '../hooks/useFaceDetector';
import AuditVerifikasiWajahView from './AuditVerifikasiWajahView';
import ImportAbsensiModal from './ImportAbsensiModal';
import ImportRekapAbsensiModal from './ImportRekapAbsensiModal';
import { FaceEnrollmentModal } from './FaceEnrollmentModal';
import {
  acquireFrontCameraStream,
  bindStreamToVideoElement,
  stopCameraStream
} from '../lib/biometric/cameraManager';
import { biometricEngine } from '../lib/biometric/biometricEngine';
import {
  identifyFace1ToN,
  verifyFace1To1,
  getEmployeeSfaceTemplates
} from '../lib/biometric/faceMatcher';
import {
  LivenessChallengeSession,
  LivenessVerificationResult
} from '../lib/biometric/livenessDetector';
import {
  BIOMETRIC_MODEL_VERSION,
  BIOMETRIC_THRESHOLDS,
  EMBEDDING_VERSION
} from '../lib/biometric/constants';
import { serializeEmbedding, cosineSimilarity } from '../lib/biometric/faceMath';
import { 
  Search, 
  Calendar, 
  Cpu, 
  Plus, 
  Edit, 
  Trash2, 
  Filter, 
  X, 
  AlertCircle, 
  Clock, 
  ChevronLeft, 
  ChevronRight,
  RefreshCw,
  FileText,
  ArrowUpDown,
  Camera,
  Scan,
  UserCheck,
  Volume2,
  ShieldAlert,
  ShieldCheck,
  VideoOff,
  Sparkles,
  CheckCircle2,
  FileSpreadsheet,
  Users,
  Zap,
  Building2,
  CheckCheck,
  Settings2,
  Check
} from 'lucide-react';

export default function AbsensiView() {
  const { 
    attendance, 
    employees, 
    addAttendanceRecord, 
    updateAttendanceRecord, 
    deleteAttendanceRecord, 
    tarikDataFingerprint,
    currentUser,
    updateEmployee,
    workSchedule,
    groups,
    departments,
    confirmDelete,
    recordBiometricAttendance,
    logBiometricAudit,
    pendingOfflineCount,
    isSyncingOffline,
    syncOfflineAttendanceNow
  } = useApp();

  // Sub-Tab State: 'logs' = Attendance Logs table, 'biometrics' = Face Recognition biometric center, 'audit_verifikasi' = Audit Verifikasi Wajah
  const [subTab, setSubTab] = useState<'logs' | 'biometrics' | 'audit_verifikasi'>('logs');

  // Biometric Attendance Scan States
  const [bioMode, setBioMode] = useState<'masuk' | 'pulang' | 'istirahat' | 'kembali'>('masuk');
  const [verifyMode, setVerifyMode] = useState<'1:N' | '1:1'>(() =>
    currentUser?.role === 'Karyawan' ? '1:1' : '1:N'
  );
  const [selectedTargetNik, setSelectedTargetNik] = useState<string>(() =>
    currentUser?.role === 'Karyawan' ? currentUser.username || '' : ''
  );
  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'success' | 'failed'>('idle');
  const [scannedEmp, setScannedEmp] = useState<any | null>(null);
  const [scanResultMsg, setScanResultMsg] = useState<string>('');
  const [lastMatchScore, setLastMatchScore] = useState<number | null>(null);
  const [lastLivenessScore, setLastLivenessScore] = useState<number | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number>(0);
  const [isWebcamActive, setIsWebcamActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<{ nik: string; nama: string; timestamp: number } | null>(null);
  const [cooldownTick, setCooldownTick] = useState<number>(0);
  const [livenessResult, setLivenessResult] = useState<LivenessVerificationResult | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  
  // Biometric Registration States
  const [selectedRegNik, setSelectedRegNik] = useState<string>('');
  const [regState, setRegState] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [regPhoto, setRegPhoto] = useState<string>('');
  const [regProgress, setRegProgress] = useState<number>(0);
  const [regErrorMsg, setRegErrorMsg] = useState<string | null>(null);
  const [enrollmentModalEmp, setEnrollmentModalEmp] = useState<Employee | null>(null);

  // Refs for media and canvas
  const scanVideoRef = useRef<HTMLVideoElement>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement>(null);
  const regVideoRef = useRef<HTMLVideoElement>(null);
  const regCanvasRef = useRef<HTMLCanvasElement>(null);

  const livenessSessionRef = useRef<LivenessChallengeSession>(new LivenessChallengeSession());
  const isProcessingScanRef = useRef<boolean>(false);

  const [scanStream, setScanStream] = useState<MediaStream | null>(null);
  const [regStream, setRegStream] = useState<MediaStream | null>(null);

  // Use real-time MediaPipe 478-landmark detector for camera scanner
  const {
    faceDetected: scanFaceDetected,
    faceCount: scanFaceCount,
    isModelLoading: isScanModelLoading,
    lastBoundingBox: scanBoundingBox,
    keypoints: scanKeypoints,
    landmarks478: scanLandmarks478,
    headPose: scanHeadPose,
    blendshapes: scanBlendshapes,
    qualityReport: scanQualityReport,
    engineStatus: scanEngineStatus,
    error: scanEngineError
  } = useFaceDetector(
    scanVideoRef,
    subTab === 'biometrics' && isWebcamActive && scanState === 'idle',
    'verify'
  );

  const isScanEngineReady =
    scanEngineStatus.ready &&
    scanEngineStatus.onnxReady &&
    scanEngineStatus.landmarkerReady &&
    scanEngineStatus.checksumVerified &&
    scanEngineStatus.tensorSpecVerified &&
    !scanEngineError;

  // Use real-time detector for quick camera registration
  const {
    faceDetected: regFaceDetected,
    faceCount: regFaceCount,
    qualityReport: regQualityReport,
    engineStatus: regEngineStatus,
    error: regEngineError
  } = useFaceDetector(
    regVideoRef,
    subTab === 'biometrics' && !!selectedRegNik && !!regStream,
    'enroll'
  );

  const isRegEngineReady =
    regEngineStatus.ready &&
    regEngineStatus.onnxReady &&
    regEngineStatus.checksumVerified &&
    regEngineStatus.tensorSpecVerified &&
    !regEngineError;

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Speech synthesizer helper with Indonesian locale preference
  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find(v => v.lang.toLowerCase().includes('id') || v.lang.toLowerCase().includes('indones'));
      if (idVoice) {
        utterance.voice = idVoice;
      }
      utterance.rate = 0.95;
      utterance.pitch = 1.05;
      window.speechSynthesis.speak(utterance);
    } else {
      console.warn("Speech Synthesis is not supported in this browser.");
    }
  };

  // Automated biometric canvas drawing
  const drawFaceMesh = (
    canvas: HTMLCanvasElement, 
    video: HTMLVideoElement | null, 
    isScanning: boolean,
    isSuccess: boolean,
    isFailed: boolean,
    employeeName?: string,
    boundingBox?: { originX: number; originY: number; width: number; height: number }
  ) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    let centerX = width / 2;
    let centerY = height / 2;
    let radius = Math.min(width, height) * 0.28;

    if (boundingBox && video) {
      centerX = (1 - (boundingBox.originX + boundingBox.width / 2)) * width;
      centerY = (boundingBox.originY + boundingBox.height / 2) * height;
      radius = Math.max(boundingBox.width * width, boundingBox.height * height) * 0.6;
    }

    // Outer Target Reticle (Dotted Circle)
    ctx.strokeStyle = isSuccess ? '#10b981' : isFailed ? '#ef4444' : '#0ea5e9';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 12]);
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Corners Brackets
    const boxSize = radius * 1.3;
    const left = centerX - boxSize;
    const right = centerX + boxSize;
    const top = centerY - boxSize;
    const bottom = centerY + boxSize;
    const lineLen = 16;

    ctx.strokeStyle = isSuccess ? '#10b981' : isFailed ? '#ef4444' : '#0ea5e9';
    ctx.lineWidth = 2.5;

    // Top-Left corner
    ctx.beginPath();
    ctx.moveTo(left, top + lineLen);
    ctx.lineTo(left, top);
    ctx.lineTo(left + lineLen, top);
    ctx.stroke();

    // Top-Right corner
    ctx.beginPath();
    ctx.moveTo(right, top + lineLen);
    ctx.lineTo(right, top);
    ctx.lineTo(right - lineLen, top);
    ctx.stroke();

    // Bottom-Left corner
    ctx.beginPath();
    ctx.moveTo(left, bottom - lineLen);
    ctx.lineTo(left, bottom);
    ctx.lineTo(left + lineLen, bottom);
    ctx.stroke();

    // Bottom-Right corner
    ctx.beginPath();
    ctx.moveTo(right, bottom - lineLen);
    ctx.lineTo(right, bottom);
    ctx.lineTo(right - lineLen, bottom);
    ctx.stroke();

    // Animated Sweep Line
    if (isScanning || (!isSuccess && !isFailed)) {
      const time = Date.now() * 0.0035;
      const scanY = centerY + Math.sin(time) * (boxSize - 6);
      
      const grad = ctx.createLinearGradient(left, scanY, right, scanY);
      grad.addColorStop(0, 'rgba(14, 165, 233, 0)');
      grad.addColorStop(0.5, isSuccess ? 'rgba(16, 185, 129, 0.7)' : isFailed ? 'rgba(239, 68, 68, 0.7)' : 'rgba(14, 165, 233, 0.7)');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(left + 5, scanY);
      ctx.lineTo(right - 5, scanY);
      ctx.stroke();
    }

    // Static facial mesh grid overlay
    const points: { x: number; y: number }[] = [
      { x: centerX - radius * 0.35, y: centerY - radius * 0.2 }, // left eye
      { x: centerX + radius * 0.35, y: centerY - radius * 0.2 }, // right eye
      { x: centerX - radius * 0.35, y: centerY - radius * 0.4 }, // left brow
      { x: centerX + radius * 0.35, y: centerY - radius * 0.4 }, // right brow
      { x: centerX, y: centerY - radius * 0.1 },                // nose bridge
      { x: centerX, y: centerY + radius * 0.1 },                // nose tip
      { x: centerX - radius * 0.55, y: centerY + radius * 0.1 }, // left cheek
      { x: centerX + radius * 0.55, y: centerY + radius * 0.1 }, // right cheek
      { x: centerX - radius * 0.22, y: centerY + radius * 0.35 },// mouth L
      { x: centerX + radius * 0.22, y: centerY + radius * 0.35 },// mouth R
      { x: centerX, y: centerY + radius * 0.3 },                // lip top
      { x: centerX, y: centerY + radius * 0.42 },               // lip bottom
      { x: centerX, y: centerY + radius * 0.65 },               // chin
      { x: centerX, y: centerY - radius * 0.62 }                // forehead
    ];

    ctx.strokeStyle = isSuccess ? 'rgba(16, 185, 129, 0.2)' : isFailed ? 'rgba(239, 68, 68, 0.2)' : 'rgba(14, 165, 233, 0.25)';
    ctx.lineWidth = 1;
    ctx.fillStyle = isSuccess ? '#10b981' : isFailed ? '#ef4444' : '#38bdf8';
    
    const seed = Date.now() * 0.04;
    const jitter = isScanning ? 4 : 1.2;
    const jitteredPoints = points.map((p, i) => {
      const jX = Math.sin(seed + i) * jitter;
      const jY = Math.cos(seed + i * 1.6) * jitter;
      return { x: p.x + jX, y: p.y + jY };
    });

    // Draw lines
    for (let i = 0; i < jitteredPoints.length; i++) {
      for (let j = i + 1; j < jitteredPoints.length; j++) {
        const dx = jitteredPoints[i].x - jitteredPoints[j].x;
        const dy = jitteredPoints[i].y - jitteredPoints[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < radius * 0.75) {
          ctx.beginPath();
          ctx.moveTo(jitteredPoints[i].x, jitteredPoints[i].y);
          ctx.lineTo(jitteredPoints[j].x, jitteredPoints[j].y);
          ctx.stroke();
        }
      }
    }

    // Draw nodes
    jitteredPoints.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Top-left text overlay
    ctx.fillStyle = isSuccess ? '#10b981' : isFailed ? '#ef4444' : '#38bdf8';
    ctx.font = 'bold 9px monospace';
    ctx.fillText(`MODEL: ${BIOMETRIC_MODEL_VERSION.toUpperCase()}`, 15, 25);
    ctx.fillText(`HARDWARE: ${video ? 'FRONT_CAMERA_ACTIVE' : 'CAMERA_OFFLINE'}`, 15, 36);
    ctx.fillText(`IDENT: ${isSuccess ? 'AUTHORIZED' : isFailed ? 'REJECTED_RETRY' : 'LIVENESS_&_EMBEDDING'}`, 15, 47);

    if (isSuccess && employeeName) {
      // Draw locking bounds
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.strokeRect(centerX - radius * 0.85, centerY - radius * 0.85, radius * 1.7, radius * 1.7);
      
      ctx.fillStyle = '#10b981';
      ctx.fillRect(centerX - radius * 0.85, centerY + radius * 0.85, radius * 1.7, 22);
      
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(employeeName.toUpperCase(), centerX, centerY + radius * 0.85 + 15);
      ctx.textAlign = 'left';
    }
  };

  // Setup scanner front camera feed cleanly across Android/iOS/Desktop
  useEffect(() => {
    let isMounted = true;
    let activeStream: MediaStream | null = null;
    
    const startScanCam = async () => {
      if (subTab === 'biometrics') {
        const res = await acquireFrontCameraStream();
        if (!isMounted) {
          stopCameraStream(res.stream);
          return;
        }
        if (res.success && res.stream) {
          activeStream = res.stream;
          setScanStream(res.stream);
          setIsWebcamActive(true);
          setCameraError(null);
          livenessSessionRef.current.reset();
          setLivenessResult(null);
        } else {
          setIsWebcamActive(false);
          setCameraError(res.errorMessage || 'Kamera tidak dapat diakses.');
        }
      }
    };

    startScanCam();

    return () => {
      isMounted = false;
      stopCameraStream(activeStream);
      setScanStream(null);
      setIsWebcamActive(false);
    };
  }, [subTab]);

  // Reactive binding of scanner stream to HTML5 Video element
  useEffect(() => {
    if (scanStream && scanVideoRef.current) {
      bindStreamToVideoElement(scanVideoRef.current, scanStream);
    }
  }, [scanStream, isWebcamActive]);

  // Reactive binding of registration stream to HTML5 Video element
  useEffect(() => {
    if (regStream && regVideoRef.current) {
      bindStreamToVideoElement(regVideoRef.current, regStream);
    }
  }, [regStream]);

  // Handle active scanner frame repainting
  useEffect(() => {
    let animId: number;
    
    const updateCanvas = () => {
      if (subTab === 'biometrics' && scanCanvasRef.current) {
        drawFaceMesh(
          scanCanvasRef.current,
          isWebcamActive ? scanVideoRef.current : null,
          scanState === 'scanning',
          scanState === 'success',
          scanState === 'failed',
          scannedEmp?.nama,
          scanBoundingBox || undefined
        );
      }
      animId = requestAnimationFrame(updateCanvas);
    };

    updateCanvas();
    return () => {
      cancelAnimationFrame(animId);
    };
  }, [subTab, scanState, scannedEmp, isWebcamActive, scanBoundingBox]);

  // Cooldown ticker to force re-renders for the live countdown timer
  useEffect(() => {
    if (!lastScanned) return;
    const interval = setInterval(() => {
      setCooldownTick(c => c + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [lastScanned]);

  // Automatic reset back to idle after failure countdown (never calls fake mock scanner)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (scanState === 'failed' && retryCountdown > 0) {
      timer = setTimeout(() => {
        setRetryCountdown(prev => prev - 1);
      }, 1000);
    } else if (scanState === 'failed' && retryCountdown === 0) {
      livenessSessionRef.current.reset();
      setLivenessResult(null);
      setScanState('idle');
    }
    return () => clearTimeout(timer);
  }, [scanState, retryCountdown]);

  const executeLiveBiometricMatch = async (livenessScore: number) => {
    if (!scanVideoRef.current || isProcessingScanRef.current) return;
    if (!isScanEngineReady) {
      setScanState('failed');
      setScanResultMsg(
        scanEngineError ||
          scanEngineStatus.error ||
          'Engine SFace ONNX belum siap atau gagal verifikasi integritas. Presensi diblokir.'
      );
      setRetryCountdown(3);
      return;
    }
    isProcessingScanRef.current = true;
    setScanState('scanning');

    try {
      const extraction = await extractDeepBiometricTemplate(scanVideoRef.current, {
        mode: 'verify',
        capturePortrait: true
      });

      if (!extraction.success || !extraction.embedding) {
        const msg = extraction.error || 'Kualitas wajah tidak memenuhi syarat verifikasi.';
        setScanState('failed');
        setScanResultMsg(msg);
        setRetryCountdown(3);
        logBiometricAudit({
          action: verifyMode === '1:1' ? 'VERIFY_1_TO_1' : 'IDENTIFY_1_TO_N',
          outcome: 'REJECTED',
          nik: verifyMode === '1:1' ? selectedTargetNik || 'UNKNOWN' : 'UNKNOWN',
          nama: 'Unidentified',
          reasonCode: 'EXTRACTION_FAILED',
          similarityScore: 0,
          livenessScore,
          livenessPassed: true,
          qualityScore: extraction.quality?.score || 0,
          modelVersion: BIOMETRIC_MODEL_VERSION,
          message: msg
        });
        return;
      }

      let matchedEmployee: Employee | null = null;
      let matchScore = 0;
      let rejectReason = '';
      let rejectCode = '';

      if (verifyMode === '1:1') {
        const targetEmp = employees.find(e => e.nik === selectedTargetNik);
        if (!targetEmp) {
          rejectReason = 'Pilih NIK/Karyawan terlebih dahulu untuk Verifikasi 1:1.';
          rejectCode = 'NO_TARGET_SELECTED';
        } else {
          const res1 = verifyFace1To1(extraction.embedding, targetEmp);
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
          matchScore = res1.similarity;
          if (res1.matched && res1.employee) {
            matchedEmployee = res1.employee;
          } else {
            rejectReason = res1.message;
            rejectCode = res1.reasonCode;
          }
        }
      } else {
        const resN = identifyFace1ToN(extraction.embedding, employees);
        resN.auditEvents
          .filter((evt) => evt.reasonCode !== 'LEGACY_TEMPLATE_DETECTED')
          .forEach((evt) => {
            logBiometricAudit({
              action: 'IDENTIFY_1_TO_N',
              outcome: 'REJECTED',
              employeeId: evt.employeeId,
              nik: evt.nik,
              nama: evt.nama,
              reasonCode: evt.reasonCode,
              modelVersion: evt.metadataModelVersion || BIOMETRIC_MODEL_VERSION,
              message: evt.message,
            });
          });
        matchScore = resN.top1Similarity;
        if (resN.matched && resN.employee) {
          matchedEmployee = resN.employee;
        } else {
          rejectReason = resN.message;
          rejectCode = resN.reasonCode;
        }
      }

      if (!matchedEmployee) {
        setLastMatchScore(matchScore);
        setLastLivenessScore(livenessScore);
        setScanState('failed');
        setScanResultMsg(rejectReason || 'Wajah tidak dikenali. Pemindaian ditolak.');
        speakText('Verifikasi wajah ditolak. Silakan pindai ulang.');
        setRetryCountdown(3);
        logBiometricAudit({
          action: verifyMode === '1:1' ? 'VERIFY_1_TO_1' : 'IDENTIFY_1_TO_N',
          outcome: 'REJECTED',
          nik: verifyMode === '1:1' ? selectedTargetNik || 'UNKNOWN' : 'UNKNOWN',
          nama: verifyMode === '1:1'
            ? employees.find(e => e.nik === selectedTargetNik)?.nama || 'Unknown'
            : 'Unknown',
          reasonCode: rejectCode || 'BELOW_THRESHOLD',
          similarityScore: matchScore,
          livenessScore,
          livenessPassed: true,
          qualityScore: extraction.quality?.score || 0,
          modelVersion: BIOMETRIC_MODEL_VERSION,
          message: rejectReason
        });
        return;
      }

      const todayStr = new Date().toISOString().split('T')[0];
      const rec = attendance.find(r => r.nik === matchedEmployee!.nik && r.tanggal === todayStr);
      const readableMode =
        bioMode === 'masuk' ? 'Masuk' : bioMode === 'pulang' ? 'Pulang' : bioMode === 'istirahat' ? 'Istirahat' : 'Kembali';

      let isDuplicate = false;
      if (rec) {
        if (bioMode === 'masuk' && rec.jamMasuk) isDuplicate = true;
        if (bioMode === 'pulang' && rec.jamKeluar) isDuplicate = true;
        if (bioMode === 'istirahat' && rec.jamIstirahat) isDuplicate = true;
        if (bioMode === 'kembali' && rec.jamKembali) isDuplicate = true;
      }

      if (isDuplicate) {
        setScanState('failed');
        setScanResultMsg(`Pencatatan Ditolak! ${matchedEmployee.nama} sudah melakukan presensi ${readableMode} hari ini.`);
        speakText(`Pencatatan ditolak. ${matchedEmployee.nama} sudah melakukan presensi ${readableMode} hari ini.`);
        setRetryCountdown(3);
        return;
      }

      if (lastScanned && lastScanned.nik === matchedEmployee.nik && (Date.now() - lastScanned.timestamp) < 15000) {
        setScanState('idle');
        livenessSessionRef.current.reset();
        return;
      }

      if (bioMode === 'istirahat' && (!rec || !rec.jamMasuk)) {
        setScanState('failed');
        setScanResultMsg(`Ditolak! ${matchedEmployee.nama} belum Absen Masuk.`);
        speakText(`Ditolak, ${matchedEmployee.nama} belum melakukan absen masuk.`);
        setRetryCountdown(3);
        return;
      } else if (bioMode === 'kembali') {
        if (!rec || !rec.jamMasuk) {
          setScanState('failed');
          setScanResultMsg(`Ditolak! ${matchedEmployee.nama} belum Absen Masuk.`);
          speakText(`Ditolak, ${matchedEmployee.nama} belum melakukan absen masuk.`);
          setRetryCountdown(3);
          return;
        }
        if (!rec.jamIstirahat) {
          setScanState('failed');
          setScanResultMsg(`Ditolak! ${matchedEmployee.nama} belum Absen Istirahat.`);
          speakText(`Ditolak, ${matchedEmployee.nama} belum melakukan absen istirahat.`);
          setRetryCountdown(3);
          return;
        }
      } else if (bioMode === 'pulang') {
        if (!rec || !rec.jamMasuk) {
          setScanState('failed');
          setScanResultMsg(`Ditolak! ${matchedEmployee.nama} belum Absen Masuk.`);
          speakText(`Ditolak, ${matchedEmployee.nama} belum melakukan absen masuk.`);
          setRetryCountdown(3);
          return;
        }
        if (rec.jamIstirahat && !rec.jamKembali) {
          setScanState('failed');
          setScanResultMsg(`Ditolak! ${matchedEmployee.nama} belum Absen Kembali.`);
          speakText(`Ditolak, ${matchedEmployee.nama} belum melakukan absen kembali.`);
          setRetryCountdown(3);
          return;
        }
      }

      setLastMatchScore(matchScore);
      setLastLivenessScore(livenessScore);
      setScanState('success');
      setScannedEmp(matchedEmployee);
      const persistRes = await persistBiometricAttendanceRecord(
        matchedEmployee,
        matchScore,
        livenessScore,
        true
      );
      setScanResultMsg(
        `Absensi Berhasil! ${matchedEmployee.nama} (NIK: ${matchedEmployee.nik}) • Skor SFace ${(matchScore * 100).toFixed(1)}% • ${persistRes.queuedOffline ? 'Disimpan ke Antrean Offline' : 'Tersinkron Cloud'}`
      );
      setLastScanned({
        nik: matchedEmployee.nik,
        nama: matchedEmployee.nama,
        timestamp: Date.now()
      });
      speakText(`Absen ${readableMode} Berhasil. ${matchedEmployee.nama}.`);

      logBiometricAudit({
        action: verifyMode === '1:1' ? 'VERIFY_1_TO_1' : 'IDENTIFY_1_TO_N',
        outcome: 'SUCCESS',
        employeeId: matchedEmployee.id,
        nik: matchedEmployee.nik,
        nama: matchedEmployee.nama,
        reasonCode: 'MATCH_CONFIRMED',
        similarityScore: matchScore,
        livenessScore,
        livenessPassed: true,
        qualityScore: extraction.quality?.score || 0,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        transactionId: persistRes.transactionId,
        message: `Absen ${readableMode} terverifikasi`
      });

      setTimeout(() => {
        livenessSessionRef.current.reset();
        setLivenessResult(null);
        setScanState('idle');
        setScannedEmp(null);
      }, 2400);
    } catch (err: any) {
      console.error('Biometric match error:', err);
      setScanState('failed');
      setScanResultMsg(err?.message || 'Gagal menjalankan verifikasi biometrik.');
      setRetryCountdown(3);
    } finally {
      isProcessingScanRef.current = false;
    }
  };

  // Real-time Face Liveness + Deep SFace Verification loop
  useEffect(() => {
    if (
      subTab !== 'biometrics' ||
      !isWebcamActive ||
      scanState !== 'idle' ||
      isProcessingScanRef.current ||
      !isScanEngineReady
    ) {
      return;
    }

    if (
      !scanFaceDetected ||
      scanFaceCount !== 1 ||
      !scanLandmarks478 ||
      !scanQualityReport ||
      !scanQualityReport.passed
    ) {
      return;
    }

    const liveRes = livenessSessionRef.current.processFrame({
      timestampMs: Date.now(),
      landmarks: scanLandmarks478,
      headPose: scanHeadPose,
      blendshapes: scanBlendshapes,
      meanLuma: scanQualityReport.metrics.meanLuma,
      overexposedRatio: scanQualityReport.metrics.overexposedRatio,
      contrastStd: scanQualityReport.metrics.contrastStd
    });
    setLivenessResult(liveRes);

    if (liveRes.status === 'failed') {
      setScanState('failed');
      setScanResultMsg(liveRes.failureReason || 'Pemeriksaan liveness PAD gagal. Ulangi pemindaian wajah nyata.');
      speakText('Pemeriksaan keaslian wajah gagal.');
      setRetryCountdown(3);
      logBiometricAudit({
        action: verifyMode === '1:1' ? 'VERIFY_1_TO_1' : 'IDENTIFY_1_TO_N',
        outcome: 'REJECTED',
        nik: verifyMode === '1:1' ? selectedTargetNik || 'UNKNOWN' : 'UNKNOWN',
        nama: 'Liveness Failed',
        reasonCode: 'LIVENESS_FAILED',
        similarityScore: 0,
        livenessScore: liveRes.score,
        livenessPassed: false,
        qualityScore: scanQualityReport.score,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        message: liveRes.failureReason || 'PAD liveness failed'
      });
      return;
    }

    if (liveRes.status === 'passed') {
      void executeLiveBiometricMatch(liveRes.score);
    }
  }, [
    scanFaceDetected,
    scanFaceCount,
    scanLandmarks478,
    scanHeadPose,
    scanBlendshapes,
    scanQualityReport,
    subTab,
    isWebcamActive,
    scanState,
    bioMode,
    verifyMode,
    selectedTargetNik,
    employees,
    attendance,
    lastScanned
  ]);

  // Helper to persist verified biometric attendance via offline-resilient transaction queue
  const persistBiometricAttendanceRecord = async (
    emp: Employee,
    similarityScore: number,
    livenessScore: number,
    livenessPassed: boolean
  ) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date();
    const currentHourMin = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const existing = attendance.find(rec => rec.nik === emp.nik && rec.tanggal === todayStr);

    let baseRecord: Omit<AttendanceRecord, 'id'> = existing
      ? {
          nik: existing.nik,
          nama: existing.nama,
          tanggal: existing.tanggal,
          timestamp: existing.timestamp,
          status: existing.status,
          jamMasuk: existing.jamMasuk || '',
          jamKeluar: existing.jamKeluar || '',
          jamIstirahat: existing.jamIstirahat || '',
          jamKembali: existing.jamKembali || '',
          jamKerja: existing.jamKerja || 0,
          istirahat: existing.istirahat || 0,
          totalJamKerja: existing.totalJamKerja || 0,
          lemburIstirahat: existing.lemburIstirahat || 0,
          kategoriIjin: existing.kategoriIjin || '',
          keterangan: existing.keterangan || 'Hadir via SFace Biometric Face Recognition',
          jamLembur: existing.jamLembur || 0
        }
      : {
          nik: emp.nik,
          nama: emp.nama,
          tanggal: todayStr,
          timestamp: `${todayStr} ${currentHourMin}:00`,
          status: 'Hadir',
          jamMasuk: '',
          jamKeluar: '',
          jamIstirahat: '',
          jamKembali: '',
          jamKerja: 0,
          istirahat: 0,
          totalJamKerja: 0,
          lemburIstirahat: 0,
          kategoriIjin: '',
          keterangan: `Hadir via SFace (${(similarityScore * 100).toFixed(1)}%)`,
          jamLembur: 0
        };

    if (bioMode === 'masuk') {
      baseRecord.jamMasuk = currentHourMin;
      baseRecord.timestamp = `${todayStr} ${currentHourMin}:00`;
    } else if (bioMode === 'pulang') {
      baseRecord.jamKeluar = currentHourMin;
    } else if (bioMode === 'istirahat') {
      baseRecord.jamIstirahat = currentHourMin;
    } else if (bioMode === 'kembali') {
      baseRecord.jamKembali = currentHourMin;
    }

    const jamMasuk = baseRecord.jamMasuk || '';
    const jamKeluar = baseRecord.jamKeluar || '';
    const jamIstirahat = baseRecord.jamIstirahat || '';
    const jamKembali = baseRecord.jamKembali || '';

    let breakMinutes = workSchedule?.durasiIstirahatMenit ?? 60;
    if (jamIstirahat && jamKembali) {
      const [istH, istM] = jamIstirahat.split(':').map(Number);
      const [kemH, kemM] = jamKembali.split(':').map(Number);
      const calcBreak = (kemH * 60 + kemM) - (istH * 60 + istM);
      if (calcBreak > 0) breakMinutes = calcBreak;
    }

    if (jamMasuk && jamKeluar) {
      const [inH, inM] = jamMasuk.split(':').map(Number);
      const [outH, outM] = jamKeluar.split(':').map(Number);
      const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
      const ist = Number((breakMinutes / 60).toFixed(2));
      const jk = Number(((totalMinutes - breakMinutes) / 60).toFixed(2));
      baseRecord.istirahat = ist > 0 ? ist : 0;
      baseRecord.jamKerja = jk > 0 ? jk : 0;
      baseRecord.totalJamKerja = baseRecord.jamKerja;
    }

    return recordBiometricAttendance({
      recordData: baseRecord,
      existingId: existing?.id,
      meta: {
        verificationMode: verifyMode,
        similarityScore,
        livenessScore,
        livenessPassed,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        employeeId: emp.id
      }
    });
  };

  // Manual trigger button: enforces real camera, single face, quality & active liveness (strictly fail-closed)
  const startScanning = async () => {
    if (scanState === 'scanning' || scanState === 'success' || isProcessingScanRef.current) return;

    if (!isScanEngineReady) {
      setScanState('failed');
      setScanResultMsg(
        scanEngineError ||
          scanEngineStatus.error ||
          'Engine SFace ONNX belum siap atau gagal verifikasi integritas file model. Presensi diblokir (fail-closed).'
      );
      setRetryCountdown(3);
      return;
    }

    if (!isWebcamActive || !scanVideoRef.current) {
      setScanState('failed');
      setScanResultMsg('Kamera depan belum aktif. Izinkan kamera browser terlebih dahulu.');
      setRetryCountdown(3);
      return;
    }

    if (!scanFaceDetected || scanFaceCount !== 1) {
      setScanState('failed');
      setScanResultMsg(
        scanFaceCount > 1
          ? 'Terdeteksi lebih dari satu wajah di kamera. Pastikan hanya 1 orang di frame.'
          : 'Wajah tidak terdeteksi di kamera. Posisikan wajah di tengah frame.'
      );
      setRetryCountdown(3);
      return;
    }

    if (!scanQualityReport?.passed) {
      setScanState('failed');
      setScanResultMsg(scanQualityReport?.guidanceMessage || 'Kualitas wajah belum memadai.');
      setRetryCountdown(3);
      return;
    }

    if (!livenessResult?.passed) {
      setScanState('failed');
      setScanResultMsg(
        livenessResult?.promptMessage || 'Selesaikan instruksi tantangan liveness (kedip / gerak kepala) terlebih dahulu.'
      );
      setRetryCountdown(2);
      return;
    }

    await executeLiveBiometricMatch(livenessResult.score);
  };

  // Start webcam feed specifically for Registration View
  const startRegCam = async () => {
    setRegErrorMsg(null);
    const res = await acquireFrontCameraStream();
    if (res.success && res.stream) {
      setRegStream(res.stream);
      setRegState('idle');
    } else {
      setRegErrorMsg(res.errorMessage || 'Gagal mengakses kamera pendaftaran.');
    }
  };

  // Stop registration webcam feed
  const stopRegCam = () => {
    stopCameraStream(regStream);
    setRegStream(null);
    setRegState('idle');
    setRegErrorMsg(null);
  };

  // Handle Direct Face Snapshot Registration using ONNX SFace 128-d (strictly fail-closed, NO random/Dicebear fallbacks)
  const handleRegisterFace = async () => {
    setRegErrorMsg(null);
    if (!isRegEngineReady) {
      setRegErrorMsg(
        regEngineError ||
          regEngineStatus.error ||
          'Engine SFace ONNX belum siap atau gagal verifikasi SHA-256. Pendaftaran wajah diblokir.'
      );
      return;
    }
    if (!selectedRegNik) {
      setRegErrorMsg('Pilih Karyawan yang ingin didaftarkan terlebih dahulu.');
      return;
    }

    const emp = employees.find(e => e.nik === selectedRegNik);
    if (!emp) return;

    if (!regStream || !regVideoRef.current) {
      setRegErrorMsg('Kamera belum aktif. Pastikan izin kamera aktif terlebih dahulu.');
      return;
    }

    if (!regFaceDetected || regFaceCount !== 1) {
      setRegErrorMsg(
        regFaceCount > 1
          ? 'Terdeteksi lebih dari 1 wajah. Pastikan hanya wajah karyawan bersangkutan di kamera.'
          : 'Wajah tidak terdeteksi. Posisikan wajah tepat di tengah frame.'
      );
      return;
    }

    setRegState('scanning');
    setRegProgress(35);

    try {
      const extraction = await extractDeepBiometricTemplate(regVideoRef.current, {
        mode: 'enroll',
        capturePortrait: true
      });
      setRegProgress(80);

      if (!extraction.success || !extraction.embedding || !extraction.portraitDataUrl) {
        const msg = extraction.error || 'Ekstraksi template biometrik gagal. Perbaiki pencahayaan & posisi wajah.';
        setRegErrorMsg(msg);
        setRegState('idle');
        setRegProgress(0);
        return;
      }

      // Cross-NIK duplicate face blocking
      let duplicateOwner: Employee | null = null;
      let duplicateSim = 0;
      for (const other of employees) {
        if (other.nik === emp.nik) continue;
        const tpl = getEmployeeSfaceTemplates(other);
        for (const v of tpl.vectors) {
          const sim = cosineSimilarity(extraction.embedding, v);
          if (sim >= BIOMETRIC_THRESHOLDS.duplicateFaceReject && sim > duplicateSim) {
            duplicateSim = sim;
            duplicateOwner = other;
          }
        }
      }

      if (duplicateOwner) {
        const msg = `Ditolak! Wajah ini terdeteksi cocok (${(duplicateSim * 100).toFixed(1)}%) dengan karyawan lain: ${duplicateOwner.nama} (NIK: ${duplicateOwner.nik}).`;
        setRegErrorMsg(msg);
        speakText('Pendaftaran dibatalkan. Wajah sudah terdaftar pada NIK lain.');
        setRegState('idle');
        setRegProgress(0);
        return;
      }

      const serialized = serializeEmbedding(extraction.embedding);
      const nowIso = new Date().toISOString();
      const updatedEmp: Employee = {
        ...emp,
        legacyFacePhotoBackup:
          emp.legacyFacePhotoBackup ||
          (emp.biometricMetadata?.modelVersion !== BIOMETRIC_MODEL_VERSION ? emp.facePhoto : undefined),
        legacyFaceEmbeddingBackup:
          emp.legacyFaceEmbeddingBackup ||
          (emp.biometricMetadata?.modelVersion !== BIOMETRIC_MODEL_VERSION ? emp.faceEmbedding : undefined),
        facePhoto: extraction.portraitDataUrl,
        faceEmbedding: serialized,
        faceSamples: [
          {
            id: `sample-${Date.now()}`,
            poseLabel: 'front',
            embedding: serialized,
            qualityScore: extraction.quality?.score || 85,
            capturedAt: nowIso,
            modelVersion: BIOMETRIC_MODEL_VERSION
          }
        ],
        biometricMetadata: {
          employeeId: emp.id,
          nik: emp.nik,
          modelVersion: BIOMETRIC_MODEL_VERSION,
          embeddingVersion: EMBEDDING_VERSION,
          embeddingDimension: 128,
          enrolledAt: nowIso,
          qualityScore: extraction.quality?.score || 85,
          sampleCount: 1,
          consistencyScore: 1,
          biometricStatus: 'active'
        }
      };

      updateEmployee(updatedEmp);
      logBiometricAudit({
        action: 'ENROLL',
        outcome: 'SUCCESS',
        employeeId: emp.id,
        nik: emp.nik,
        nama: emp.nama,
        reasonCode: 'ENROLL_SINGLE_SAVED',
        similarityScore: 1,
        livenessScore: 100,
        livenessPassed: true,
        qualityScore: extraction.quality?.score || 85,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        message: 'Registrasi cepat SFace 128-d tersimpan.'
      });

      setRegProgress(100);
      setRegPhoto(extraction.portraitDataUrl);
      setRegState('done');
      speakText(`Registrasi Wajah Berhasil untuk ${emp.nama}`);

      setTimeout(() => {
        setRegState('idle');
        setRegProgress(0);
        setSelectedRegNik('');
        stopRegCam();
      }, 2000);
    } catch (err: any) {
      setRegErrorMsg(err?.message || 'Gagal mendaftarkan template biometrik.');
      setRegState('idle');
      setRegProgress(0);
    }
  };

  // Sync state to local storage when registration window is open and canvas renders
  useEffect(() => {
    let animId: number;
    const updateRegCanvas = () => {
      if (regCanvasRef.current) {
        const canvas = regCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const width = canvas.width;
          const height = canvas.height;
          ctx.clearRect(0, 0, width, height);
          
          const centerX = width / 2;
          const centerY = height / 2;
          const radius = Math.min(width, height) * 0.35;

          ctx.strokeStyle = regState === 'done' ? '#10b981' : '#f59e0b';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 10]);
          ctx.beginPath();
          ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          if (regState === 'scanning') {
            const angle = (regProgress / 100) * Math.PI * 2;
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(centerX, centerY, radius, -Math.PI/2, -Math.PI/2 + angle);
            ctx.stroke();

            ctx.fillStyle = '#10b981';
            ctx.font = 'bold 12px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${regProgress}%`, centerX, centerY + 5);
          } else if (regState === 'done') {
            ctx.fillStyle = '#10b981';
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`SUCCESS`, centerX, centerY + 5);
          } else {
            ctx.fillStyle = '#f59e0b';
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`CAPTURE`, centerX, centerY + 5);
          }
          ctx.textAlign = 'left';
        }
      }
      animId = requestAnimationFrame(updateRegCanvas);
    };

    updateRegCanvas();
    return () => cancelAnimationFrame(animId);
  }, [regState, regProgress]);

  // Fingerprint Scanner API Sandbox State
  const [isApiSandboxOpen, setIsApiSandboxOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{id: string, name: string, date: string} | null>(null);

  const [apiPayload, setApiPayload] = useState<string>('[]');
  const [apiResponse, setApiResponse] = useState<{ status: number; message: string; data?: any } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleSyncFingerprintAPI = () => {
    setIsSyncing(true);
    setApiResponse(null);

    setTimeout(() => {
      try {
        const parsed = JSON.parse(apiPayload);
        if (!Array.isArray(parsed)) {
          throw new Error("Payload API harus berupa sebuah Array JSON berisi objek log kehadiran.");
        }
        if (parsed.length === 0) {
          setApiResponse({
            status: 400,
            message: 'Payload JSON masih kosong ([]). Masukkan data log kehadiran aktual dari mesin fingerprint sebelum melakukan sinkronisasi.'
          });
          setIsSyncing(false);
          return;
        }

        let successCount = 0;
        let errors: string[] = [];

        parsed.forEach((item: any, idx: number) => {
          if (!item.nik) {
            errors.push(`Item #${idx + 1}: Atribut 'nik' wajib diisi.`);
            return;
          }
          if (!item.tanggal) {
            errors.push(`Item #${idx + 1} (NIK: ${item.nik}): Atribut 'tanggal' wajib diisi.`);
            return;
          }

          const emp = employees.find(e => e.nik === item.nik);
          if (!emp) {
            errors.push(`Item #${idx + 1} (NIK: ${item.nik}): Karyawan dengan NIK tersebut tidak terdaftar.`);
            return;
          }

          const status = item.status || 'Hadir';
          let jamMasuk = item.jamMasuk || '';
          let jamKeluar = item.jamKeluar || '';
          let jamIstirahat = item.jamIstirahat || '';
          let jamKembali = item.jamKembali || '';
          let jamLembur = Number(item.jamLembur) || 0;
          let jamKerja = 0;
          let istirahat = 0;
          let totalJamKerja = 0;

          if (status === 'Hadir') {
            if (!jamMasuk || !jamKeluar) {
              errors.push(`Item #${idx + 1} (NIK: ${item.nik}): 'jamMasuk' dan 'jamKeluar' wajib diisi jika status Hadir.`);
              return;
            }
            const [inH, inM] = jamMasuk.split(':').map(Number);
            const [outH, outM] = jamKeluar.split(':').map(Number);
            const [istH, istM] = (jamIstirahat || '12:00').split(':').map(Number);
            const [kemH, kemM] = (jamKembali || '13:00').split(':').map(Number);

            const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
            const breakMinutes = (kemH * 60 + kemM) - (istH * 60 + istM);

            istirahat = Number((breakMinutes / 60).toFixed(2));
            jamKerja = Number(((totalMinutes - breakMinutes) / 60).toFixed(2));
            totalJamKerja = Number((jamKerja + jamLembur).toFixed(2));
          }

          const existing = attendance.find(rec => rec.nik === item.nik && rec.tanggal === item.tanggal);

          const recordData: Omit<AttendanceRecord, 'id'> = {
            nik: item.nik,
            nama: emp.nama,
            timestamp: `${item.tanggal} ${jamMasuk || '00:00'}:00`,
            tanggal: item.tanggal,
            jamMasuk,
            jamKeluar,
            jamIstirahat,
            jamKembali,
            jamKerja,
            istirahat,
            totalJamKerja,
            status,
            lemburIstirahat: item.lemburIstirahat || 0,
            kategoriIjin: item.kategoriIjin || '',
            keterangan: item.keterangan || (status === 'Hadir' ? 'Hadir via Fingerprint Scanner API' : ''),
            jamLembur,
          };

          if (existing) {
            updateAttendanceRecord({
              ...recordData,
              id: existing.id
            });
          } else {
            addAttendanceRecord(recordData);
          }
          successCount++;
        });

        if (errors.length > 0) {
          setApiResponse({
            status: 207,
            message: `Multi-Status: Berhasil memproses ${successCount} baris data, namun terdapat ${errors.length} kesalahan.`,
            data: { errors }
          });
        } else {
          setApiResponse({
            status: 200,
            message: `Success: Berhasil menyinkronkan ${successCount} data absensi langsung dari Mesin Fingerprint Scanner API.`,
            data: { processed: successCount }
          });
        }
      } catch (err: any) {
        setApiResponse({
          status: 400,
          message: `Bad Request: Format JSON tidak valid! Error: ${err.message}`
        });
      } finally {
        setIsSyncing(false);
      }
    }, 1200);
  };

  // Search, Filter, Sort and Pagination State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [departmentFilter, setDepartmentFilter] = useState('ALL');
  const [quickSuccessMsg, setQuickSuccessMsg] = useState<string | null>(null);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [sortBy, setSortBy] = useState<'tanggal' | 'nik'>('tanggal');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  // Employee mapping and Available Groups & Departments
  const employeeMap = useMemo(() => {
    const map = new Map<string, typeof employees[0]>();
    employees.forEach(emp => map.set(emp.nik, emp));
    return map;
  }, [employees]);

  const availableGroups = useMemo(() => {
    const grpSet = new Set<string>();
    (groups || []).forEach(g => { if (g && g.trim()) grpSet.add(g.trim()); });
    employees.forEach(e => { if (e.grup && e.grup.trim()) grpSet.add(e.grup.trim()); });
    return Array.from(grpSet).sort();
  }, [groups, employees]);

  const availableDepartments = useMemo(() => {
    const deptSet = new Set<string>();
    (departments || []).forEach(d => { if (d && d.trim()) deptSet.add(d.trim()); });
    employees.forEach(e => { if (e.departemen && e.departemen.trim()) deptSet.add(e.departemen.trim()); });
    return Array.from(deptSet).sort();
  }, [departments, employees]);

  // Absen Cepat Hadir 1-Click Action
  const handleQuickHadir = (rec: AttendanceRecord) => {
    const stdMasuk = workSchedule?.jamMasukStandard || '08:00';
    const stdKeluar = workSchedule?.jamPulangStandard || '17:00';
    const stdIstirahat = '12:00';
    const stdKembali = '13:00';

    const [inH, inM] = stdMasuk.split(':').map(Number);
    const [outH, outM] = stdKeluar.split(':').map(Number);
    const [istH, istM] = stdIstirahat.split(':').map(Number);
    const [kemH, kemM] = stdKembali.split(':').map(Number);

    const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
    const breakMinutes = (kemH * 60 + kemM) - (istH * 60 + istM);
    
    const istirahat = Number((breakMinutes / 60).toFixed(2));
    const jamKerja = Number(((totalMinutes - breakMinutes) / 60).toFixed(2));
    const totalJamKerja = jamKerja;

    const targetDate = rec.tanggal;
    const emp = employeeMap.get(rec.nik);
    const employeeName = emp?.nama || rec.nama;

    if (rec.isVirtual) {
      addAttendanceRecord({
        id: `rec-quick-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        nik: rec.nik,
        nama: employeeName,
        tanggal: targetDate,
        timestamp: `${targetDate} ${stdMasuk}:00`,
        status: 'Hadir',
        jamMasuk: stdMasuk,
        jamKeluar: stdKeluar,
        jamIstirahat: stdIstirahat,
        jamKembali: stdKembali,
        jamKerja: jamKerja > 0 ? jamKerja : 8,
        istirahat: istirahat > 0 ? istirahat : 1,
        totalJamKerja: totalJamKerja > 0 ? totalJamKerja : 8,
        lemburIstirahat: 0,
        jamLembur: 0,
        kategoriIjin: '',
        keterangan: 'Absen Cepat Hadir (08:00 - 17:00)'
      });
    } else {
      updateAttendanceRecord({
        ...rec,
        status: 'Hadir',
        jamMasuk: rec.jamMasuk || stdMasuk,
        jamKeluar: rec.jamKeluar || stdKeluar,
        jamIstirahat: rec.jamIstirahat || stdIstirahat,
        jamKembali: rec.jamKembali || stdKembali,
        jamKerja: rec.jamKerja > 0 ? rec.jamKerja : (jamKerja > 0 ? jamKerja : 8),
        istirahat: rec.istirahat > 0 ? rec.istirahat : (istirahat > 0 ? istirahat : 1),
        totalJamKerja: (rec.jamKerja > 0 ? rec.jamKerja : (jamKerja > 0 ? jamKerja : 8)) + (rec.jamLembur || 0),
        isVirtual: false,
        kategoriIjin: '',
        keterangan: rec.keterangan && !rec.keterangan.includes('Alpha') && !rec.keterangan.includes('Belum') 
          ? rec.keterangan 
          : 'Absen Cepat Hadir (08:00 - 17:00)'
      });
    }

    speakText(`Presensi Hadir berhasil dicatat untuk ${employeeName}`);
    setQuickSuccessMsg(`Presensi Hadir (${stdMasuk} - ${stdKeluar}) berhasil dicatat untuk ${employeeName}`);
    setTimeout(() => setQuickSuccessMsg(null), 3500);
  };

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isImportRekapOpen, setIsImportRekapOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    nik: '',
    tanggal: '',
    status: 'Hadir' as AttendanceStatus,
    jamMasuk: '08:00',
    jamKeluar: '17:00',
    jamIstirahat: '12:00',
    jamKembali: '13:00',
    jamLembur: 0,
    lemburIstirahat: 0,
    kategoriIjin: '',
    keterangan: ''
  });

  // Batch Manual Attendance Configuration
  const [batchSettings, setBatchSettings] = useState({
    jamMasuk: '08:00',
    jamKeluar: '17:00',
    jamIstirahat: '12:00',
    jamKembali: '13:00',
    jamLembur: 0,
    lemburIstirahat: 0,
    targetScope: 'all_filtered' as 'all_filtered' | 'only_not_hadir',
    keterangan: 'Absen Manual Massal (Semua Hadir)'
  });

  const [formError, setFormError] = useState('');

  // Handle Search, Filter and Sort
  const filteredAttendance = useMemo(() => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    const d = new Date();
    const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const todayDate = new Date(todayStr);

    let combinedRecords = [...attendance];

    // Determine which dates to check for missing employee records
    const datesToCheck = new Set<string>();

    // 1. Always check today's date if it is within the filter range
    if (todayDate >= start && todayDate <= end) {
      datesToCheck.add(todayStr);
    }

    // 2. If it's a single day filter, check that specific day too
    if (startDate === endDate) {
      datesToCheck.add(startDate);
    }

    // For each date to check, see if employees have a record. If not, synthesize a virtual Alpha record.
    datesToCheck.forEach(checkDate => {
      employees.forEach(emp => {
        const hasRecord = combinedRecords.some(rec => rec.nik === emp.nik && rec.tanggal === checkDate);
        if (!hasRecord) {
          combinedRecords.push({
            id: `virtual-alpha-${emp.id || emp.nik}-${checkDate}`,
            nik: emp.nik,
            nama: emp.nama,
            timestamp: `${checkDate} 00:00:00`,
            tanggal: checkDate,
            jamMasuk: '',
            jamKeluar: '',
            jamIstirahat: '',
            jamKembali: '',
            jamKerja: 0,
            istirahat: 0,
            totalJamKerja: 0,
            status: 'Alpha',
            lemburIstirahat: 0,
            kategoriIjin: '',
            keterangan: 'Belum absensi masuk (Otomatis Tidak Hadir / Alpha)',
            jamLembur: 0,
            isVirtual: true
          });
        }
      });
    });

    // Deduplicate records by ID to ensure unique keys in rendering
    const seenIds = new Set<string>();
    const deduplicatedRecords = combinedRecords.filter(rec => {
      if (!rec.id || seenIds.has(rec.id)) return false;
      seenIds.add(rec.id);
      return true;
    });

    return deduplicatedRecords
      .filter(rec => {
        const matchesSearch = rec.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              rec.nik.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || 
                              rec.status === statusFilter ||
                              (statusFilter === 'Ijin' && (rec.status === 'Ijin' || rec.status === 'Setengah Hari')) ||
                              (statusFilter === 'Ijin Lelayu' && (rec.status === 'Ijin Lelayu' || rec.kategoriIjin?.toLowerCase().includes('lelayu'))) ||
                              (statusFilter === 'Ijin Kepentingan Keluarga' && (rec.status === 'Ijin Kepentingan Keluarga' || rec.kategoriIjin?.toLowerCase().includes('keluarga') || rec.kategoriIjin?.toLowerCase().includes('kepentingan'))) ||
                              (statusFilter === 'Ijin Sakit (Surat Dokter)' && (rec.status === 'Ijin Sakit (Surat Dokter)' || rec.status === 'Sakit' || rec.kategoriIjin?.toLowerCase().includes('dokter')));
        
        const emp = employeeMap.get(rec.nik);
        const empGroup = emp?.grup || '';
        const empDept = emp?.departemen || '';
        const matchesGroup = groupFilter === 'ALL' || empGroup === groupFilter;
        const matchesDepartment = departmentFilter === 'ALL' || empDept === departmentFilter;

        const recDate = new Date(rec.tanggal);
        const matchesDate = recDate >= start && recDate <= end;
        
        return matchesSearch && matchesStatus && matchesGroup && matchesDepartment && matchesDate;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'tanggal') {
          comparison = new Date(a.tanggal).getTime() - new Date(b.tanggal).getTime();
        } else if (sortBy === 'nik') {
          comparison = a.nik.localeCompare(b.nik);
        }
        return sortOrder === 'desc' ? -comparison : comparison;
      });
  }, [attendance, employees, searchTerm, statusFilter, groupFilter, departmentFilter, startDate, endDate, sortBy, sortOrder, employeeMap]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredAttendance.length / itemsPerPage) || 1;
  const paginatedAttendance = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredAttendance.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredAttendance, currentPage]);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handleSort = (field: 'tanggal' | 'nik') => {
    if (sortBy === field) {
      setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc');
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
    setCurrentPage(1);
  };

  // Open modals
  const openAddModal = () => {
    if (employees.length === 0) {
      alert('Tambahkan karyawan terlebih dahulu sebelum membuat data absensi!');
      return;
    }
    setFormData({
      nik: employees[0].nik,
      tanggal: new Date().toISOString().split('T')[0],
      status: 'Hadir',
      jamMasuk: workSchedule?.jamMasukStandard || '08:00',
      jamKeluar: workSchedule?.jamPulangStandard || '17:00',
      jamIstirahat: '12:00',
      jamKembali: '13:00',
      jamLembur: 0,
      lemburIstirahat: 0,
      kategoriIjin: '',
      keterangan: ''
    });
    setFormError('');
    setIsAddOpen(true);
  };

  const openEditModal = (rec: AttendanceRecord) => {
    setSelectedRecord(rec);
    setFormData({
      nik: rec.nik,
      tanggal: rec.tanggal,
      status: rec.status,
      jamMasuk: rec.jamMasuk || workSchedule?.jamMasukStandard || '08:00',
      jamKeluar: rec.jamKeluar || workSchedule?.jamPulangStandard || '17:00',
      jamIstirahat: rec.jamIstirahat || '12:00',
      jamKembali: rec.jamKembali || '13:00',
      jamLembur: rec.jamLembur || 0,
      lemburIstirahat: rec.lemburIstirahat || 0,
      kategoriIjin: rec.kategoriIjin || '',
      keterangan: rec.keterangan || ''
    });
    setFormError('');
    setIsEditOpen(true);
  };

  const handleDelete = (id: string, name: string, date: string) => {
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Manajer') {
      alert('Akses Ditolak: Hanya Admin atau Manajer yang dapat menghapus log absensi!');
      return;
    }
    confirmDelete({
      title: 'Hapus Catatan Absensi',
      itemName: `${name} — ${formatIndonesianDate(date)}`,
      message: `Apakah Anda yakin ingin menghapus catatan absensi "${name}" pada tanggal ${formatIndonesianDate(date)}? Tindakan ini akan menghapus catatan presensi secara permanen.`,
      confirmButtonText: 'Hapus Log Absensi',
      onConfirm: () => {
        deleteAttendanceRecord(id);
        setCurrentPage(1);
      }
    });
  };

  // Batch Manual Attendance Action (1-Click Set Semua HADIR untuk Karyawan yang Terfilter)
  const handleExecuteBatchHadir = (overrideSettings?: Partial<typeof batchSettings>) => {
    const activeSettings = { ...batchSettings, ...overrideSettings };
    const { jamMasuk, jamKeluar, jamIstirahat, jamKembali, jamLembur, lemburIstirahat, targetScope, keterangan } = activeSettings;

    if (filteredAttendance.length === 0) {
      alert('Tidak ada catatan karyawan dalam filter aktif saat ini.');
      return;
    }

    // Hitung Jam Kerja dan Durasi Istirahat
    const [inH, inM] = (jamMasuk || '08:00').split(':').map(Number);
    const [outH, outM] = (jamKeluar || '17:00').split(':').map(Number);
    const [istH, istM] = (jamIstirahat || '12:00').split(':').map(Number);
    const [kemH, kemM] = (jamKembali || '13:00').split(':').map(Number);

    const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
    const breakMinutes = (kemH * 60 + kemM) - (istH * 60 + istM);

    const istirahatVal = Number((breakMinutes / 60).toFixed(2));
    const jamKerjaVal = Number(((totalMinutes - breakMinutes) / 60).toFixed(2));
    const finalJamKerja = jamKerjaVal > 0 ? jamKerjaVal : 8;
    const finalIstirahat = istirahatVal > 0 ? istirahatVal : 1;
    const finalTotalJamKerja = Number((finalJamKerja + (jamLembur || 0)).toFixed(2));

    // Target Scope: 'all_filtered' atau 'only_not_hadir'
    const targetRecords = targetScope === 'only_not_hadir'
      ? filteredAttendance.filter(rec => rec.status !== 'Hadir' || !rec.jamMasuk)
      : filteredAttendance;

    if (targetRecords.length === 0) {
      alert('Semua karyawan dalam filter ini sudah berstatus Hadir.');
      return;
    }

    setIsBatchProcessing(true);

    let count = 0;
    targetRecords.forEach(rec => {
      const emp = employeeMap.get(rec.nik);
      const empName = emp?.nama || rec.nama;
      const targetDate = rec.tanggal;

      const recordData = {
        nik: rec.nik,
        nama: empName,
        tanggal: targetDate,
        timestamp: `${targetDate} ${jamMasuk}:00`,
        status: 'Hadir' as AttendanceStatus,
        jamMasuk,
        jamKeluar,
        jamIstirahat,
        jamKembali,
        jamKerja: finalJamKerja,
        istirahat: finalIstirahat,
        totalJamKerja: finalTotalJamKerja,
        lemburIstirahat: lemburIstirahat || 0,
        jamLembur: jamLembur || 0,
        kategoriIjin: '',
        keterangan: keterangan || 'Absen Manual Massal (Semua Hadir)',
        isVirtual: false
      };

      if (rec.isVirtual) {
        addAttendanceRecord({
          ...recordData,
          id: `rec-batch-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`
        });
      } else {
        updateAttendanceRecord({
          ...recordData,
          id: rec.id
        });
      }
      count++;
    });

    setIsBatchProcessing(false);
    setIsBatchModalOpen(false);

    const successMessage = `⚡ Sukses! ${count} karyawan yang difilter berhasil dicatat sebagai HADIR (${jamMasuk} - ${jamKeluar}).`;
    setQuickSuccessMsg(successMessage);
    speakText(`Presensi Hadir massal berhasil diterapkan untuk ${count} karyawan yang difilter.`);
    setTimeout(() => setQuickSuccessMsg(null), 5000);
  };

  // Submit handlers
  const handleSaveAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nik || !formData.tanggal) {
      setFormError('Kolom NIK Karyawan dan Tanggal wajib diisi!');
      return;
    }

    const employee = employees.find(emp => emp.nik === formData.nik);
    if (!employee) {
      setFormError('Karyawan dengan NIK tersebut tidak ditemukan!');
      return;
    }

    // Check duplicate record for same employee on same date
    const isExist = attendance.some(rec => rec.nik === formData.nik && rec.tanggal === formData.tanggal);
    if (isExist) {
      setFormError('Karyawan ini sudah memiliki log absensi pada tanggal yang dipilih!');
      return;
    }

    // Calculate times & Apply Regulasi Khusus
    let jamKerja = 0;
    let istirahat = 0;
    let totalJamKerja = 0;
    let finalStatus = formData.status;
    let finalKategoriIjin = formData.kategoriIjin;
    let finalLemburIstirahat = formData.lemburIstirahat;
    let finalKeterangan = formData.keterangan;

    if (formData.status === 'Hadir' || formData.status === 'Terlambat' || formData.status === 'Setengah Hari') {
      const [inH, inM] = formData.jamMasuk.split(':').map(Number);
      const [outH, outM] = formData.jamKeluar.split(':').map(Number);
      const [istH, istM] = formData.jamIstirahat.split(':').map(Number);
      const [kemH, kemM] = formData.jamKembali.split(':').map(Number);

      const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
      const breakMinutes = (kemH * 60 + kemM) - (istH * 60 + istM);
      
      istirahat = Number((breakMinutes / 60).toFixed(2));
      jamKerja = Number(((totalMinutes - breakMinutes) / 60).toFixed(2));
      totalJamKerja = Number((jamKerja + formData.jamLembur).toFixed(2));

      // Check REGULASI KHUSUS for early departure
      const stdPulang = workSchedule?.jamPulangStandard || '17:00';
      const [stdPH, stdPM] = stdPulang.split(':').map(Number);
      const stdPulangMins = stdPH * 60 + stdPM;
      const outMins = outH * 60 + outM;

      if (outMins < stdPulangMins && (workSchedule?.regulasiKhusus?.aktifkanAturanPulangAwal ?? true)) {
        const grossMins = totalMinutes; // total minutes worked
        const maxIjin = workSchedule?.regulasiKhusus?.maxMenitIjinTidakHadir ?? 240;
        const minSetengah = workSchedule?.regulasiKhusus?.minMenitSetengahHari ?? 241;
        const maxSetengah = workSchedule?.regulasiKhusus?.maxMenitSetengahHari ?? 360;
        const minFull = workSchedule?.regulasiKhusus?.minMenitFullHari ?? 361;

        if (grossMins <= maxIjin) {
          finalStatus = 'Ijin';
          finalKategoriIjin = 'Ijin Pulang Awal (≤ 240m)';
          finalKeterangan = finalKeterangan
            ? `${finalKeterangan} (Pulang awal jam ${formData.jamKeluar}, durasi ${grossMins}m ≤ ${maxIjin}m -> Dianggap Ijin Tidak Hadir)`
            : `Pulang awal jam ${formData.jamKeluar} (Durasi kerja ${grossMins}m ≤ ${maxIjin}m) -> Dianggap Ijin Tidak Hadir`;
        } else if (grossMins >= minSetengah && grossMins <= maxSetengah) {
          finalStatus = 'Setengah Hari';
          finalLemburIstirahat = 0; // Tidak mendapatkan lembur istirahat
          finalKeterangan = finalKeterangan
            ? `${finalKeterangan} (Pulang awal jam ${formData.jamKeluar}, durasi ${grossMins}m: 241-360m -> Masuk Setengah Hari, Tanpa Lembur Istirahat)`
            : `Pulang awal jam ${formData.jamKeluar} (Durasi kerja ${grossMins}m) -> Masuk Setengah Hari Kerja (Tanpa Lembur Istirahat)`;
        } else if (grossMins >= minFull) {
          finalStatus = 'Hadir';
          finalLemburIstirahat = 0; // Tidak mendapatkan lembur istirahat
          finalKeterangan = finalKeterangan
            ? `${finalKeterangan} (Pulang awal jam ${formData.jamKeluar}, durasi ${grossMins}m ≥ 361m -> Masuk Full 1 Hari, Tanpa Lembur Istirahat)`
            : `Pulang awal jam ${formData.jamKeluar} (Durasi kerja ${grossMins}m) -> Masuk Full 1 Hari Kerja (Tanpa Lembur Istirahat)`;
        }
      }
    }

    addAttendanceRecord({
      nik: formData.nik,
      nama: employee.nama,
      timestamp: `${formData.tanggal} ${finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari' ? formData.jamMasuk : '00:00'}:00`,
      tanggal: formData.tanggal,
      status: finalStatus,
      jamMasuk: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamMasuk : '',
      jamKeluar: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamKeluar : '',
      jamIstirahat: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamIstirahat : '',
      jamKembali: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamKembali : '',
      jamKerja,
      istirahat,
      totalJamKerja,
      lemburIstirahat: finalLemburIstirahat,
      kategoriIjin: finalStatus !== 'Hadir' && finalStatus !== 'Terlambat' && finalStatus !== 'Setengah Hari' ? finalKategoriIjin : '',
      keterangan: finalKeterangan,
      jamLembur: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamLembur : 0
    });

    setIsAddOpen(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord) return;

    const employee = employees.find(emp => emp.nik === formData.nik);
    if (!employee) return;

    // Check duplicate date for different record
    const isExist = attendance.some(rec => {
      if (selectedRecord.isVirtual) {
        return rec.nik === formData.nik && rec.tanggal === formData.tanggal;
      }
      return rec.id !== selectedRecord.id && rec.nik === formData.nik && rec.tanggal === formData.tanggal;
    });
    if (isExist) {
      setFormError('Karyawan ini sudah memiliki log absensi pada tanggal yang diubah!');
      return;
    }

    // Calculate times & Apply Regulasi Khusus
    let jamKerja = 0;
    let istirahat = 0;
    let totalJamKerja = 0;
    let finalStatus = formData.status;
    let finalKategoriIjin = formData.kategoriIjin;
    let finalLemburIstirahat = formData.lemburIstirahat;
    let finalKeterangan = formData.keterangan || (selectedRecord.isVirtual ? 'Presensi disetel secara manual' : '');

    if (formData.status === 'Hadir' || formData.status === 'Terlambat' || formData.status === 'Setengah Hari') {
      const [inH, inM] = formData.jamMasuk.split(':').map(Number);
      const [outH, outM] = formData.jamKeluar.split(':').map(Number);
      const [istH, istM] = formData.jamIstirahat.split(':').map(Number);
      const [kemH, kemM] = formData.jamKembali.split(':').map(Number);

      const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
      const breakMinutes = (kemH * 60 + kemM) - (istH * 60 + istM);
      
      istirahat = Number((breakMinutes / 60).toFixed(2));
      jamKerja = Number(((totalMinutes - breakMinutes) / 60).toFixed(2));
      totalJamKerja = Number((jamKerja + formData.jamLembur).toFixed(2));

      // Check REGULASI KHUSUS for early departure
      const stdPulang = workSchedule?.jamPulangStandard || '17:00';
      const [stdPH, stdPM] = stdPulang.split(':').map(Number);
      const stdPulangMins = stdPH * 60 + stdPM;
      const outMins = outH * 60 + outM;

      if (outMins < stdPulangMins && (workSchedule?.regulasiKhusus?.aktifkanAturanPulangAwal ?? true)) {
        const grossMins = totalMinutes; // total minutes worked
        const maxIjin = workSchedule?.regulasiKhusus?.maxMenitIjinTidakHadir ?? 240;
        const minSetengah = workSchedule?.regulasiKhusus?.minMenitSetengahHari ?? 241;
        const maxSetengah = workSchedule?.regulasiKhusus?.maxMenitSetengahHari ?? 360;
        const minFull = workSchedule?.regulasiKhusus?.minMenitFullHari ?? 361;

        if (grossMins <= maxIjin) {
          finalStatus = 'Ijin';
          finalKategoriIjin = 'Ijin Pulang Awal (≤ 240m)';
          finalKeterangan = finalKeterangan
            ? `${finalKeterangan} (Pulang awal jam ${formData.jamKeluar}, durasi ${grossMins}m ≤ ${maxIjin}m -> Dianggap Ijin Tidak Hadir)`
            : `Pulang awal jam ${formData.jamKeluar} (Durasi kerja ${grossMins}m ≤ ${maxIjin}m) -> Dianggap Ijin Tidak Hadir`;
        } else if (grossMins >= minSetengah && grossMins <= maxSetengah) {
          finalStatus = 'Setengah Hari';
          finalLemburIstirahat = 0; // Tidak mendapatkan lembur istirahat
          finalKeterangan = finalKeterangan
            ? `${finalKeterangan} (Pulang awal jam ${formData.jamKeluar}, durasi ${grossMins}m: 241-360m -> Masuk Setengah Hari, Tanpa Lembur Istirahat)`
            : `Pulang awal jam ${formData.jamKeluar} (Durasi kerja ${grossMins}m) -> Masuk Setengah Hari Kerja (Tanpa Lembur Istirahat)`;
        } else if (grossMins >= minFull) {
          finalStatus = 'Hadir';
          finalLemburIstirahat = 0; // Tidak mendapatkan lembur istirahat
          finalKeterangan = finalKeterangan
            ? `${finalKeterangan} (Pulang awal jam ${formData.jamKeluar}, durasi ${grossMins}m ≥ 361m -> Masuk Full 1 Hari, Tanpa Lembur Istirahat)`
            : `Pulang awal jam ${formData.jamKeluar} (Durasi kerja ${grossMins}m) -> Masuk Full 1 Hari Kerja (Tanpa Lembur Istirahat)`;
        }
      }
    }

    const newRecordData = {
      nik: formData.nik,
      nama: employee.nama,
      timestamp: `${formData.tanggal} ${finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari' ? formData.jamMasuk : '00:00'}:00`,
      tanggal: formData.tanggal,
      status: finalStatus,
      jamMasuk: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamMasuk : '',
      jamKeluar: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamKeluar : '',
      jamIstirahat: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamIstirahat : '',
      jamKembali: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamKembali : '',
      jamKerja,
      istirahat,
      totalJamKerja,
      lemburIstirahat: finalLemburIstirahat,
      kategoriIjin: finalStatus !== 'Hadir' && finalStatus !== 'Terlambat' && finalStatus !== 'Setengah Hari' ? finalKategoriIjin : '',
      keterangan: finalKeterangan,
      jamLembur: (finalStatus === 'Hadir' || finalStatus === 'Terlambat' || finalStatus === 'Setengah Hari') ? formData.jamLembur : 0
    };

    if (selectedRecord.isVirtual) {
      addAttendanceRecord(newRecordData);
    } else {
      updateAttendanceRecord({
        ...newRecordData,
        id: selectedRecord.id
      });
    }

    setIsEditOpen(false);
  };

  return (
    <div className="space-y-6" id="absensi-view-root">
      
      {/* Upper header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
            Sistem Absensi Kehadiran Biometrik
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1">
            Sistem pencatatan kehadiran menggunakan deteksi Face Recognition terintegrasi AI dan Terminal Log harian.
          </p>
        </div>
      </div>

      {/* Sub-Tab Selector Navigation Bar */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6 pb-0.5">
        <button type="button"
          onClick={() => setSubTab('logs')}
          className={`pb-3 text-xs font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
            subTab === 'logs'
              ? 'border-brand-500 text-brand-600 dark:text-brand-400'
              : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
          }`}
        >
          📋 Log Riwayat Absensi
        </button>
        <button type="button"
          onClick={() => setSubTab('audit_verifikasi')}
          className={`pb-3 text-xs font-black uppercase tracking-wider border-b-2 transition-all cursor-pointer ${
            subTab === 'audit_verifikasi'
              ? 'border-brand-500 text-brand-600 dark:text-brand-400'
              : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
          }`}
        >
          🔍 Audit Verifikasi Wajah & Laporan
        </button>
      </div>

      {subTab === 'logs' ? (
        <>
          {/* Upper Action Bar for Logs */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/40 dark:bg-slate-900/20 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 animate-fade-in">
            <h2 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">Log Riwayat Absensi Terminal</h2>
            
            <div className="flex flex-wrap gap-2">
              <button type="button"
                onClick={() => setIsApiSandboxOpen(!isApiSandboxOpen)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer border ${
                  isApiSandboxOpen 
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-450 shadow-md' 
                    : 'bg-slate-800 hover:bg-slate-700 text-amber-400 border-slate-700 hover:border-slate-600'
                }`}
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                Sandbox API Fingerprint
              </button>

              <button type="button"
                onClick={tarikDataFingerprint}
                className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border border-slate-200 dark:border-slate-600 transition-all cursor-pointer"
              >
                <Cpu className="w-4 h-4" />
                Tarik Fingerprint
              </button>
              
              {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                <>
                  <button type="button"
                    onClick={() => setIsBatchModalOpen(true)}
                    className="inline-flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer active:scale-95 border border-emerald-400/30"
                    title={`Sekali klik tetapkan status HADIR untuk ${filteredAttendance.length} karyawan dalam daftar filter`}
                    id="btn-batch-semua-hadir"
                  >
                    <CheckCheck className="w-4.5 h-4.5 text-emerald-200" />
                    <span>⚡ Sekali Klik Semua HADIR ({filteredAttendance.length})</span>
                  </button>
                  <button type="button"
                    onClick={() => setIsImportRekapOpen(true)}
                    className="inline-flex items-center gap-2 bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer border border-teal-400/30"
                    id="btn-import-rekap-absensi"
                  >
                    <FileSpreadsheet className="w-4.5 h-4.5" />
                    Import Rekap Absensi Excel
                  </button>
                  <button type="button"
                    onClick={() => setIsImportOpen(true)}
                    className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                  >
                    <FileSpreadsheet className="w-4.5 h-4.5" />
                    Import Log Harian
                  </button>
                  <button type="button"
                    onClick={openAddModal}
                    className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                  >
                    <Plus className="w-4.5 h-4.5" />
                    Catat Absen Manual
                  </button>
                </>
              )}
            </div>
          </div>

      {/* API Sandbox Section */}
      {isApiSandboxOpen && (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white space-y-4 shadow-xl" id="api-sandbox-panel">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold border border-amber-500/20">
                API
              </div>
              <div>
                <h3 className="text-sm font-black tracking-wide text-white uppercase">Integrasi API Mesin Fingerprint Scanner</h3>
                <p className="text-[10px] text-slate-400 font-medium mt-0.5">Kirim payload JSON log kehadiran aktual dari mesin fingerprint untuk disimpan ke Cloud Firestore</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setApiPayload('[]'); setApiResponse(null); }}
              className="text-[10px] font-bold uppercase tracking-wider px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer transition-colors"
            >
              Kosongkan Payload
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left: JSON Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Payload Request (JSON Body)</span>
                <span className="text-[9px] font-mono bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded">POST /api/fingerprint/sync</span>
              </div>
              <textarea
                value={apiPayload}
                onChange={(e) => setApiPayload(e.target.value)}
                placeholder={'[\n  {\n    "nik": "<NIK_KARYAWAN>",\n    "tanggal": "YYYY-MM-DD",\n    "jamMasuk": "08:00",\n    "jamKeluar": "17:00"\n  }\n]'}
                rows={10}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-emerald-400 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60 h-64 resize-y"
              />
              <p className="text-[10px] text-slate-400 italic">
                * Tempel (paste) data JSON log dari terminal fingerprint Anda. Panel ini tidak menyimpan data contoh bawaan.
              </p>
            </div>

            {/* Right: Actions and API response display */}
            <div className="flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="bg-slate-950/40 p-4 rounded-xl border border-slate-800/80 space-y-2.5">
                  <h4 className="text-xs font-black text-slate-300 uppercase tracking-wider">Spesifikasi Payload API Scanner</h4>
                  <ul className="text-[11px] text-slate-400 space-y-1.5 list-disc pl-4">
                    <li><strong className="text-slate-300">nik</strong>: No. Induk Karyawan yang sudah terdaftar di database.</li>
                    <li><strong className="text-slate-300">tanggal</strong>: Format tanggal YYYY-MM-DD.</li>
                    <li><strong className="text-slate-300">jamMasuk</strong> / <strong className="text-slate-300">jamKeluar</strong>: Format jam tap masuk dan keluar (HH:MM).</li>
                    <li><strong className="text-slate-300">jamIstirahat</strong> / <strong className="text-slate-300">jamKembali</strong>: Opsional, default 12:00 & 13:00.</li>
                    <li><strong className="text-slate-300">status</strong>: Opsional, set 'Hadir' (default), 'Ijin', 'Sakit', 'Alpha', atau 'Cuti'.</li>
                  </ul>
                </div>

                {apiResponse && (
                  <div className={`p-4 rounded-xl border text-xs space-y-1.5 transition-all animate-fade-in ${
                    apiResponse.status === 200 
                      ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300' 
                      : apiResponse.status === 207
                        ? 'bg-amber-950/30 border-amber-500/30 text-amber-300'
                        : 'bg-rose-950/30 border-rose-500/30 text-rose-300'
                  }`}>
                    <div className="flex items-center gap-2 font-bold font-mono">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase ${
                        apiResponse.status === 200 
                          ? 'bg-emerald-500 text-slate-950' 
                          : apiResponse.status === 207
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-rose-500 text-white'
                      }`}>
                        STATUS {apiResponse.status}
                      </span>
                      <span>{apiResponse.message}</span>
                    </div>
                    {apiResponse.data && apiResponse.data.errors && (
                      <ul className="list-disc pl-4 text-[10px] space-y-0.5 text-rose-400 font-mono">
                        {apiResponse.data.errors.map((err: string, i: number) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2">
                <button type="button"
                  onClick={handleSyncFingerprintAPI}
                  disabled={isSyncing}
                  className="w-full bg-amber-500 hover:bg-amber-600 disabled:bg-slate-800 text-slate-950 font-black uppercase text-xs tracking-wider py-3 px-5 rounded-xl transition-all shadow-md hover:shadow-lg disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Cpu className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                  {isSyncing ? 'Menghubungkan & Sinkronisasi API...' : 'Kirim Data Scanner ke API /api/fingerprint/sync'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter and Date Range Board */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 shadow-xs flex flex-col gap-4" id="absensi-filter-board">
        
        {/* Row 1: Search & Basic Filters */}
        <div className="flex flex-col lg:flex-row gap-4 justify-between items-stretch lg:items-center">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari log berdasarkan nama atau NIK..."
              value={searchTerm}
              onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              className="pl-9 pr-4 py-2 w-full text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-brand-500 placeholder:text-slate-400 shadow-xs"
            />
          </div>

          {/* Date Filter, Group, Department & Status */}
          <div className="flex flex-wrap sm:flex-nowrap gap-3 items-center">
            
            {/* Filter Grup Kerja */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 shadow-xs" title="Filter berdasarkan Grup Kerja">
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={groupFilter}
                onChange={(e) => { setGroupFilter(e.target.value); setCurrentPage(1); }}
                className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-6 font-semibold cursor-pointer max-w-[150px] truncate"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Grup</option>
                {availableGroups.map((grp) => (
                  <option key={grp} value={grp} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{grp}</option>
                ))}
              </select>
            </div>

            {/* Filter Divisi / Departemen */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 shadow-xs" title="Filter berdasarkan Divisi / Departemen">
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={departmentFilter}
                onChange={(e) => { setDepartmentFilter(e.target.value); setCurrentPage(1); }}
                className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-6 font-semibold cursor-pointer max-w-[160px] truncate"
                id="filter-absensi-department"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Divisi / Dept</option>
                {availableDepartments.map((dept) => (
                  <option key={dept} value={dept} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{dept}</option>
                ))}
              </select>
            </div>

            {/* Status */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 shadow-xs">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-6 font-semibold cursor-pointer"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Kategori Presensi</option>
                <option value="Hadir" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">HADIR</option>
                <option value="Ijin" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">IJIN</option>
                <option value="Ijin Lelayu" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">IJIN LELAYU</option>
                <option value="Ijin Kepentingan Keluarga" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">IJIN KEPENTINGAN KELUARGA</option>
                <option value="Ijin Sakit (Surat Dokter)" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">IJIN SAKIT (surat dokter)</option>
                <option value="Alpha" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">ALPHA</option>
                <option value="Cuti" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">CUTI (Modul Cuti)</option>
              </select>
            </div>

            {/* Date Picker Start */}
            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white font-semibold font-mono shadow-xs">
              <span className="text-[10px] uppercase text-slate-500 dark:text-slate-400 font-bold mr-1">Dari:</span>
              <input 
                type="date" 
                value={startDate} 
                onChange={(e) => { setStartDate(e.target.value); setCurrentPage(1); }}
                className="bg-transparent text-slate-900 dark:text-white font-bold focus:outline-none cursor-pointer"
              />
            </div>

            {/* Date Picker End */}
            <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-900 dark:text-white font-semibold font-mono shadow-xs">
              <span className="text-[10px] uppercase text-slate-500 dark:text-slate-400 font-bold mr-1">S/D:</span>
              <input 
                type="date" 
                value={endDate} 
                onChange={(e) => { setEndDate(e.target.value); setCurrentPage(1); }}
                className="bg-transparent text-slate-900 dark:text-white font-bold focus:outline-none cursor-pointer"
              />
            </div>

          </div>
        </div>

        {/* Row 2: Quick Filters (Filter Cepat) */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
          <span className="text-[10px] uppercase font-black tracking-wider text-slate-400 dark:text-slate-500 mr-1.5 flex items-center gap-1">
            ⚡ Filter Cepat Tanggal:
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                const d = new Date();
                const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                setStartDate(todayStr);
                setEndDate(todayStr);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
                (() => {
                  const d = new Date();
                  const todayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  return startDate === todayStr && endDate === todayStr;
                })()
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-sm font-black'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold shadow-2xs'
              }`}
            >
              📅 Hari Ini
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                const yesterdayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                setStartDate(yesterdayStr);
                setEndDate(yesterdayStr);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
                (() => {
                  const d = new Date();
                  d.setDate(d.getDate() - 1);
                  const yesterdayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                  return startDate === yesterdayStr && endDate === yesterdayStr;
                })()
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-sm font-black'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold shadow-2xs'
              }`}
            >
              📅 Kemarin
            </button>
            <button
              type="button"
              onClick={() => {
                const d = new Date();
                const year = d.getFullYear();
                const month = d.getMonth() + 1;
                const firstDay = `${year}-${String(month).padStart(2, '0')}-01`;
                const lastDay = `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
                setStartDate(firstDay);
                setEndDate(lastDay);
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
                (() => {
                  const d = new Date();
                  const year = d.getFullYear();
                  const month = d.getMonth() + 1;
                  const firstDay = `${year}-${String(month).padStart(2, '0')}-01`;
                  const lastDay = `${year}-${String(month).padStart(2, '0')}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
                  return startDate === firstDay && endDate === lastDay;
                })()
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-sm font-black'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold shadow-2xs'
              }`}
            >
              📅 Bulan Ini
            </button>
            <button
              type="button"
              onClick={() => {
                setStartDate('2026-06-01');
                setEndDate('2026-06-25');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
                startDate === '2026-06-01' && endDate === '2026-06-25'
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-sm font-black'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold shadow-2xs'
              }`}
            >
              🗄️ Juni 2026
            </button>
            <button
              type="button"
              onClick={() => {
                setStartDate('2020-01-01');
                setEndDate('2030-12-31');
                setCurrentPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border cursor-pointer ${
                startDate === '2020-01-01' && endDate === '2030-12-31'
                  ? 'bg-amber-500 border-amber-500 text-slate-950 shadow-sm font-black'
                  : 'bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold shadow-2xs'
              }`}
            >
              🌍 Semua Waktu
            </button>
          </div>
        </div>
      </div>

      {/* Quick Success Toast Notification */}
      {quickSuccessMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between shadow-xs animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{quickSuccessMsg}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setQuickSuccessMsg(null)}
            className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Table Section */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs" id="attendance-table">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                <th 
                  onClick={() => handleSort('tanggal')} 
                  className="py-2 px-2.5 cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 select-none whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    Hari, Tanggal
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th 
                  onClick={() => handleSort('nik')} 
                  className="py-2 px-2.5 cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 select-none whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    NIK
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-2 px-2.5 whitespace-nowrap min-w-[220px]">Nama Lengkap & Absen Cepat</th>
                <th className="py-2 px-2.5 text-center whitespace-nowrap">Masuk</th>
                <th className="py-2 px-2.5 text-center whitespace-nowrap">Keluar</th>
                <th className="py-2 px-2.5 text-center whitespace-nowrap">Istirahat</th>
                <th className="py-2 px-2.5 text-center whitespace-nowrap">Kembali</th>
                <th className="py-2 px-2.5 text-center whitespace-nowrap">Jam Kerja</th>
                <th className="py-2 px-2.5 text-center whitespace-nowrap">Lembur</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Status</th>
                <th className="py-2 px-2.5 whitespace-nowrap">Kategori / Ket</th>
                <th className="py-2 px-2.5 text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs text-slate-700 dark:text-slate-300">
              {paginatedAttendance.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-slate-400">
                    <p className="font-semibold text-sm mb-1">Log absensi tidak ditemukan</p>
                    <p className="text-[11px]">Silakan ubah jangkauan tanggal atau kata kunci filter Anda</p>
                  </td>
                </tr>
              ) : (
                paginatedAttendance.map((rec, idx) => {
                  const emp = employeeMap.get(rec.nik);
                  return (
                    <tr key={`${rec.id}-${idx}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors">
                      <td className="py-1.5 px-2.5 font-semibold text-slate-800 dark:text-slate-300 whitespace-nowrap">
                        <span className="font-medium text-slate-400 mr-1">{getIndonesianDayName(rec.tanggal)},</span>
                        {formatIndonesianDate(rec.tanggal)}
                      </td>
                      <td className="py-1.5 px-2.5 font-bold text-slate-800 dark:text-white font-mono text-[11px] whitespace-nowrap">
                        {rec.nik}
                      </td>
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex flex-col">
                            <span className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                              {rec.nama}
                            </span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {emp?.grup ? (
                                <span className="inline-flex items-center text-[9px] text-brand-600 dark:text-brand-400 font-semibold bg-brand-50 dark:bg-brand-950/40 px-1.5 py-0.2 rounded border border-brand-200/50 dark:border-brand-800/50">
                                  {emp.grup}
                                </span>
                              ) : (
                                <span className="text-[9px] text-slate-400 dark:text-slate-500 font-medium">Non-Grup</span>
                              )}
                            </div>
                          </div>

                          {/* Tombol Absen Cepat Hadir di masing-masing nama karyawan */}
                          <div className="shrink-0 ml-2">
                            {rec.status === 'Hadir' ? (
                              <button
                                type="button"
                                onClick={() => handleQuickHadir(rec)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/80 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700/60 transition-all cursor-pointer shadow-2xs"
                                title={`Karyawan ini sudah Hadir (${rec.jamMasuk || '08:00'} - ${rec.jamKeluar || '17:00'}). Klik untuk set ulang/refresh Hadir.`}
                              >
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>Hadir</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleQuickHadir(rec)}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-xs hover:shadow-md transition-all cursor-pointer"
                                title={`⚡ Absen Cepat: Langsung catat ${rec.nama} Hadir (08:00 - 17:00)`}
                              >
                                <Zap className="w-3 h-3 text-amber-300 fill-amber-300" />
                                <span>Hadir</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {rec.jamMasuk || '-'}
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {rec.jamKeluar || '-'}
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono text-slate-400 whitespace-nowrap">
                        {rec.jamIstirahat || '-'}
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono text-slate-400 whitespace-nowrap">
                        {rec.jamKembali || '-'}
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono font-semibold text-slate-800 dark:text-white whitespace-nowrap">
                        {rec.status === 'Hadir' ? `${rec.jamKerja} jam` : '-'}
                      </td>
                      <td className="py-1.5 px-2.5 text-center font-mono whitespace-nowrap">
                        {rec.status === 'Hadir' && rec.jamLembur > 0 ? (
                          <span className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 px-1.5 py-0.5 rounded font-bold text-[10px]">
                            +{rec.jamLembur} jam
                          </span>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 items-start">
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            rec.status === 'Hadir' 
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50' 
                              : rec.status === 'Ijin Lelayu'
                              ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border border-purple-200/50 dark:border-purple-800/50'
                              : rec.status === 'Ijin Kepentingan Keluarga'
                              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200/50 dark:border-blue-800/50'
                              : rec.status === 'Ijin Sakit (Surat Dokter)' || rec.status === 'Sakit'
                              ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400 border border-teal-200/50 dark:border-teal-800/50'
                              : rec.status === 'Ijin' || rec.status === 'Setengah Hari'
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/50 dark:border-amber-800/50'
                              : rec.status === 'Cuti'
                              ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200/50 dark:border-indigo-800/50'
                              : 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border border-red-200/50 dark:border-red-800/50'
                          }`}>
                            {rec.status}
                          </span>
                          {rec.isVirtual && (
                            <span className="inline-flex items-center px-1 py-0.5 rounded text-[8px] font-black bg-red-100 dark:bg-red-950 text-red-800 dark:text-red-400 animate-pulse uppercase tracking-wider">
                              ⚠️ Belum Masuk
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-1.5 px-2.5 text-xs font-medium text-slate-500 max-w-[140px] truncate" title={rec.keterangan}>
                        {rec.kategoriIjin && <span className="font-semibold text-slate-700 dark:text-slate-300">[{rec.kategoriIjin}] </span>}
                        {rec.keterangan || <span className="text-slate-300 italic">Tanpa catatan</span>}
                      </td>
                      <td className="py-1.5 px-2.5 text-center whitespace-nowrap">
                        {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') ? (
                          <div className="flex items-center justify-center gap-1">
                            <button type="button"
                              onClick={() => openEditModal(rec)}
                              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 rounded transition-colors cursor-pointer"
                              title="Edit Log / Set Presensi"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            {!rec.isVirtual && (
                              <button type="button"
                                onClick={() => handleDelete(rec.id, rec.nama, rec.tanggal)}
                                className="p-1 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
                                title="Hapus Log"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="py-3.5 px-4 border-t border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/30 dark:bg-slate-900/10">
          <span className="text-xs text-slate-400">
            Menampilkan <b>{filteredAttendance.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}</b> - <b>{Math.min(currentPage * itemsPerPage, filteredAttendance.length)}</b> dari <b>{filteredAttendance.length}</b> Log Absensi
          </span>
          
          <div className="flex items-center gap-2">
            <button type="button"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Halaman {currentPage} dari {totalPages}
            </span>
            <button type="button"
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  ) : subTab === 'audit_verifikasi' ? (
    <AuditVerifikasiWajahView />
  ) : (
    // Standalone Biometric Interface
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in" id="biometric-workspace">
      {/* LEFT COLUMN: ATTENDANCE SCANNER CHAMBER (cols-7) */}
      <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30">
          <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Scan className="w-5 h-5 text-brand-500 animate-pulse" />
            Terminal Presensi Face Recognition
          </h3>
          <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mt-0.5">
            Posisikan wajah Anda pada area radar untuk verifikasi biometric instan
          </p>
        </div>

        <div className="p-6 flex-1 flex flex-col gap-6">
          
          {/* 1. ATTENDANCE MODE SELECTOR */}
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
              Pilih Mode Kehadiran *
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'masuk', label: 'Absen Masuk', color: 'border-emerald-500/30 text-emerald-600 bg-emerald-50/50 hover:bg-emerald-50 dark:bg-emerald-950/20 dark:text-emerald-400' },
                { id: 'pulang', label: 'Absen Pulang', color: 'border-rose-500/30 text-rose-600 bg-rose-50/50 hover:bg-rose-50 dark:bg-rose-950/20 dark:text-rose-400' },
                { id: 'istirahat', label: 'Absen Istirahat', color: 'border-amber-500/30 text-amber-600 bg-amber-50/50 hover:bg-emerald-50 dark:bg-amber-950/20 dark:text-amber-400' },
                { id: 'kembali', label: 'Absen Kembali', color: 'border-sky-500/30 text-sky-600 bg-sky-50/50 hover:bg-emerald-50 dark:bg-sky-950/20 dark:text-sky-400' },
              ].map((mode) => {
                const isSelected = bioMode === mode.id;
                return (
                  <button type="button"
                    key={mode.id}
                    onClick={() => {
                      setBioMode(mode.id as any);
                      speakText(`Mode, ${mode.label}`);
                    }}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                      isSelected 
                        ? 'bg-brand-600 border-brand-600 text-white shadow-md scale-102 font-black' 
                        : `${mode.color} font-bold opacity-75 hover:opacity-100`
                    }`}
                  >
                    <span className="text-[10px] uppercase tracking-wide">{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Cooldown / Same Face Detection Alert */}
          {lastScanned && (Date.now() - lastScanned.timestamp < 15000) && (
            <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/30 rounded-xl px-4 py-3 flex items-center justify-between text-xs animate-fade-in shadow-inner">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
                </span>
                <div>
                  <p className="text-amber-800 dark:text-amber-300 font-extrabold">
                    Jeda Deteksi Wajah Aktif (Anti-Dobel Presensi)
                  </p>
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                    Wajah {lastScanned.nama} sedang ditangguhkan. Silakan bergantian dengan rekan kerja Anda.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-black text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/50 px-3 py-1 rounded-lg border border-amber-200/40">
                Jeda {Math.ceil((15000 - (Date.now() - lastScanned.timestamp)) / 1000)}s
              </span>
            </div>
          )}

          {/* 2. VIEWFINDER CHAMBER */}
          <div className="relative aspect-video max-w-xl mx-auto w-full rounded-2xl bg-slate-950 border border-slate-800 shadow-inner overflow-hidden flex items-center justify-center group">
            
            {/* Webcam video feed (always rendered so the ref remains bound and active) */}
            <video
              ref={scanVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover scale-x-[-1] ${isWebcamActive ? 'block' : 'hidden'}`}
            />

            {/* Camera unavailable overlay (strictly fail-closed, never simulates verification) */}
            {!isWebcamActive && (
              <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-3 z-10">
                <div className="relative w-24 h-24 rounded-full border border-rose-500/30 flex items-center justify-center bg-slate-900/50">
                  <VideoOff className="w-10 h-10 text-rose-400" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-rose-300 uppercase tracking-widest">Kamera Depan Tidak Aktif</h4>
                  <p className="text-[10px] text-slate-400 max-w-sm mx-auto mt-1 font-medium">
                    {cameraError || 'Kamera fisik wajib aktif untuk verifikasi biometrik SFace 128-D dan pemeriksaan liveness PAD.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await acquireFrontCameraStream();
                    if (res.success && res.stream) {
                      setScanStream(res.stream);
                      setIsWebcamActive(true);
                      setCameraError(null);
                    } else {
                      setCameraError(res.errorMessage || 'Kamera masih terblokir.');
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                >
                  Aktifkan Ulang Kamera
                </button>
              </div>
            )}

            {/* Real-time Guidance & Liveness HUD */}
            {isWebcamActive && scanState === 'idle' && (
              <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-1.5 pointer-events-none">
                <div className="bg-slate-950/85 backdrop-blur-sm border border-slate-700/80 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[10px]">
                  <span className={`font-bold ${scanQualityReport?.passed ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {isScanModelLoading
                      ? 'Memuat model biometrik SFace & MediaPipe...'
                      : scanQualityReport?.guidanceMessage || 'Posisikan 1 wajah di tengah bingkai kamera'}
                  </span>
                  {scanQualityReport && (
                    <span className="font-mono font-bold text-slate-300 shrink-0">
                      Q:{scanQualityReport.score}%
                    </span>
                  )}
                </div>
                {scanFaceDetected && scanFaceCount === 1 && scanQualityReport?.passed && livenessResult && (
                  <div className="bg-indigo-950/90 backdrop-blur-sm border border-indigo-500/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[10px] text-indigo-100">
                    <span className="font-black uppercase tracking-wide flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      {livenessResult.promptMessage}
                    </span>
                    <span className="font-mono text-[9px] bg-indigo-800/80 px-2 py-0.5 rounded font-bold shrink-0">
                      Tahap {Math.min(livenessResult.challengeIndex + 1, livenessResult.totalChallenges)}/{livenessResult.totalChallenges}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Canvas Overlay for tracking grid */}
            <canvas
              ref={scanCanvasRef}
              width={540}
              height={304}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />

            {/* SUCCESS STATE TRANSITION OVERLAY */}
            {scanState === 'success' && scannedEmp && (
              <div className="absolute inset-0 bg-slate-950/98 flex flex-col items-center justify-start p-4 text-center text-white overflow-y-auto z-10 animate-fade-in custom-scrollbar">
                <div className="flex flex-col items-center mt-2 space-y-1">
                  <div className="w-11 h-11 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center border-4 border-emerald-400 shadow-md animate-bounce shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <span className="px-2 py-0.5 bg-emerald-500 text-slate-950 font-black text-[8px] uppercase tracking-widest rounded-full shadow-sm">
                    SFACE VERIFIED • LIVENESS PASSED
                  </span>
                  <h4 className="text-base font-black tracking-tight uppercase text-emerald-400">{scannedEmp.nama}</h4>
                  <p className="text-[10px] font-mono font-bold text-slate-300">
                    NIK: {scannedEmp.nik} | Skor: {lastMatchScore !== null ? `${(lastMatchScore * 100).toFixed(1)}%` : '-'} | Liveness: {lastLivenessScore ?? 100}%
                  </p>
                  <p className="text-[9px] text-slate-400 uppercase font-black tracking-widest bg-slate-900 inline-block px-2.5 py-0.5 rounded border border-slate-800">
                    Absen {bioMode.toUpperCase()} BERHASIL ({new Date().toLocaleTimeString('id-ID')})
                  </p>
                </div>

                {/* Detil Verifikasi Biometrik */}
                <div className="w-full max-w-md bg-slate-900/80 border border-slate-800/80 rounded-xl p-3 mt-3 space-y-2 text-left">
                  <div className="flex items-center gap-1.5 border-b border-slate-800/60 pb-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500 animate-pulse" />
                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-200">Telemetri Verifikasi Biometrik</span>
                  </div>

                  {(() => {
                    const analysis = analyzeFaceBiometrics(scannedEmp.nama, scanBoundingBox, scanKeypoints, scanQualityReport);
                    return (
                      <div className="grid grid-cols-2 gap-2 text-[9px]">
                        <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/40">
                          <span className="text-slate-500 font-bold uppercase block text-[7px] tracking-wide">Model Embedding</span>
                          <span className="text-slate-300 font-medium block mt-0.5 truncate">{BIOMETRIC_MODEL_VERSION}</span>
                        </div>
                        <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/40">
                          <span className="text-slate-500 font-bold uppercase block text-[7px] tracking-wide">Proporsi Wajah</span>
                          <span className="text-slate-300 font-medium block mt-0.5 truncate">{analysis.bentukWajah}</span>
                        </div>
                        <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/40">
                          <span className="text-slate-500 font-bold uppercase block text-[7px] tracking-wide">Jarak Pupil</span>
                          <span className="text-slate-300 font-medium block mt-0.5 truncate">{analysis.mata}</span>
                        </div>
                        <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800/40">
                          <span className="text-slate-500 font-bold uppercase block text-[7px] tracking-wide">Pencahayaan</span>
                          <span className="text-slate-300 font-medium block mt-0.5 truncate">{analysis.jidat}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* FAILURE RETRY STATE TRANSITION OVERLAY */}
            {scanState === 'failed' && (
              <div className="absolute inset-0 bg-rose-950/95 flex flex-col items-center justify-center p-6 text-center text-white space-y-3 z-10 animate-fade-in">
                <div className="w-16 h-16 rounded-full bg-rose-600 text-white flex items-center justify-center border-4 border-rose-500 shadow-lg animate-pulse">
                  <ShieldAlert className="w-9 h-9" />
                </div>
                <div>
                  <span className="px-2.5 py-1 bg-rose-500 text-white font-black text-[9px] uppercase tracking-widest rounded-full shadow-sm">
                    VERIFIKASI DITOLAK
                  </span>
                  <h4 className="text-base font-black mt-2 tracking-tight text-rose-200 uppercase">PEMINDAIAN ULANG DIPERLUKAN</h4>
                  <p className="text-xs text-rose-300 font-medium max-w-sm mx-auto mt-1">{scanResultMsg}</p>
                  
                  <div className="mt-4 flex flex-col items-center gap-1 bg-slate-950/60 p-2.5 rounded-xl border border-rose-500/20 max-w-xs mx-auto">
                    <div className="w-5 h-5 rounded-full border-2 border-rose-500 border-t-transparent animate-spin" />
                    <p className="text-[10px] font-mono text-rose-400 font-bold uppercase tracking-wider">
                      Siap memindai ulang dalam {retryCountdown}s...
                    </p>
                  </div>
                </div>
              </div>
            )}

          </div>

          {/* 3. KONTROL MODE VERIFIKASI & SINKRONISASI OFFLINE */}
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 p-4 rounded-xl space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <h4 className="text-xs font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Verifikasi Biometrik SFace 128-D + PAD Liveness
                </h4>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border ${
                  isScanEngineReady
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-400 border-rose-500/20'
                }`}>
                  {isScanEngineReady
                    ? `SFace SHA-256 OK (${scanEngineStatus.executionProvider.toUpperCase()})`
                    : isScanModelLoading || scanEngineStatus.loading
                    ? 'Memuat Model ONNX...'
                    : 'Engine Belum Siap'}
                </span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest border ${
                  isOnline
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400 border-amber-500/20'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
                  {isOnline ? 'Online' : 'Offline Lokal'}
                </span>
                {pendingOfflineCount > 0 && (
                  <button
                    type="button"
                    disabled={isSyncingOffline || !isOnline}
                    onClick={() => syncOfflineAttendanceNow()}
                    className="px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    {isSyncingOffline ? 'Menyinkronkan...' : `Sinkronkan (${pendingOfflineCount})`}
                  </button>
                )}
              </div>
            </div>

            {(!isScanEngineReady && !isScanModelLoading && !scanEngineStatus.loading) && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-[11px] font-bold text-rose-700 dark:text-rose-300">
                🛡️ Engine SFace ONNX belum siap ({scanEngineError || scanEngineStatus.error || 'Model belum terverifikasi'}). Presensi wajah diblokir.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Metode Verifikasi
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={currentUser?.role === 'Karyawan'}
                    onClick={() => setVerifyMode('1:N')}
                    className={`py-2 px-2 rounded-lg text-[10px] font-black uppercase border cursor-pointer disabled:opacity-60 ${
                      verifyMode === '1:N'
                        ? 'bg-brand-600 border-brand-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    1:N Otomatis
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerifyMode('1:1')}
                    className={`py-2 px-2 rounded-lg text-[10px] font-black uppercase border cursor-pointer ${
                      verifyMode === '1:1'
                        ? 'bg-brand-600 border-brand-600 text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    1:1 NIK
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                  Target Karyawan (Mode 1:1)
                </label>
                <select
                  value={selectedTargetNik}
                  disabled={verifyMode !== '1:1' || currentUser?.role === 'Karyawan'}
                  onChange={(e) => setSelectedTargetNik(e.target.value)}
                  className="p-2 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-semibold focus:outline-none disabled:opacity-50"
                >
                  <option value="">-- Pilih Karyawan 1:1 --</option>
                  {employees.map(emp => {
                    const sfaceReady = getEmployeeSfaceTemplates(emp).vectors.length > 0;
                    return (
                      <option key={emp.id} value={emp.nik}>
                        {emp.nama} ({emp.nik}) - {sfaceReady ? 'SFace Aktif' : 'Belum SFace'}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex items-end">
                <button type="button"
                  onClick={startScanning}
                  disabled={!isScanEngineReady || scanState === 'scanning'}
                  className="w-full bg-brand-600 hover:bg-brand-700 disabled:bg-slate-200 disabled:dark:bg-slate-700 disabled:text-slate-400 text-white font-black uppercase text-xs tracking-wider py-2.5 px-4 rounded-lg transition-all shadow-xs cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <Scan className="w-4 h-4" />
                  {!isScanEngineReady ? 'Engine Belum Siap' : scanState === 'scanning' ? 'Memverifikasi...' : 'Verifikasi Sekarang'}
                </button>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* RIGHT COLUMN: FACE REGISTRATION MENU (cols-5) */}
      <div className="lg:col-span-5 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
        
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-indigo-500" />
              Menu Registrasi Wajah Karyawan
            </h3>
            <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider mt-0.5">
              Daftarkan template SFace 128-d terkalibrasi (anti-duplikat NIK)
            </p>
          </div>
        </div>

        <div className="p-6 flex-1 flex flex-col gap-5">
          
          {/* List status registrations */}
          <div className="space-y-3">
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest">
              Daftar Biometrik Karyawan
            </label>

            <div className="divide-y divide-slate-100 dark:divide-slate-700 max-h-52 overflow-y-auto border border-slate-100 dark:border-slate-700 rounded-xl bg-slate-50/30 dark:bg-slate-900/10 p-2 space-y-1">
              {employees.map((emp) => {
                const tplInfo = getEmployeeSfaceTemplates(emp);
                const isSface = tplInfo.vectors.length > 0;
                const isLegacy = tplInfo.hasLegacyOnly;
                return (
                <div 
                  key={emp.id} 
                  onClick={() => {
                    if (regState !== 'scanning') {
                      setSelectedRegNik(emp.nik);
                      setRegPhoto(emp.facePhoto || '');
                      setRegErrorMsg(null);
                      startRegCam();
                    }
                  }}
                  className={`p-2 rounded-lg flex items-center justify-between gap-2 transition-all cursor-pointer border ${
                    selectedRegNik === emp.nik 
                      ? 'bg-indigo-50 border-indigo-200 dark:bg-indigo-950/20 dark:border-indigo-900/60' 
                      : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {emp.facePhoto ? (
                      <img 
                        src={emp.facePhoto} 
                        alt="Face Profile" 
                        className="w-8 h-8 rounded-full border border-slate-200 object-cover shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-bold text-slate-500 dark:text-slate-400 text-xs shrink-0">
                        {emp.nama.substring(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{emp.nama}</p>
                      <p className="text-[10px] font-mono text-slate-400">NIK: {emp.nik}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        stopRegCam();
                        setEnrollmentModalEmp(emp);
                      }}
                      className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white text-[8px] font-black uppercase tracking-wider cursor-pointer"
                      title="Registrasi 3 sudut (depan, kiri, kanan) dengan konsistensi SFace"
                    >
                      3-Pose
                    </button>
                    {isSface ? (
                      <span className="bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider inline-flex items-center gap-1">
                        <CheckCircle2 className="w-2.5 h-2.5" />
                        SFace
                      </span>
                    ) : isLegacy ? (
                      <span className="bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider">
                        Perlu Migrasi
                      </span>
                    ) : (
                      <span className="bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-wider">
                        Belum
                      </span>
                    )}
                  </div>
                </div>
              )})}
            </div>
          </div>

          {/* REGISTRATION AREA FRAME */}
          {selectedRegNik ? (
            <div className="border border-indigo-100 dark:border-indigo-950/45 rounded-2xl p-4 bg-indigo-50/20 dark:bg-indigo-950/5 space-y-3 animate-fade-in">
              
              <div className="flex items-center justify-between border-b border-indigo-50 dark:border-indigo-950/40 pb-3">
                <div>
                  <h4 className="text-xs font-black text-indigo-900 dark:text-indigo-400 uppercase tracking-wider">
                    Workspace Registrasi Cepat
                  </h4>
                  <p className="text-[10px] text-slate-400 font-bold mt-0.5 uppercase">
                    Karyawan: {employees.find(e => e.nik === selectedRegNik)?.nama}
                  </p>
                </div>
                <button type="button" 
                  onClick={() => {
                    setSelectedRegNik('');
                    stopRegCam();
                  }}
                  className="p-1 hover:bg-indigo-100/50 dark:hover:bg-indigo-950/50 rounded-full text-indigo-400 hover:text-indigo-600 transition-all cursor-pointer"
                >
                  <X className="w-4.5 h-4.5" />
                </button>
              </div>

              {/* Micro viewfinder registration frame */}
              <div className="relative w-40 h-40 mx-auto rounded-full bg-slate-950 border-2 border-indigo-500/20 overflow-hidden shadow-inner flex items-center justify-center">
                <video
                  ref={regVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover scale-x-[-1] ${regStream ? 'block' : 'hidden'}`}
                />

                {!regStream && regPhoto && (
                  <img
                    src={regPhoto}
                    alt="Captured face"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                )}

                {!regStream && !regPhoto && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4">
                    <Camera className="w-8 h-8 text-slate-700 animate-pulse mb-1" />
                    <span className="text-[8px] font-black text-slate-500 uppercase tracking-wider">Membuka Kamera...</span>
                  </div>
                )}

                <canvas
                  ref={regCanvasRef}
                  width={160}
                  height={160}
                  className="absolute inset-0 w-full h-full pointer-events-none"
                />
              </div>

              {regStream && regQualityReport && (
                <p className={`text-[10px] text-center font-bold ${regQualityReport.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                  {regQualityReport.guidanceMessage}
                </p>
              )}

              {regErrorMsg && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-[11px] font-bold text-rose-700 dark:text-rose-300">
                  {regErrorMsg}
                </div>
              )}

              {/* Capture & progress controls */}
              <div className="space-y-2">
                {regState === 'scanning' && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-bold text-indigo-700 dark:text-indigo-400 uppercase font-mono">
                      <span>Mengekstrak SFace 128-D...</span>
                      <span>{regProgress}%</span>
                    </div>
                    <div className="w-full h-1 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-brand-600 transition-all duration-150"
                        style={{ width: `${regProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {regState === 'done' && (
                  <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 rounded-xl text-center text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                    Template SFace Berhasil Terdaftar!
                  </div>
                )}

                {regState === 'idle' && (
                  <div className="space-y-2">
                    <button type="button"
                      onClick={handleRegisterFace}
                      disabled={!regStream}
                      className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-2 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Daftarkan Snapshot SFace
                    </button>
                    <button type="button"
                      onClick={() => {
                        const target = employees.find(e => e.nik === selectedRegNik) || null;
                        stopRegCam();
                        setEnrollmentModalEmp(target);
                      }}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-4 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      Buka Registrasi Multi-Sudut (Disarankan)
                    </button>
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-8 text-center bg-slate-50/20 dark:bg-slate-900/10">
              <Camera className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide font-mono">
                Pilih Karyawan di Atas
              </p>
              <p className="text-[10px] text-slate-400 max-w-xs mx-auto mt-1 uppercase font-semibold leading-relaxed">
                Klik nama karyawan atau tombol 3-Pose pada daftar di atas untuk mendaftarkan template SFace 128-D tervalidasi.
              </p>
            </div>
          )}

        </div>
      </div>
    </div>
  )}

      {/* MODAL: TAMBAH / EDIT CATATAN ABSENSI */}
      {(isAddOpen || isEditOpen) && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-xl border border-slate-100 dark:border-slate-700 flex flex-col max-h-[90vh]">
            
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/30">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-5 h-5 text-brand-500" />
                {isAddOpen ? 'Catat Absen Manual Baru' : 'Koreksi Log Absensi'}
              </h3>
              <button type="button" 
                onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <form onSubmit={isAddOpen ? handleSaveAdd : handleSaveEdit} className="flex flex-col flex-1 overflow-hidden">
              <div className="overflow-y-auto p-6 space-y-4 flex-1 text-sm">
              
              {formError && (
                <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 p-3.5 rounded-xl border border-red-100 dark:border-red-900/30 text-xs flex gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="font-medium">{formError}</span>
                </div>
              )}

              {/* Karyawan & Tanggal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Pilih Karyawan *</label>
                  <select
                    disabled={isEditOpen}
                    value={formData.nik}
                    onChange={(e) => setFormData(prev => ({ ...prev, nik: e.target.value }))}
                    className="p-2 w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-brand-500 disabled:opacity-60"
                  >
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.nik}>{emp.nik} - {emp.nama}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Tanggal Absensi *</label>
                  <input
                    type="date"
                    required
                    disabled={isEditOpen}
                    value={formData.tanggal}
                    onChange={(e) => setFormData(prev => ({ ...prev, tanggal: e.target.value }))}
                    className="p-2 w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-mono font-semibold focus:outline-none"
                  />
                </div>
              </div>

              {/* Kategori Presensi Kerja */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  Kategori Presensi Kerja *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                  {WORK_ATTENDANCE_CATEGORIES.map((cat) => {
                    const isSelected = formData.status === cat.status || (cat.kategoriIjin && formData.kategoriIjin === cat.kategoriIjin);
                    return (
                      <button
                        type="button"
                        key={cat.id}
                        onClick={() => setFormData(prev => ({ 
                          ...prev, 
                          status: cat.status, 
                          kategoriIjin: cat.kategoriIjin || (cat.status === 'Hadir' ? '' : cat.label) 
                        }))}
                        title={cat.desc}
                        className={`p-2 rounded-xl text-xs font-bold text-left border cursor-pointer transition-all flex flex-col justify-between gap-1 ${
                          isSelected
                            ? 'bg-brand-600 border-brand-600 text-white shadow-md ring-2 ring-brand-300 dark:ring-brand-900'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <span className="font-extrabold tracking-tight">{cat.label}</span>
                        <span className={`text-[10px] leading-tight opacity-80 line-clamp-1 ${isSelected ? 'text-brand-100' : 'text-slate-500 dark:text-slate-400'}`}>
                          {cat.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Kondisional Hadir */}
              {formData.status === 'Hadir' ? (
                <div className="space-y-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 transition-all">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-0.5 uppercase">Jam Masuk</label>
                      <input
                        type="text"
                        placeholder="08:00"
                        value={formData.jamMasuk}
                        onChange={(e) => setFormData(prev => ({ ...prev, jamMasuk: e.target.value }))}
                        className="p-1.5 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-center font-mono text-xs text-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-0.5 uppercase">Istirahat Mulai</label>
                      <input
                        type="text"
                        placeholder="12:00"
                        value={formData.jamIstirahat}
                        onChange={(e) => setFormData(prev => ({ ...prev, jamIstirahat: e.target.value }))}
                        className="p-1.5 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-center font-mono text-xs text-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-0.5 uppercase">Istirahat Selesai</label>
                      <input
                        type="text"
                        placeholder="13:00"
                        value={formData.jamKembali}
                        onChange={(e) => setFormData(prev => ({ ...prev, jamKembali: e.target.value }))}
                        className="p-1.5 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-center font-mono text-xs text-slate-800 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 mb-0.5 uppercase">Jam Keluar</label>
                      <input
                        type="text"
                        placeholder="17:00"
                        value={formData.jamKeluar}
                        onChange={(e) => setFormData(prev => ({ ...prev, jamKeluar: e.target.value }))}
                        className="p-1.5 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-center font-mono text-xs text-slate-800 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Durasi Lembur (Jam)</label>
                      <input
                        type="number"
                        min={0}
                        max={8}
                        value={formData.jamLembur}
                        onChange={(e) => setFormData(prev => ({ ...prev, jamLembur: Number(e.target.value) }))}
                        className="p-1.5 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Lembur Saat Istirahat?</label>
                      <select
                        value={formData.lemburIstirahat}
                        onChange={(e) => setFormData(prev => ({ ...prev, lemburIstirahat: Number(e.target.value) }))}
                        className="p-1.5 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-semibold"
                      >
                        <option value={0}>Tidak (Normal Istirahat)</option>
                        <option value={1}>Ya (Kerja Saat Istirahat)</option>
                      </select>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 transition-all">
                  {formData.status !== 'Alpha' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Kategori Keterangan *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Surat Dokter Terlampir, Ijin Keluarga"
                        value={formData.kategoriIjin}
                        onChange={(e) => setFormData(prev => ({ ...prev, kategoriIjin: e.target.value }))}
                        className="p-2 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Catatan Keterangan Detail</label>
                    <textarea
                      placeholder="e.g. Mengikuti prosesi wisuda anak kandung / Sakit flu demam bedrest"
                      value={formData.keterangan}
                      onChange={(e) => setFormData(prev => ({ ...prev, keterangan: e.target.value }))}
                      rows={2}
                      className="p-2 w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-sm"
                    />
                  </div>
                </div>
              )}

            
</div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 flex justify-end gap-3 rounded-b-2xl">
              <button type="button"
                onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}
                className="px-4 py-2 text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button type="submit"
                className="px-5 py-2 text-sm font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg shadow-sm transition-all cursor-pointer"
              >
                Simpan Absensi
              </button>
            </div>
            </form>

          </div>
        </div>
      )}



      {/* Batch Manual Absensi Modal */}
      {isBatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-gradient-to-r from-emerald-600/10 via-teal-600/5 to-transparent">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <CheckCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    Absen Manual Massal — Semua HADIR
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Satu kali klik untuk menerapkan status HADIR kepada karyawan terfilter
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Body */}
            <div className="p-6 space-y-5 overflow-y-auto text-sm">
              {/* Summary Box */}
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 text-emerald-900 dark:text-emerald-300 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <span>Daftar Karyawan Terfilter</span>
                  <span className="bg-emerald-600 text-white px-2 py-0.5 rounded-full text-[11px] font-mono font-extrabold">
                    {filteredAttendance.length} Karyawan
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div>
                    <span className="opacity-70">Periode Tanggal:</span> <strong className="font-mono">{startDate === endDate ? startDate : `${startDate} s/d ${endDate}`}</strong>
                  </div>
                  <div>
                    <span className="opacity-70">Divisi:</span> <strong>{departmentFilter === 'ALL' ? 'Semua Divisi' : departmentFilter}</strong>
                  </div>
                </div>
              </div>

              {/* Time Configuration */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  Pengaturan Jam Kerja Standar
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Jam Masuk</label>
                    <input
                      type="text"
                      value={batchSettings.jamMasuk}
                      onChange={(e) => setBatchSettings(prev => ({ ...prev, jamMasuk: e.target.value }))}
                      className="p-2 w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-center text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Istirahat</label>
                    <input
                      type="text"
                      value={batchSettings.jamIstirahat}
                      onChange={(e) => setBatchSettings(prev => ({ ...prev, jamIstirahat: e.target.value }))}
                      className="p-2 w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-center text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Kembali</label>
                    <input
                      type="text"
                      value={batchSettings.jamKembali}
                      onChange={(e) => setBatchSettings(prev => ({ ...prev, jamKembali: e.target.value }))}
                      className="p-2 w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-center text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Jam Keluar</label>
                    <input
                      type="text"
                      value={batchSettings.jamKeluar}
                      onChange={(e) => setBatchSettings(prev => ({ ...prev, jamKeluar: e.target.value }))}
                      className="p-2 w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-mono text-center text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              {/* Target Scope Options */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  Target Penerapan
                </label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors">
                    <input
                      type="radio"
                      name="targetScope"
                      checked={batchSettings.targetScope === 'all_filtered'}
                      onChange={() => setBatchSettings(prev => ({ ...prev, targetScope: 'all_filtered' }))}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Terapkan ke Semua Karyawan dalam Filter ({filteredAttendance.length})
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Memperbarui semua {filteredAttendance.length} karyawan terfilter menjadi HADIR dengan jam kerja di atas.
                      </div>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors">
                    <input
                      type="radio"
                      name="targetScope"
                      checked={batchSettings.targetScope === 'only_not_hadir'}
                      onChange={() => setBatchSettings(prev => ({ ...prev, targetScope: 'only_not_hadir' }))}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <div>
                      <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        Hanya Karyawan Belum Absen / Belum Hadir
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Hanya mengisi kehadiran bagi yang belum ada jam masuk atau belum berstatus Hadir.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Keterangan */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Catatan Keterangan Absen Massal</label>
                <input
                  type="text"
                  value={batchSettings.keterangan}
                  onChange={(e) => setBatchSettings(prev => ({ ...prev, keterangan: e.target.value }))}
                  className="p-2 w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white"
                  placeholder="Keterangan..."
                />
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIsBatchModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isBatchProcessing || filteredAttendance.length === 0}
                onClick={() => handleExecuteBatchHadir()}
                className="px-5 py-2.5 text-xs font-black uppercase tracking-wider bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                <CheckCheck className="w-4 h-4" />
                <span>⚡ Terapkan HADIR ({filteredAttendance.length} Karyawan)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ImportAbsensiModal isOpen={isImportOpen} onClose={() => setIsImportOpen(false)} />
      <ImportRekapAbsensiModal
        isOpen={isImportRekapOpen}
        onClose={() => setIsImportRekapOpen(false)}
        onImportSuccess={(bukaBuku, tutupBuku) => {
          setStartDate(bukaBuku);
          setEndDate(tutupBuku);
          setCurrentPage(1);
        }}
      />

      {enrollmentModalEmp && (
        <FaceEnrollmentModal
          isOpen={!!enrollmentModalEmp}
          employee={enrollmentModalEmp}
          allEmployees={employees}
          onClose={() => setEnrollmentModalEmp(null)}
          onSaveEnrollment={(updatedEmp, summaryNote) => {
            updateEmployee(updatedEmp);
            logBiometricAudit({
              action: 'ENROLL',
              outcome: 'SUCCESS',
              employeeId: updatedEmp.id,
              nik: updatedEmp.nik,
              nama: updatedEmp.nama,
              reasonCode: 'ENROLL_MULTI_POSE',
              similarityScore: updatedEmp.biometricMetadata?.consistencyScore || 1,
              livenessScore: 100,
              livenessPassed: true,
              qualityScore: updatedEmp.biometricMetadata?.qualityScore || 90,
              modelVersion: BIOMETRIC_MODEL_VERSION,
              message: summaryNote
            });
            setEnrollmentModalEmp(null);
          }}
        />
      )}
    </div>
  );
}
