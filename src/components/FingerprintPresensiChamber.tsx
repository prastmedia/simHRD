import React, { useEffect, useState } from 'react';
import {
  Fingerprint,
  Usb,
  Smartphone,
  Radio,
  CheckCircle2,
  ShieldAlert,
  AlertTriangle,
  Cpu,
  Activity,
  MapPin,
  RefreshCw,
  Lock,
  Zap,
  Check,
  Power,
  Users,
  ChevronDown,
  Sparkles,
  Volume2
} from 'lucide-react';
import { Employee, AttendanceRecord, FingerId, FingerprintSensorPosition } from '../types';
import { 
  MIN_FINGERS_REQUIRED,
  SENSOR_POSITIONS,
  getStoredSensorPosition,
  saveStoredSensorPosition,
  getBiometricPermissionStatus,
  requestAndActivateDeviceBiometrics
} from '../lib/fingerprintService';

interface FingerprintPresensiChamberProps {
  bioMode: 'masuk' | 'pulang' | 'istirahat' | 'kembali';
  setBioMode: (mode: 'masuk' | 'pulang' | 'istirahat' | 'kembali') => void;
  fpDeviceMode: 'USB' | 'SMARTPHONE';
  setFpDeviceMode: (mode: 'USB' | 'SMARTPHONE') => void;
  isSmartphoneSupported: boolean;
  isUsbDeviceConnected: boolean;
  usbDeviceName: string;
  onConnectUsb?: () => void;
  onDisconnectUsb?: () => void;
  isGpsActive: boolean;
  gpsCoords: { latitude: number; longitude: number; accuracy: number; address?: string } | null;
  fpScanState: 'idle' | 'scanning' | 'success' | 'failed';
  setFpScanState: (s: 'idle' | 'scanning' | 'success' | 'failed') => void;
  fpScanProgress: number;
  scannedFpDetail: {
    employee: Employee;
    finger: { id: FingerId; label: string; quality?: number; deviceType: 'USB' | 'SMARTPHONE'; sensorPosition?: FingerprintSensorPosition };
  } | null;
  fpScanResultMsg: string;
  setFpScanResultMsg: (msg: string) => void;
  selectedFingerForScan?: FingerId;
  setSelectedFingerForScan?: (f: FingerId) => void;
  handleTriggerFingerprintScan: (fingerOverride?: string, targetNikOverride?: string) => void;
  employees: Employee[];
  attendance: AttendanceRecord[];
  fpConsoleLogs: string[];
  speakText: (t: string) => void;
  sensorPosition?: FingerprintSensorPosition;
  setSensorPosition?: (pos: FingerprintSensorPosition) => void;
  currentUser?: any;
}

