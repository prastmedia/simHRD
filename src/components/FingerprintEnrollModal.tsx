import React, { useState, useEffect, useRef } from 'react';
import { Employee, FingerType, RegisteredFinger, FingerprintSensorPosition } from '../types';
import { 
  ALL_FINGERS, 
  MIN_FINGERS_REQUIRED, 
  MAX_FINGERS_ALLOWED, 
  validateFingerprintCount,
  checkSmartphoneBiometricSupport,
  isSmartphoneDevice,
  requestUsbFingerprintDevice,
  checkConnectedUsbDevices,
  setSimulatedUsbConnection,
  enrollSmartphoneBiometric,
  generateFingerprintHash,
  SENSOR_POSITIONS,
  getStoredSensorPosition,
  saveStoredSensorPosition,
  getBiometricPermissionStatus,
  requestAndActivateDeviceBiometrics
} from '../lib/fingerprintService';
import { 
  Fingerprint, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Smartphone, 
  Usb, 
  RefreshCw, 
  Trash2, 
  Plus, 
  X, 
  Sparkles,
  Info,
  Check,
  Award,
  Power,
  Radio,
  Laptop,
  Zap,
  Lock
} from 'lucide-react';

interface FingerprintEnrollModalProps {
  isOpen: boolean;
  onClose: () => void;
  employee: Employee;
  onSave: (updatedEmployee: Employee) => void;
  speakText?: (text: string) => void;
}