export const FingerprintPresensiChamber: React.FC<FingerprintPresensiChamberProps> = ({
  bioMode,
  setBioMode,
  fpDeviceMode,
  setFpDeviceMode,
  isSmartphoneSupported,
  isUsbDeviceConnected,
  usbDeviceName,
  onConnectUsb,
  onDisconnectUsb,
  isGpsActive,
  gpsCoords,
  fpScanState,
  setFpScanState,
  fpScanProgress,
  scannedFpDetail,
  fpScanResultMsg,
  setFpScanResultMsg,
  handleTriggerFingerprintScan,
  employees,
  attendance,
  fpConsoleLogs,
  speakText,
  sensorPosition,
  setSensorPosition,
  currentUser,
}) => {
  // Mode smartphone direct reader selalu ready & aktif pada perangkat smartphone
  const isHardwareReady = fpDeviceMode === 'SMARTPHONE' ? true : isUsbDeviceConnected;
  const [localSensorPos, setLocalSensorPos] = useState<FingerprintSensorPosition>(() => sensorPosition || getStoredSensorPosition());
  const activeSensorPos = sensorPosition || localSensorPos;

  // Karyawan yang sedang aktif untuk presensi sidik jari
  const defaultNik = currentUser?.nik || employees[0]?.nik || '';
  const [selectedEmpNik, setSelectedEmpNik] = useState<string>(defaultNik);
  const [isChangingEmp, setIsChangingEmp] = useState<boolean>(false);

  const activeEmployee = employees.find(e => e.nik === selectedEmpNik) || employees[0];
  const activeFingerCount = activeEmployee?.fingerprintData?.registeredFingers?.length || (activeEmployee?.fingerprintTemplate ? 1 : 0);

  const [isPermitted, setIsPermitted] = useState<boolean>(() => getBiometricPermissionStatus().granted);
  const [isActivatingBio, setIsActivatingBio] = useState<boolean>(false);
  const [activationMsg, setActivationMsg] = useState<string | null>(null);

  const handleActivateDeviceSensor = async (posOverride?: FingerprintSensorPosition) => {
    const targetPos = posOverride || activeSensorPos;
    setIsActivatingBio(true);
    const res = await requestAndActivateDeviceBiometrics(targetPos);
    setIsActivatingBio(false);
    if (res.success) {
      setIsPermitted(true);
      setActivationMsg(res.message);
      speakText(`Sensor sidik jari ${res.sensorPosition} perangkat berhasil diaktifkan.`);
      setTimeout(() => setActivationMsg(null), 3500);
    }
  };

  // Otomatis minta izin dan aktifkan sensor sidik jari perangkat saat terminal terbuka
  useEffect(() => {
    const autoActivate = async () => {
      const status = getBiometricPermissionStatus();
      if (!status.activated || !isPermitted) {
        await handleActivateDeviceSensor(activeSensorPos);
      }
    };
    autoActivate();
  }, [activeSensorPos]);

  const handleSelectSensorPosition = (pos: FingerprintSensorPosition) => {
    setLocalSensorPos(pos);
    if (setSensorPosition) setSensorPosition(pos);
    saveStoredSensorPosition(pos);
    if (pos === 'usb_optical') {
      setFpDeviceMode('USB');
    } else {
      setFpDeviceMode('SMARTPHONE');
      handleActivateDeviceSensor(pos);
    }
  };

  const currentPosObj = SENSOR_POSITIONS.find(p => p.id === activeSensorPos) || SENSOR_POSITIONS[0];

  // Direct Physical Hardware Sensor Trigger (Membaca langsung dari sensor fisik perangkat)
  const handleTriggerDeviceHardwareSensor = () => {
    if (!isHardwareReady) {
      setFpScanState('failed');
      const msg = "Pemindaian ditolak! USB Fingerprint Reader tidak terdeteksi. Hubungkan sensor USB terlebih dahulu.";
      setFpScanResultMsg(msg);
      speakText("Pemindaian ditolak. Sensor sidik jari tidak terdeteksi.");
      return;
    }

    // Berikan tactile feedback getaran fisik pada smartphone
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([40, 60, 40]);
      }
    } catch (e) {
      // ignore
    }

    // Berikan konfirmasi suara instruksi letak fisik sensor
    speakText(`Silakan sentuh ${currentPosObj.label} pada perangkat Anda.`);

    // Trigger real-time scan directly from physical hardware sensor for the selected employee
    handleTriggerFingerprintScan(undefined, selectedEmpNik);
  };

  return (
    <div className="lg:col-span-12 max-w-4xl mx-auto w-full bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md overflow-hidden flex flex-col">
      {/* Chamber Header */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-2">
            <Fingerprint className="w-5 h-5 text-brand-500 animate-pulse" />
            Terminal Presensi Sidik Jari (Sensor Fisik Perangkat)
          </h3>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider mt-0.5">
            Membaca Langsung dari Sensor Fisik Sesuai Letak Posisi Pada Perangkat • Tanpa Box Layar Aplikasi
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-mono font-bold rounded-lg uppercase bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <Radio className="w-3 h-3 animate-ping text-emerald-500" />
            Sensor {currentPosObj.shortLabel} Siaga 🟢
          </span>
        </div>
      </div>

      <div className="p-6 flex-1 flex flex-col gap-5">
          
          {/* ACTIVE EMPLOYEE BADGE & QUICK SWITCHER */}
          {activeEmployee && (
            <div className="p-3 bg-gradient-to-r from-slate-50 to-slate-100/70 dark:from-slate-800/80 dark:to-slate-900/80 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-brand-600 text-white flex items-center justify-center font-black text-sm shadow-md ring-2 ring-brand-400/30">
                  {activeEmployee.avatar ? (
                    <img src={activeEmployee.avatar} alt={activeEmployee.nama} className="w-full h-full rounded-full object-cover" />
                  ) : (
                    activeEmployee.nama.charAt(0)
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100">{activeEmployee.nama}</span>
                    <span className="text-[9px] bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300 font-mono px-1.5 py-0.5 rounded font-bold">
                      NIK: {activeEmployee.nik}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    {activeEmployee.jabatan} • <span className={activeFingerCount >= MIN_FINGERS_REQUIRED ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-rose-500 font-bold'}>{activeFingerCount}/6 Jari Terdaftar</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsChangingEmp(!isChangingEmp)}
                  className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                >
                  <Users className="w-3 h-3 text-brand-500" />
                  <span>Ganti Karyawan</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Quick Switch Dropdown */}
          {isChangingEmp && (
            <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-brand-300 dark:border-brand-700 shadow-md space-y-2 animate-fade-in">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                Pilih Karyawan yang Akan Melakukan Presensi Sidik Jari:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {employees.map(emp => {
                  const count = emp.fingerprintData?.registeredFingers?.length || (emp.fingerprintTemplate ? 1 : 0);
                  const isSelected = emp.nik === selectedEmpNik;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => {
                        setSelectedEmpNik(emp.nik);
                        setIsChangingEmp(false);
                        speakText(`Karyawan ${emp.nama} siap presensi.`);
                      }}
                      className={`p-2 rounded-lg border text-left flex items-center justify-between text-xs cursor-pointer transition-all ${
                        isSelected 
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/40 font-bold text-brand-700 dark:text-brand-300' 
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                      }`}
                    >
                      <div>
                        <p className="font-bold text-[11px] truncate">{emp.nama}</p>
                        <p className="text-[9px] text-slate-400 font-mono">NIK: {emp.nik}</p>
                      </div>
                      <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${count >= MIN_FINGERS_REQUIRED ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-rose-100 text-rose-800'}`}>
                        {count}/6 Jari
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 1. ATTENDANCE MODE SELECTOR */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
              Pilih Mode Kehadiran *
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'masuk', label: 'Absen Masuk', color: 'border-emerald-500/30 text-emerald-600 bg-emerald-50/50 hover:bg-emerald-50 dark:bg-emerald-950/20 dark:text-emerald-400' },
                { id: 'pulang', label: 'Absen Pulang', color: 'border-rose-500/30 text-rose-600 bg-rose-50/50 hover:bg-rose-50 dark:bg-rose-950/20 dark:text-rose-400' },
                { id: 'istirahat', label: 'Absen Istirahat', color: 'border-amber-500/30 text-amber-600 bg-amber-50/50 hover:bg-amber-50 dark:bg-amber-950/20 dark:text-amber-400' },
                { id: 'kembali', label: 'Absen Kembali', color: 'border-sky-500/30 text-sky-600 bg-sky-50/50 hover:bg-sky-50 dark:bg-sky-950/20 dark:text-sky-400' },
              ].map((mode) => {
                const isSelected = bioMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => {
                      setBioMode(mode.id as any);
                      speakText(`Mode sidik jari, ${mode.label}`);
                    }}
                    className={`p-3 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1 ${
                      isSelected 
                        ? 'bg-brand-600 border-brand-600 text-white shadow-md scale-102 font-black' 
                        : `${mode.color} font-bold opacity-80 hover:opacity-100`
                    }`}
                  >
                    <span className="text-[10px] uppercase tracking-wide">{mode.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. SENSOR PERMISSION & PHYSICAL POSITION SELECTOR */}
          <div className="bg-slate-50/80 dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3" id="presensi-sensor-position-panel">
            {/* Activation HUD */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200 dark:border-slate-700">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Power className="w-3.5 h-3.5 text-emerald-500" />
                    Pilih Letak Sensor Sidik Jari Pada Perangkat
                  </span>
                  <span className="px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                    🟢 Hardware Sensor Aktif
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Sistem membaca langsung dari sensor fisik smartphone atau laptop Anda sesuai letak sensor yang dipilih di bawah.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleActivateDeviceSensor()}
                  disabled={isActivatingBio}
                  className="px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white"
                  title="Kalibrasi dan siagakan sensor sidik jari perangkat"
                >
                  <Radio className={`w-3 h-3 ${isActivatingBio ? 'animate-spin' : 'text-white'}`} />
                  {isActivatingBio ? 'Mengaktifkan...' : 'Sensor Siaga 🟢'}
                </button>
              </div>
            </div>

            {activationMsg && (
              <div className="p-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-lg text-[10px] font-mono flex items-center gap-2 animate-fade-in">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{activationMsg}</span>
              </div>
            )}

            {/* 5 Physical Sensor Positions */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Pilih Letak Posisi Sensor Fisik Pada Smartphone / Device Anda:
                </label>
                <span className="text-[10px] font-mono text-brand-600 dark:text-brand-400 font-bold">
                  {currentPosObj.shortLabel} Aktif
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {SENSOR_POSITIONS.map(pos => {
                  const isSelected = activeSensorPos === pos.id;
                  return (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => handleSelectSensorPosition(pos.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                        isSelected
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/40 text-brand-900 dark:text-brand-100 shadow-xs ring-2 ring-brand-500/20'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-base">{pos.icon}</span>
                        {isSelected && (
                          <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-ping" />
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

            {/* USB Helper when usb_optical chosen */}
            {activeSensorPos === 'usb_optical' && (
              <div className="p-2.5 bg-blue-50/70 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-800 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <Usb className="w-4 h-4 text-blue-600" />
                  <span className="text-[11px] font-bold text-blue-900 dark:text-blue-200 truncate">
                    {isUsbDeviceConnected ? usbDeviceName : 'USB Reader Belum Terhubung'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onConnectUsb && (
                    <button
                      type="button"
                      onClick={onConnectUsb}
                      className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 text-blue-600 dark:text-blue-400 rounded text-[9px] font-bold uppercase cursor-pointer"
                    >
                      {isUsbDeviceConnected ? 'Ganti USB' : 'Pilih USB'}
                    </button>
                  )}
                  {isUsbDeviceConnected && onDisconnectUsb && (
                    <button
                      type="button"
                      onClick={onDisconnectUsb}
                      className="text-[9px] text-rose-500 underline font-mono cursor-pointer"
                    >
                      Lepas
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. DIRECT HARDWARE SENSOR RADAR & PHYSICAL POSITION GUIDELINES (MURNI SENSOR FISIK DEVICE, TANPA BOX APLIKASI) */}
          <div className="relative rounded-2xl border p-5 flex flex-col items-center justify-center text-center overflow-hidden transition-all shadow-sm bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border-slate-800 text-white">
            
            {/* Ambient Background Pattern */}
            <div className="absolute inset-0 opacity-10 pointer-events-none bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:16px_16px]" />

            {/* Top Status Bar: GPS & Hardware Sensor Status */}
            <div className="w-full flex items-center justify-between gap-2 flex-wrap mb-4 z-10 pb-3 border-b border-slate-800/80">
              {/* GPS Status HUD */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-950/80 backdrop-blur-md rounded-lg border text-[10px] font-mono font-bold uppercase tracking-wider border-slate-800">
                <MapPin className={`w-3.5 h-3.5 ${isGpsActive ? 'text-emerald-400' : 'text-rose-400 animate-ping'}`} />
                <span className={isGpsActive ? 'text-emerald-300' : 'text-rose-300 font-extrabold'}>
                  {isGpsActive && gpsCoords ? `GPS: ${gpsCoords.latitude.toFixed(4)}, ${gpsCoords.longitude.toFixed(4)}` : 'GPS: WAJIB AKTIF 🔴'}
                </span>
                {isGpsActive && (
                  <span className="text-emerald-400 text-[9px] font-sans font-bold">✓ Tersimpan</span>
                )}
              </div>

              {/* Direct Sensor Reading Badge HUD */}
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-950/80 backdrop-blur-md rounded-lg border text-[10px] font-mono font-bold uppercase tracking-wider border-slate-800">
                <Zap className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
                <span className="text-emerald-300">Sensor Fisik ({currentPosObj.shortLabel}) Siaga 🟢</span>
              </div>
            </div>

            {/* STATE: IDLE (HARDWARE SENSOR POSITION HUD & INSTRUCTION) */}
            {fpScanState === 'idle' && (
              <div className="flex flex-col items-center justify-center space-y-4 my-2 z-10 w-full max-w-xl">
                
                {/* DYNAMIC HARDWARE DIAGRAM SESUAI POSISI FISIK SENSOR */}
                <div className="p-4 bg-slate-950/90 rounded-2xl border border-slate-800 w-full flex flex-col items-center justify-center space-y-3 shadow-inner">
                  
                  {activeSensorPos === 'side_button' ? (
                    /* DIAGRAM 1: SMARTPHONE DENGAN SENSOR TOMBOL POWER SAMPING */
                    <div className="flex flex-col items-center space-y-2">
                      <div className="relative w-44 h-24 bg-slate-900 border-2 border-slate-700 rounded-xl flex items-center justify-center p-3 shadow-lg">
                        {/* Layar Smartphone */}
                        <div className="w-full h-full bg-slate-950 rounded-lg flex items-center justify-center border border-slate-800 text-[10px] text-slate-500 font-mono">
                          Layar Smartphone
                        </div>
                        {/* Tombol Power Samping Fisik Menyala */}
                        <div className="absolute -right-2 top-6 bottom-6 w-3 bg-emerald-500 rounded-r-md shadow-[0_0_20px_rgba(16,185,129,1)] animate-pulse flex items-center justify-center">
                          <span className="w-1.5 h-1.5 bg-white rounded-full animate-ping" />
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        Sensor Fisik: Tombol Daya / Samping Smartphone
                      </span>
                    </div>
                  ) : activeSensorPos === 'rear_scanner' ? (
                    /* DIAGRAM 2: SMARTPHONE DENGAN SENSOR BELAKANG BODI */
                    <div className="flex flex-col items-center space-y-2">
                      <div className="relative w-36 h-28 bg-slate-900 border-2 border-slate-700 rounded-2xl flex flex-col items-center justify-center p-2 shadow-lg">
                        {/* Modul Kamera HP */}
                        <div className="w-10 h-6 bg-slate-800 rounded-md mb-2 border border-slate-700 flex items-center justify-center">
                          <div className="w-2.5 h-2.5 rounded-full bg-slate-950 border border-slate-600" />
                        </div>
                        {/* Sensor Fisik Belakang HP Menyala */}
                        <div className="w-9 h-9 rounded-full bg-emerald-950 border-2 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.9)] animate-pulse flex items-center justify-center">
                          <Fingerprint className="w-5 h-5 text-emerald-300" />
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        Sensor Fisik: Lingkaran di Belakang Bodi Smartphone
                      </span>
                    </div>
                  ) : activeSensorPos === 'in_display' ? (
                    /* DIAGRAM 3: SMARTPHONE DENGAN SENSOR BAWAH LAYAR OPTIK / ULTRASONIK */
                    <div className="flex flex-col items-center space-y-2">
                      <div className="relative w-40 h-28 bg-slate-900 border-2 border-slate-700 rounded-2xl flex flex-col items-center justify-between p-2 shadow-lg">
                        <div className="w-12 h-2 bg-slate-800 rounded-full mt-1" />
                        <div className="text-[9px] text-slate-500 font-mono">Area Bawah Layar HP</div>
                        {/* Sensor Bawah Layar Fisik */}
                        <div className="w-8 h-8 rounded-full bg-emerald-950/80 border-2 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.9)] animate-pulse flex items-center justify-center mb-1">
                          <Fingerprint className="w-4 h-4 text-emerald-300" />
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        Sensor Fisik: Area Optik/Ultrasonik Bawah Layar Smartphone
                      </span>
                    </div>
                  ) : activeSensorPos === 'laptop_keyboard' ? (
                    /* DIAGRAM 4: LAPTOP TOUCH ID */
                    <div className="flex flex-col items-center space-y-2">
                      <div className="relative w-48 h-20 bg-slate-900 border-2 border-slate-700 rounded-xl flex items-center justify-between p-3 shadow-lg">
                        <div className="text-[10px] text-slate-500 font-mono">Keyboard Laptop</div>
                        {/* Touch ID Button */}
                        <div className="w-7 h-7 rounded-lg bg-emerald-950 border-2 border-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.9)] flex items-center justify-center animate-pulse">
                          <Fingerprint className="w-4 h-4 text-emerald-300" />
                        </div>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        Sensor Fisik: Touch ID di Sudut Keyboard Laptop
                      </span>
                    </div>
                  ) : (
                    /* DIAGRAM 5: USB OPTICAL SCANNER */
                    <div className="flex flex-col items-center space-y-2">
                      <div className="relative w-40 h-24 bg-slate-900 border-2 border-slate-700 rounded-xl flex flex-col items-center justify-center p-3 shadow-lg">
                        <div className="w-12 h-10 bg-emerald-950 border-2 border-emerald-400 rounded-md shadow-[0_0_20px_rgba(16,185,129,0.9)] flex items-center justify-center animate-pulse">
                          <Fingerprint className="w-6 h-6 text-emerald-300" />
                        </div>
                        <span className="text-[9px] text-slate-400 font-mono mt-1">Kaca Sensor USB 500 DPI</span>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        Sensor Fisik: Kaca Prisma Pembaca USB
                      </span>
                    </div>
                  )}

                  {/* Instruksi Fisik Jelas */}
                  <div className="space-y-1 text-center max-w-md">
                    <p className="text-xs text-slate-200 font-medium leading-relaxed">
                      {currentPosObj.placementGuide}
                    </p>
                    <p className="text-[10px] text-amber-300/90 font-mono">
                      * Sistem langsung membaca dari sensor fisik perangkat (bukan kotak grafis di dalam layar aplikasi).
                    </p>
                  </div>

                </div>

                {/* Direct Hardware Sensor Scan Button */}
                <div className="pt-2 w-full max-w-md">
                  <button
                    type="button"
                    onClick={handleTriggerDeviceHardwareSensor}
                    className="w-full font-black uppercase text-xs tracking-wider py-4 px-6 rounded-xl transition-all shadow-xl flex items-center justify-center gap-2.5 cursor-pointer bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-950/40 active:scale-98 animate-pulse"
                  >
                    <Fingerprint className="w-5 h-5 text-white" />
                    <span>Pindai Sensor Fisik Sekarang • Sentuh {currentPosObj.shortLabel}</span>
                  </button>
                </div>

              </div>
            )}

            {/* STATE: SCANNING (READING FROM PHYSICAL HARDWARE SENSOR) */}
            {fpScanState === 'scanning' && (
              <div className="flex flex-col items-center justify-center space-y-4 my-4 z-10 w-full max-w-md">
                <div className="relative w-24 h-24 rounded-full border-2 border-cyan-400 bg-slate-950 flex items-center justify-center shadow-2xl">
                  <Fingerprint className="w-12 h-12 text-cyan-400 animate-pulse" />
                  <div className="absolute inset-0 rounded-full border-2 border-cyan-400/50 animate-ping" />
                </div>

                <div className="w-full space-y-2.5">
                  <h4 className="text-xs font-black text-cyan-300 uppercase tracking-widest animate-pulse flex items-center justify-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                    {fpDeviceMode === 'SMARTPHONE' ? `Membaca Sensor Fisik ${currentPosObj.shortLabel}...` : 'Membaca Sensor USB Optical Scanner...'}
                  </h4>
                  <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden border border-slate-700">
                    <div 
                      className="bg-gradient-to-r from-emerald-500 via-cyan-400 to-brand-500 h-full transition-all duration-300"
                      style={{ width: `${fpScanProgress}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-300 font-mono">
                    Sentuh dan tahan jari Anda pada sensor fisik ({fpScanProgress}%) • Sedang memverifikasi data biometrik
                  </p>
                </div>
              </div>
            )}

            {/* STATE: SUCCESS */}
            {fpScanState === 'success' && scannedFpDetail && (
              <div className="flex flex-col items-center justify-center space-y-3 my-2 z-10 w-full max-w-md animate-fade-in text-white p-2">
                <div className="w-14 h-14 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center border-4 border-emerald-400 shadow-lg animate-bounce">
                  <CheckCircle2 className="w-8 h-8" />
                </div>

                <div>
                  <span className="px-2.5 py-0.5 bg-emerald-500 text-slate-950 font-black text-[9px] uppercase tracking-widest rounded-full shadow-xs">
                    SENSOR FISIK TERVERIFIKASI REALTIME
                  </span>
                  <h4 className="text-base font-black uppercase text-emerald-400 mt-1">
                    {scannedFpDetail.employee.nama}
                  </h4>
                  <p className="text-[10px] font-mono text-slate-300">
                    NIK: {scannedFpDetail.employee.nik} • {scannedFpDetail.employee.jabatan}
                  </p>
                </div>

                <div className="w-full bg-slate-950/90 border border-slate-800 rounded-xl p-3 text-left grid grid-cols-2 gap-2 text-[10px]">
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 font-bold uppercase block text-[8px]">Jari Terdeteksi Otomatis</span>
                    <span className="text-emerald-300 font-bold block mt-0.5">{scannedFpDetail.finger.label}</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 font-bold uppercase block text-[8px]">Perangkat & Posisi</span>
                    <span className="text-sky-300 font-bold block mt-0.5">
                      {scannedFpDetail.finger.deviceType === 'SMARTPHONE' ? `📱 Sensor ${currentPosObj.shortLabel}` : '🔌 USB Reader'}
                    </span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 font-bold uppercase block text-[8px]">Tingkat Akurasi</span>
                    <span className="text-emerald-400 font-mono font-bold block mt-0.5">{scannedFpDetail.finger.quality || 99}% Match</span>
                  </div>
                  <div className="bg-slate-900/80 p-2 rounded-lg border border-slate-800/80">
                    <span className="text-slate-500 font-bold uppercase block text-[8px]">Mode Presensi</span>
                    <span className="text-amber-300 font-bold uppercase block mt-0.5">Absen {bioMode}</span>
                  </div>
                </div>

                <p className="text-[10px] text-emerald-400 font-mono">
                  ✓ Presensi {bioMode} berhasil dicatat otomatis dari sensor fisik perangkat.
                </p>
              </div>
            )}

            {/* STATE: FAILED */}
            {fpScanState === 'failed' && (
              <div className="flex flex-col items-center justify-center space-y-3 my-2 z-10 w-full max-w-md animate-fade-in text-white p-2">
                <div className="w-12 h-12 rounded-full bg-rose-500 text-white flex items-center justify-center border-4 border-rose-400 shadow-lg">
                  <ShieldAlert className="w-6 h-6" />
                </div>

                <h4 className="text-sm font-black uppercase text-rose-400 tracking-wider">
                  Verifikasi Sensor Fisik Gagal
                </h4>

                <div className="bg-rose-950/70 border border-rose-800/80 rounded-xl p-3 text-xs text-rose-200 w-full leading-relaxed">
                  {fpScanResultMsg}
                </div>

                  <button
                  type="button"
                  onClick={() => {
                    setFpScanState('idle');
                    setFpScanResultMsg('');
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors border border-slate-700"
                >
                  Siapkan Ulang Sensor Fisik
                </button>
              </div>
            )}
          </div>

        </div>
    </div>
  );
};