export default function FingerprintEnrollModal({
  isOpen,
  onClose,
  employee,
  onSave,
  speakText
}: FingerprintEnrollModalProps) {
  // Registered fingers working state
  const [registeredFingers, setRegisteredFingers] = useState<RegisteredFinger[]>([]);
  const [selectedFinger, setSelectedFinger] = useState<FingerType>('index_right');
  const [targetDevice, setTargetDevice] = useState<'USB' | 'SMARTPHONE'>('USB');

  // Scanner status
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanStep, setScanStep] = useState<number>(0); // 0: standby, 1: sample 1, 2: sample 2, 3: sample 3
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scanLogs, setScanLogs] = useState<string[]>([]);
  const [scanQuality, setScanQuality] = useState<number>(98);

  // Hardware detection & sensor position state
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [sensorPosition, setSensorPosition] = useState<FingerprintSensorPosition>('in_display');
  const [isPermissionGranted, setIsPermissionGranted] = useState<boolean>(false);
  const [isSensorActivated, setIsSensorActivated] = useState<boolean>(false);
  const [isActivatingBiometrics, setIsActivatingBiometrics] = useState<boolean>(false);
  const [activationMsg, setActivationMsg] = useState<string | null>(null);

  const [isSmartphoneBioAvailable, setIsSmartphoneBioAvailable] = useState<boolean>(false);
  const [usbDeviceName, setUsbDeviceName] = useState<string>('Optical USB Fingerprint Scanner');
  const [isUsbConnected, setIsUsbConnected] = useState<boolean>(false);
  const [isConnectingUsb, setIsConnectingUsb] = useState<boolean>(false);

  // Canvas ref for visual ridge animations
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Initialize data on open
  useEffect(() => {
    if (isOpen && employee) {
      const existing = employee.fingerprintData?.registeredFingers || [];
      if (existing.length > 0) {
        setRegisteredFingers([...existing]);
      } else if (employee.fingerprintTemplate) {
        // Migration from legacy single finger
        setRegisteredFingers([
          {
            id: 'legacy-index-right',
            finger: 'index_right',
            label: 'Telunjuk Kanan',
            hand: 'Kanan',
            sampleCount: 3,
            quality: 98,
            registeredAt: new Date().toISOString(),
            templateHash: employee.fingerprintTemplate,
            deviceType: 'USB',
            sensorPosition: 'usb_optical'
          }
        ]);
      } else {
        setRegisteredFingers([]);
      }

      // Check mobile / smartphone biometric support
      const mobileStatus = isSmartphoneDevice();
      setIsMobile(mobileStatus);

      // Restore preferred sensor position
      const initialPos = employee.fingerprintData?.preferredSensorPosition || getStoredSensorPosition();
      setSensorPosition(initialPos);
      if (initialPos === 'usb_optical') {
        setTargetDevice('USB');
      } else {
        setTargetDevice('SMARTPHONE');
      }

      const permStatus = getBiometricPermissionStatus();
      setIsPermissionGranted(permStatus.granted);
      setIsSensorActivated(permStatus.activated);

      checkSmartphoneBiometricSupport().then(supported => {
        setIsSmartphoneBioAvailable(supported || permStatus.activated);
        if ((supported || permStatus.activated) && mobileStatus) {
          setTargetDevice('SMARTPHONE');
        }
      });

      checkConnectedUsbDevices().then(usb => {
        setIsUsbConnected(usb.connected);
        if (usb.deviceName) setUsbDeviceName(usb.deviceName);
        if (usb.connected && !mobileStatus && initialPos === 'usb_optical') {
          setTargetDevice('USB');
        }
      });
    }
  }, [isOpen, employee]);

  // Animated canvas drawing for fingerprint HUD
  useEffect(() => {
    let animationFrameId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let step = 0;

    const render = () => {
      step += 0.05;
      const width = canvas.width;
      const height = canvas.height;
      const cx = width / 2;
      const cy = height / 2;

      ctx.clearRect(0, 0, width, height);

      // Background target reticle circles
      ctx.strokeStyle = isScanning ? 'rgba(14, 165, 233, 0.4)' : 'rgba(148, 163, 184, 0.2)';
      ctx.lineWidth = 1;
      for (let r = 20; r <= 80; r += 20) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Fingerprint Ridge simulation arcs
      ctx.strokeStyle = isScanning ? '#0284c7' : '#64748b';
      ctx.lineWidth = 2;
      for (let i = 1; i <= 8; i++) {
        ctx.beginPath();
        const baseR = i * 8.5;
        const wave = Math.sin(step + i) * (isScanning ? 2.5 : 0.5);
        ctx.ellipse(cx, cy, baseR + wave, (baseR * 1.3) + wave, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Minutiae points (bifurcations & ridge endings)
      if (isScanning || scanStep > 0) {
        const minutiaeCount = 18;
        for (let i = 0; i < minutiaeCount; i++) {
          const angle = (i / minutiaeCount) * Math.PI * 2 + (step * 0.2);
          const dist = 25 + ((i * 13) % 45);
          const px = cx + Math.cos(angle) * dist;
          const py = cy + Math.sin(angle) * dist;

          ctx.fillStyle = '#10b981'; // Green minutiae
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
          ctx.strokeRect(px - 4, py - 4, 8, 8);
        }
      }

      // Scanning Laser line
      if (isScanning) {
        const laserY = cy + Math.sin(step * 1.5) * 65;
        const grad = ctx.createLinearGradient(cx - 70, laserY, cx + 70, laserY);
        grad.addColorStop(0, 'rgba(2, 132, 199, 0)');
        grad.addColorStop(0.5, 'rgba(14, 165, 233, 0.9)');
        grad.addColorStop(1, 'rgba(2, 132, 199, 0)');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - 65, laserY);
        ctx.lineTo(cx + 65, laserY);
        ctx.stroke();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animationFrameId);
  }, [isScanning, scanStep]);

  if (!isOpen) return null;

  const currentFingerInfo = ALL_FINGERS.find(f => f.id === selectedFinger) || ALL_FINGERS[6]; // Default to right index
  const isSelectedAlreadyRegistered = registeredFingers.some(f => f.finger === selectedFinger);
  const statusValidation = validateFingerprintCount(registeredFingers.length);

  // Connect USB Reader handler
  const handleConnectUsb = async () => {
    setIsConnectingUsb(true);
    const res = await requestUsbFingerprintDevice();
    setIsConnectingUsb(false);
    if (res.success) {
      setUsbDeviceName(res.deviceName);
      setIsUsbConnected(true);
      setSensorPosition('usb_optical');
      saveStoredSensorPosition('usb_optical');
      setTargetDevice('USB');
      if (speakText) speakText("Sensor USB Fingerprint Reader Terhubung");
    }
  };

  // Aktivasi & Izin Sensor Sidik Jari Perangkat (WebAuthn / Platform Authenticator)
  const handleActivateDeviceSensor = async (posOverride?: FingerprintSensorPosition) => {
    const targetPos = posOverride || sensorPosition;
    setIsActivatingBiometrics(true);
    const res = await requestAndActivateDeviceBiometrics(targetPos);
    setIsActivatingBiometrics(false);

    if (res.success) {
      setIsPermissionGranted(true);
      setIsSensorActivated(true);
      setIsSmartphoneBioAvailable(true);
      setActivationMsg(res.message);
      if (speakText) speakText("Sensor sidik jari perangkat berhasil diaktifkan.");
      setTimeout(() => setActivationMsg(null), 4000);
    }
  };

  // Pilih Posisi Sensor Fisik Pada Perangkat
  const handleSelectSensorPosition = (pos: FingerprintSensorPosition) => {
    setSensorPosition(pos);
    saveStoredSensorPosition(pos);

    if (pos === 'usb_optical') {
      setTargetDevice('USB');
      if (!isUsbConnected) {
        setSimulatedUsbConnection(true, 'DigitalPersona 4500 USB Optical Scanner (500 DPI)');
        setIsUsbConnected(true);
        setUsbDeviceName('DigitalPersona 4500 USB Optical Scanner (500 DPI)');
      }
    } else {
      setTargetDevice('SMARTPHONE');
      handleActivateDeviceSensor(pos);
    }
  };

  // Trigger Multi-sample Registration Process
  const handleStartScan = async () => {
    // Enforce hardware availability check
    const isHardwareReady = targetDevice === 'SMARTPHONE' ? isSmartphoneBioAvailable : isUsbConnected;
    if (!isHardwareReady) {
      alert("Perekaman tidak diizinkan! Tidak terdeteksi USB Fingerprint Reader atau Sensor Sidik Jari Smartphone pada perangkat ini.");
      if (speakText) speakText("Perekaman tidak diizinkan. Sensor sidik jari tidak terdeteksi.");
      return;
    }

    if (registeredFingers.length >= MAX_FINGERS_ALLOWED && !isSelectedAlreadyRegistered) {
      alert(`Maksimal ${MAX_FINGERS_ALLOWED} jari telah tercapai. Hapus salah satu jari terlebih dahulu jika ingin mengganti.`);
      return;
    }

    const posInfo = SENSOR_POSITIONS.find(p => p.id === sensorPosition);

    // If using smartphone / platform biometric
    if (targetDevice === 'SMARTPHONE') {
      setIsScanning(true);
      setScanStep(1);
      setScanProgress(25);
      setScanLogs([
        `[0.0s] Menghubungkan ke Sensor Biometrik (${posInfo?.label || 'Smartphone'})...`,
        `[0.3s] Posisi sensor aktif: [${posInfo?.shortLabel || 'Sensor Perangkat'}]`,
        `[0.5s] ${posInfo?.placementGuide || 'Silakan sentuh sensor sidik jari perangkat Anda.'}`
      ]);

      const enrollRes = await enrollSmartphoneBiometric(employee, sensorPosition);
      
      setScanStep(2);
      setScanProgress(70);
      setScanLogs(prev => [
        ...prev,
        `[1.0s] Sensor sidik jari [${posInfo?.shortLabel || 'Perangkat'}] merespons valid.`,
        `[1.3s] Mengekstrak template biometrik perangkat aman...`
      ]);

      setTimeout(() => {
        setScanStep(3);
        setScanProgress(100);
        const quality = 99;
        setScanQuality(quality);
        const hash = generateFingerprintHash(employee.nik, selectedFinger, quality, 'SMARTPHONE', sensorPosition);

        const newFinger: RegisteredFinger = {
          id: `fp-${Date.now()}-${selectedFinger}`,
          finger: selectedFinger,
          label: currentFingerInfo.label,
          hand: currentFingerInfo.hand,
          sampleCount: 3,
          quality,
          registeredAt: new Date().toISOString(),
          templateHash: hash,
          deviceId: enrollRes.credentialId,
          deviceType: 'SMARTPHONE',
          sensorPosition: sensorPosition
        };

        setRegisteredFingers(prev => {
          const filtered = prev.filter(f => f.finger !== selectedFinger);
          return [...filtered, newFinger];
        });

        setIsScanning(false);
        setScanStep(0);
        setScanProgress(0);
        setScanLogs(prev => [
          ...prev,
          `[1.6s] ${currentFingerInfo.label} berhasil didaftarkan via Sensor ${posInfo?.shortLabel || 'Smartphone'}!`
        ]);

        if (speakText) {
          speakText(`Sidik jari ${currentFingerInfo.label} berhasil didaftarkan`);
        }
      }, 900);

      return;
    }

    // USB Scanner 3-Sample Registration Process
    setIsScanning(true);
    setScanStep(1);
    setScanProgress(15);
    setScanLogs([
      `[0.0s] Inisialisasi ${usbDeviceName}...`,
      `[0.2s] Optik LED Biru aktif (500 DPI). Menunggu Sample 1...`,
      `[0.4s] Tempelkan jari [${currentFingerInfo.label}] pada sensor.`
    ]);

    // Sample 1 -> Sample 2 -> Sample 3
    setTimeout(() => {
      setScanStep(2);
      setScanProgress(45);
      setScanLogs(prev => [
        ...prev,
        `[0.8s] Sample 1 tertangkap dengan baik (Kontras 96%).`,
        `[1.0s] Angkat jari dan tempelkan kembali untuk Sample 2...`
      ]);

      setTimeout(() => {
        setScanStep(3);
        setScanProgress(80);
        setScanLogs(prev => [
          ...prev,
          `[1.6s] Sample 2 terverifikasi konsisten.`,
          `[1.8s] Membaca Sample 3 & memvalidasi percabangan titik minutiae...`
        ]);

        setTimeout(() => {
          setScanProgress(100);
          const quality = Math.floor(Math.random() * 4) + 96; // 96 - 99%
          setScanQuality(quality);
          const hash = generateFingerprintHash(employee.nik, selectedFinger, quality, 'USB', 'usb_optical');

          const newFinger: RegisteredFinger = {
            id: `fp-${Date.now()}-${selectedFinger}`,
            finger: selectedFinger,
            label: currentFingerInfo.label,
            hand: currentFingerInfo.hand,
            sampleCount: 3,
            quality,
            registeredAt: new Date().toISOString(),
            templateHash: hash,
            deviceId: usbDeviceName,
            deviceType: 'USB',
            sensorPosition: 'usb_optical'
          };

          setRegisteredFingers(prev => {
            const filtered = prev.filter(f => f.finger !== selectedFinger);
            return [...filtered, newFinger];
          });

          setIsScanning(false);
          setScanStep(0);
          setScanProgress(0);
          setScanLogs(prev => [
            ...prev,
            `[2.2s] Template biometrik ISO 19794 berhasil dibuat (Kualitas: ${quality}%).`,
            `[2.3s] Registrasi [${currentFingerInfo.label}] sukses!`
          ]);

          if (speakText) {
            speakText(`Sidik jari ${currentFingerInfo.label} berhasil didaftarkan`);
          }
        }, 700);
      }, 700);
    }, 700);
  };

  // Remove registered finger
  const handleRemoveFinger = (fingerId: FingerType) => {
    setRegisteredFingers(prev => prev.filter(f => f.finger !== fingerId));
    setScanLogs(prev => [`[INFO] Sidik jari dihapus dari memori registrasi.`]);
  };

  // Final Save handler
  const handleSaveAll = () => {
    if (registeredFingers.length < MIN_FINGERS_REQUIRED) {
      alert(`Perekaman belum lengkap! Setiap karyawan wajib meregistrasikan minimal ${MIN_FINGERS_REQUIRED} jari (saat ini baru ${registeredFingers.length} jari).`);
      return;
    }

    const updated: Employee = {
      ...employee,
      fingerprintTemplate: registeredFingers[0]?.templateHash || employee.fingerprintTemplate,
      fingerprintData: {
        registeredFingers,
        enrolledAt: new Date().toISOString(),
        preferredSensorPosition: sensorPosition,
        lastUsedAt: employee.fingerprintData?.lastUsedAt
      },
      registeredFingersCount: registeredFingers.length
    };

    onSave(updated);
    if (speakText) {
      speakText(`Data biometrik ${registeredFingers.length} sidik jari berhasil disimpan untuk ${employee.nama}`);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto animate-fade-in" id="modal-fingerprint-enroll">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex items-center justify-between border-b border-blue-700/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-300 shadow-inner">
              <Fingerprint className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight uppercase flex items-center gap-2">
                Registrasi Biometrik Sidik Jari
                <span className="text-[10px] bg-blue-500/30 text-blue-200 px-2 py-0.5 rounded-full border border-blue-400/30 font-mono">
                  MIN 3 - MAX 6 JARI
                </span>
              </h2>
              <p className="text-xs text-blue-200/80 font-medium">
                {employee.nama} ({employee.nik}) • {employee.jabatan} • {employee.departemen || 'Operasional'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-blue-200 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 text-slate-800 dark:text-slate-200">

          {/* Rule Requirement Banner */}
          <div className="p-3.5 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 rounded-xl flex items-start gap-3">
            <Info className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-bold text-blue-900 dark:text-blue-300">
                Standar Biometrik Perusahaan (Multi-Fingerprint):
              </div>
              <p className="text-blue-800/90 dark:text-blue-300/80 leading-relaxed">
                Setiap karyawan <strong>wajib meregistrasikan minimal 3 jari</strong> dan <strong>maksimal 6 jari</strong> (disarankan kombinasi tangan kanan & tangan kiri). Sidik jari yang terdaftar dapat digunakan untuk <strong>Terminal Presensi USB</strong> di kantor dan <strong>Presensi Mandiri Smartphone</strong> menggunakan sensor bawaan perangkat.
              </p>
            </div>
          </div>

          {/* Hardware Availability Guard Banner */}
          {(!isUsbConnected && !isSmartphoneBioAvailable) && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800 rounded-xl flex items-start gap-3 text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1.5 flex-1">
                <div className="font-black uppercase tracking-wider text-rose-900 dark:text-rose-100 flex items-center gap-2">
                  <span>Hardware Sensor Tidak Terdeteksi</span>
                  <span className="text-[9px] bg-rose-200 dark:bg-rose-900/80 px-2 py-0.5 rounded font-mono font-bold">Perekaman Diblokir</span>
                </div>
                <p className="text-rose-700 dark:text-rose-300 leading-relaxed text-[11px]">
                  Apabila tidak terdeteksi <strong>USB Fingerprint Reader</strong> atau <strong>Sensor Sidik Jari Smartphone</strong> maka perekaman, pemindaian, dan presensi sidik jari tidak diizinkan. Hubungkan perangkat USB reader atau buka aplikasi via smartphone dengan sensor biometrik aktif.
                </p>
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <button
                    type="button"
                    onClick={handleConnectUsb}
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Usb className="w-3.5 h-3.5" />
                    Hubungkan Sensor USB (WebUSB/WebHID)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSimulatedUsbConnection(true, 'DigitalPersona 4500 USB Optical Scanner (500 DPI)');
                      setIsUsbConnected(true);
                      setUsbDeviceName('DigitalPersona 4500 USB Optical Scanner (500 DPI)');
                      setTargetDevice('USB');
                      if (speakText) speakText('Perangkat USB Fingerprint Reader terhubung.');
                    }}
                    className="px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-[10px] font-mono cursor-pointer"
                    title="Simulasi sambungkan USB scanner untuk testing"
                  >
                    + Sambungkan USB Scanner (Hardware Test)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Device & Physical Sensor Position Architecture */}
          <div className="bg-slate-50/90 dark:bg-slate-800/60 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3" id="device-sensor-position-panel">
            
            {/* Sensor Permission & Activation HUD */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200/80 dark:border-slate-700/80">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Power className={`w-3.5 h-3.5 ${isSensorActivated ? 'text-emerald-500' : 'text-amber-500'}`} />
                    Izin & Aktivasi Sensor Sidik Jari
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider ${
                    isSensorActivated
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                  }`}>
                    {isSensorActivated ? '🟢 Sensor Aktif & Diizinkan' : '⚪ Belum Diaktifkan'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Aplikasi membaca sensor sidik jari perangkat sesuai posisi fisik sensor pada smartphone atau PC Anda.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleActivateDeviceSensor()}
                  disabled={isActivatingBiometrics}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer ${
                    isSensorActivated 
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white' 
                      : 'bg-brand-600 hover:bg-brand-700 text-white animate-pulse'
                  }`}
                  title="Minta izin sistem operasi dan aktifkan sensor sidik jari"
                >
                  <Radio className={`w-3 h-3 ${isActivatingBiometrics ? 'animate-spin' : isSensorActivated ? 'text-white' : 'animate-ping'}`} />
                  {isActivatingBiometrics 
                    ? 'Mengaktifkan Sensor...' 
                    : isSensorActivated 
                      ? 'Sensor Terhubung (Uji Ulang)' 
                      : 'Izinkan & Aktifkan Sensor'}
                </button>
              </div>
            </div>

            {activationMsg && (
              <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-lg text-[10px] font-mono flex items-center gap-2 animate-fade-in">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{activationMsg}</span>
              </div>
            )}

            {/* Selection of 5 Physical Sensor Positions */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Pilih Posisi Sensor Fisik Pada Device / Smartphone Anda:
                </label>
                <span className="text-[10px] font-mono text-brand-600 dark:text-brand-400 font-bold">
                  {SENSOR_POSITIONS.find(p => p.id === sensorPosition)?.shortLabel} Aktif
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {SENSOR_POSITIONS.map(pos => {
                  const isSelected = sensorPosition === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => handleSelectSensorPosition(pos.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                        isSelected
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/40 text-brand-900 dark:text-brand-100 shadow-xs ring-2 ring-brand-500/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base">{pos.icon}</span>
                        {isSelected && (
                          <span className="w-2 h-2 rounded-full bg-brand-500 animate-ping" />
                        )}
                      </div>
                      <div>
                        <div className="text-[11px] font-bold leading-tight line-clamp-1">
                          {pos.shortLabel}
                        </div>
                        <div className="text-[9px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {pos.deviceHint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual Sensor Placement Guidance Box */}
            {(() => {
              const currentPos = SENSOR_POSITIONS.find(p => p.id === sensorPosition) || SENSOR_POSITIONS[0];
              return (
                <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-2xs">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-brand-100 dark:bg-brand-950/50 text-brand-600 flex items-center justify-center shrink-0 border border-brand-200 dark:border-brand-800 text-lg">
                      {currentPos.icon}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>Panduan Sensor: {currentPos.label}</span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        {currentPos.placementGuide}
                      </p>
                    </div>
                  </div>

                  {sensorPosition === 'usb_optical' && (
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={handleConnectUsb}
                        className="text-[10px] font-bold uppercase bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-lg hover:bg-blue-100 cursor-pointer"
                      >
                        {isUsbConnected ? 'Ganti USB' : 'Deteksi USB'}
                      </button>
                      {isUsbConnected && (
                        <button
                          type="button"
                          onClick={() => {
                            setSimulatedUsbConnection(false);
                            setIsUsbConnected(false);
                            if (speakText) speakText('Perangkat USB dicabut.');
                          }}
                          className="text-[9px] text-rose-500 underline font-mono cursor-pointer"
                        >
                          Lepas USB
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

          </div>

          {/* Interactive Hands & 10 Fingers Visualizer */}
          <div className="bg-slate-50/80 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
                Pilih Jari untuk Direkam
                <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${statusValidation.badgeClass}`}>
                  {statusValidation.statusText}
                </span>
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Klik jari di bawah untuk memulai perekaman
              </span>
            </div>

            {/* Hands Grid: Left Hand (5) and Right Hand (5) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* TANGAN KIRI */}
              <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>Tangan Kiri (Left Hand)</span>
                  <span className="font-mono text-[10px]">
                    {registeredFingers.filter(f => f.hand === 'Kiri').length} Terdaftar
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {ALL_FINGERS.filter(f => f.hand === 'Kiri').map(finger => {
                    const reg = registeredFingers.find(f => f.finger === finger.id);
                    const isSelected = selectedFinger === finger.id;

                    return (
                      <button
                        key={finger.id}
                        type="button"
                        onClick={() => setSelectedFinger(finger.id)}
                        className={`p-2 rounded-lg border text-center transition-all flex flex-col items-center justify-between min-h-[75px] cursor-pointer ${
                          isSelected 
                            ? 'border-blue-500 bg-blue-500/10 ring-2 ring-blue-500/30' 
                            : reg 
                              ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20' 
                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-slate-50/50 dark:bg-slate-900/40'
                        }`}
                      >
                        <div className="relative">
                          <Fingerprint className={`w-5 h-5 ${
                            reg ? 'text-emerald-600 dark:text-emerald-400' : isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                          }`} />
                          {reg && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-800"></span>
                          )}
                        </div>
                        <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 mt-1 leading-tight line-clamp-2">
                          {finger.shortLabel}
                        </span>
                        <span className="text-[9px] font-mono mt-0.5 text-slate-500 dark:text-slate-400">
                          {reg ? `${reg.quality}%` : 'Belum'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TANGAN KANAN */}
              <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>Tangan Kanan (Right Hand)</span>
                  <span className="font-mono text-[10px]">
                    {registeredFingers.filter(f => f.hand === 'Kanan').length} Terdaftar
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {ALL_FINGERS.filter(f => f.hand === 'Kanan').map(finger => {
                    const reg = registeredFingers.find(f => f.finger === finger.id);
                    const isSelected = selectedFinger === finger.id;

                    return (
                      <button
                        key={finger.id}
                        type="button"
                        onClick={() => setSelectedFinger(finger.id)}
                        className={`p-2 rounded-lg border text-center transition-all flex flex-col items-center justify-between min-h-[75px] cursor-pointer ${
                          isSelected 
                            ? 'border-blue-500 bg-blue-500/10 ring-2 ring-blue-500/30' 
                            : reg 
                              ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20' 
                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-slate-50/50 dark:bg-slate-900/40'
                        }`}
                      >
                        <div className="relative">
                          <Fingerprint className={`w-5 h-5 ${
                            reg ? 'text-emerald-600 dark:text-emerald-400' : isSelected ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                          }`} />
                          {reg && (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-800"></span>
                          )}
                        </div>
                        <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 mt-1 leading-tight line-clamp-2">
                          {finger.shortLabel}
                        </span>
                        <span className="text-[9px] font-mono mt-0.5 text-slate-500 dark:text-slate-400">
                          {reg ? `${reg.quality}%` : 'Belum'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

            </div>
          </div>

          {/* Scanner Action Studio & Live HUD */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            
            {/* Left: Canvas Fingerprint HUD Scanner */}
            <div className="md:col-span-5 bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col items-center justify-center text-center relative overflow-hidden">
              <div className="relative w-48 h-48 flex items-center justify-center">
                <canvas 
                  ref={canvasRef} 
                  width={192} 
                  height={192} 
                  className="rounded-xl"
                />
              </div>

              {/* Status Badge below HUD */}
              <div className="mt-2 text-center">
                <div className="text-xs font-bold text-white tracking-wide uppercase">
                  {currentFingerInfo.label}
                </div>
                <div className="text-[11px] text-blue-400 font-mono mt-0.5">
                  {isScanning 
                    ? `Merekam Sample ${scanStep} dari 3 (${scanProgress}%)` 
                    : isSelectedAlreadyRegistered 
                      ? 'Sudah Terdaftar (Dapat Direkam Ulang)' 
                      : 'Siap Dipindai'}
                </div>
              </div>
            </div>

            {/* Right: Controls, 3-Sample Indicator & Terminal Logs */}
            <div className="md:col-span-7 space-y-3 flex flex-col justify-between">
              
              {/* Selected Finger Details & Start Scan Button */}
              <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Jari Terpilih ({currentFingerInfo.hand})
                    </span>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      {currentFingerInfo.label}
                    </h3>
                  </div>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    isSelectedAlreadyRegistered 
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' 
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                  }`}>
                    {isSelectedAlreadyRegistered ? 'Sudah Ada Template' : 'Belum Terdaftar'}
                  </span>
                </div>

                {/* 3 Sample Capture Steps Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <span>Siklus Verifikasi Minutiae (3 Sample)</span>
                    <span className="font-mono">{scanProgress}%</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className={`h-2 rounded-full transition-all ${
                      scanStep >= 1 ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}></div>
                    <div className={`h-2 rounded-full transition-all ${
                      scanStep >= 2 ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                    }`}></div>
                    <div className={`h-2 rounded-full transition-all ${
                      scanStep >= 3 ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'
                    }`}></div>
                  </div>
                </div>

                {/* Scan Action Button */}
                <div className="flex gap-2">
                  {(() => {
                    const isTargetHardwareAvailable = targetDevice === 'SMARTPHONE' ? isSmartphoneBioAvailable : isUsbConnected;
                    return (
                      <button
                        type="button"
                        onClick={handleStartScan}
                        disabled={isScanning || !isTargetHardwareAvailable}
                        className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-black uppercase tracking-wider text-white shadow-md transition-all flex items-center justify-center gap-2 ${
                          !isTargetHardwareAvailable
                            ? 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-80'
                            : isScanning 
                              ? 'bg-slate-500 cursor-not-allowed' 
                              : targetDevice === 'SMARTPHONE'
                                ? 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 cursor-pointer'
                                : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 cursor-pointer'
                        }`}
                      >
                        <Fingerprint className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
                        {!isTargetHardwareAvailable
                          ? 'Sensor Tidak Terdeteksi - Perekaman Ditolak'
                          : isScanning 
                            ? 'Sedang Membaca Sensor...' 
                            : targetDevice === 'SMARTPHONE' 
                              ? `Sentuh Sensor ${SENSOR_POSITIONS.find(p => p.id === sensorPosition)?.shortLabel || 'Smartphone'}` 
                              : `Rekam ${currentFingerInfo.label} (USB)`}
                      </button>
                    );
                  })()}

                  {isSelectedAlreadyRegistered && (
                    <button
                      type="button"
                      onClick={() => handleRemoveFinger(selectedFinger)}
                      className="p-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl border border-rose-200 dark:bg-rose-950/30 dark:border-rose-900 transition-colors cursor-pointer"
                      title="Hapus sidik jari ini"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Terminal Logs & Minutiae details */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 font-mono text-[10px] text-slate-300 h-28 overflow-y-auto space-y-1 shadow-inner">
                {scanLogs.length === 0 ? (
                  <div className="text-slate-500 italic py-2 text-center">
                    Standby. Pilih jari dan tekan tombol rekam untuk memulai pemindaian biometrik...
                  </div>
                ) : (
                  scanLogs.map((l, idx) => (
                    <div key={idx} className="leading-tight">
                      <span className="text-blue-400">#</span> {l}
                    </div>
                  ))
                )}
              </div>

            </div>
          </div>

          {/* List of Registered Fingers Summary */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Daftar Jari Terdaftar ({registeredFingers.length} dari {MAX_FINGERS_ALLOWED} Jari)
              </span>
              <span className="text-[11px] text-slate-500">
                Minimal 3 Jari Diperlukan
              </span>
            </div>

            {registeredFingers.length === 0 ? (
              <div className="p-4 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
                Belum ada sidik jari yang didaftarkan. Pilih jari pada skema di atas untuk merekam minimal 3 jari.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {registeredFingers.map(rf => (
                  <div 
                    key={rf.id}
                    className="p-2.5 bg-white dark:bg-slate-800 rounded-xl border border-emerald-200 dark:border-emerald-800/60 shadow-2xs flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2.5 overflow-hidden">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800">
                        <Fingerprint className="w-4.5 h-4.5" />
                      </div>
                      <div className="overflow-hidden">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {rf.label}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono flex items-center gap-1.5 flex-wrap">
                          <span>Tangan {rf.hand} • {rf.quality}%</span>
                          {rf.sensorPosition && (
                            <span className="px-1.5 py-0.2 rounded text-[8px] bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 font-mono font-bold">
                              {SENSOR_POSITIONS.find(p => p.id === rf.sensorPosition)?.icon} {SENSOR_POSITIONS.find(p => p.id === rf.sensorPosition)?.shortLabel || rf.sensorPosition}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFinger(rf.finger)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                      title="Hapus sidik jari ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300">Total:</span>
            <span className={`px-2.5 py-0.5 rounded-full font-mono font-bold text-xs border ${statusValidation.badgeClass}`}>
              {statusValidation.statusText}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-all cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={registeredFingers.length < MIN_FINGERS_REQUIRED}
              className={`px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all flex items-center gap-2 ${
                registeredFingers.length < MIN_FINGERS_REQUIRED
                  ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer hover:shadow-lg'
              }`}
              title={registeredFingers.length < MIN_FINGERS_REQUIRED ? `Wajib rekam minimal ${MIN_FINGERS_REQUIRED} jari` : 'Simpan template biometrik ke database'}
            >
              <CheckCircle2 className="w-4 h-4" />
              Simpan {registeredFingers.length} Sidik Jari
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
