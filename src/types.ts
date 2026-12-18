export type UserRole = 'Admin' | 'Manajer' | 'Direktur' | 'Karyawan';

export interface MenuPermission {
  menuId: string;
  menuLabel: string;
  category: string;
  view: boolean;
  add: boolean;
  edit: boolean;
  delete: boolean;
}

export interface UserAccount {
  id: string;
  email: string;
  username?: string;
  password?: string;
  nama: string;
  role: UserRole;
  nik?: string; // If role is Karyawan, link to NIK
  permissions?: MenuPermission[]; // Checklist permissions for menu and sub-menu (view, add, edit, delete)
}

export interface Employee {
  id: string;
  nik: string; // NO. INDUK
  noKtp?: string; // Nomor KTP (16 Digit)
  nama: string;
  jabatan: string;
  departemen?: string; // Divisi / Departemen
  grup?: string; // Grup Kerja / Shift Group
  masaKerja: string; // Masa Kerja
  tempatLahir: string;
  tanggalLahir: string;
  usia: number;
  tanggalMasuk: string;
  alamatKtp: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  namaBank?: string; // Nama Bank (e.g. BCA, Mandiri, BRI, BNI)
  nomorRekening?: string; // Nomor Rekening Bank
  statusPekerjaan: 'Kontrak' | 'Karyawan Tetap' | 'Outsourcing' | 'Staff' | 'Harian' | string;
  tanggalMulaiKontrak?: string; // YYYY-MM-DD (Tanggal awal/mulai kontrak)
  tanggalAkhirKontrak?: string; // YYYY-MM-DD (Tanggal akhir kontrak)
  durasiKontrak?: string; // e.g., '12 Bulan'
  statusKaryawan?: 'Aktif' | 'Resign' | 'Non-Aktif' | 'Cuti Panjang'; // Status keaktifan (Default: 'Aktif')
  tanggalResign?: string; // YYYY-MM-DD (Tanggal resmi pengunduran diri / keluar)
  alasanResign?: string; // Alasan resign / PHK / non-aktif
  keteranganResign?: string; // Catatan tambahan / serah terima
  suratKeputusanMutasi?: string; // Nomor SK Mutasi / SK Resign / Paklaring
  clearanceStatus?: {
    asetDiserahkan: boolean;
    idCardDikembalikan: boolean;
    pekerjaanDiserahterimakan: boolean;
    clearanceKeuangan: boolean;
  };
  
  // Kategori khusus Staff Manajemen (Rahasia / Terpisah dari Karyawan Umum)
  isStaffManajemen?: boolean;

  // Payroll configuration
  tipeGajiPokok?: 'Bulanan' | 'Harian' | 'Borongan'; // Default: 'Bulanan'
  gajiPokok: number;
  tunjanganKehadiran: number;
  uangMakan?: number; // Tunjangan Uang Makan
  tunjanganEkstra?: number; // Insentif / Tunjangan Ekstra default
  tunjanganPrestasi: number;
  tunjanganJabatan: number;
  tunjanganLain: number;

  // Manual & Custom Payroll components per employee
  customManualComponents?: { id: string; name: string; type: 'tambahan' | 'potongan'; amount: number }[];

  // New Payroll variables (allow per-employee custom rates/amounts)
  tunjanganSkill?: number;
  bonus?: number;
  bonusKhusus?: number;
  potonganBpjsKetenagakerjaan?: number;
  potonganBpjsPensiun?: number;
  potonganBpjsKesehatan?: number;
  potonganKoperasi?: number;
  potonganToko?: number;
  potonganTerlambat?: number; // custom penalty rate per-late
  
  // Biometric Face & Fingerprint data
  facePhoto?: string; // base64 representation of registered face photo (portrait 3:4)
  facePhoto2?: string; // base64 representation of second registered face photo (portrait 3:4)
  faceEmbedding?: string; // serialized SFace 128-d L2-normalized centroid or sample 1
  faceEmbedding2?: string; // serialized SFace 128-d L2-normalized sample 2
  legacyFacePhotoBackup?: string; // preserved reference photo from prior template versions until migration completes
  legacyFaceEmbeddingBackup?: string; // preserved old template backup before SFace re-enrollment
  faceSamples?: Array<{
    id: string;
    poseLabel: 'front' | 'slight_left' | 'slight_right' | 'slight_tilt' | 'upload';
    embedding: string;
    modelVersion: string;
    qualityScore: number;
    capturedAt: string;
  }>;
  biometricMetadata?: {
    employeeId: string;
    nik: string;
    modelVersion: string;
    embeddingVersion: string;
    embeddingDimension: number;
    enrolledAt: string;
    qualityScore: number;
    consistencyScore: number;
    sampleCount: number;
    biometricStatus: 'active' | 'needs_re_enroll' | 'revoked';
  };
  fingerprintTemplate?: string; // serialized fingerprint pattern or legacy status (e.g. 'REGISTERED_INDEX', 'REGISTERED_THUMB')
  fingerprintData?: EmployeeFingerprintData; // Multi-finger registration (min 3, max 6 fingers)
  registeredFingersCount?: number;

  faceAnalysis?: {
    modelRambut: string;
    bentukWajah: string;
    mata: string;
    hidung: string;
    mulut: string;
    telinga: string;
    dagu: string;
    jidat: string;
    timestamp: string;
  };

  customValues?: Record<string, number>;
  fingerprintId?: string; // ID Rekam Fingerprint presensi
  faceId?: string; // ID Rekam Wajah presensi
}

export type FingerType = 
  | 'thumb_right' 
  | 'index_right' 
  | 'middle_right' 
  | 'ring_right' 
  | 'pinky_right' 
  | 'thumb_left' 
  | 'index_left' 
  | 'middle_left' 
  | 'ring_left' 
  | 'pinky_left';

export type FingerId = FingerType;

export type FingerprintSensorPosition = 
  | 'in_display'      // Sensor terintegrasi di bawah layar kaca (In-Display / Layar Bawah)
  | 'side_button'     // Sensor di tombol daya / samping perangkat (Side-Mounted Power Button)
  | 'rear_scanner'    // Sensor di bagian belakang bodi smartphone (Rear Scanner)
  | 'laptop_keyboard' // Sensor pada keyboard laptop / Windows Hello / Touch ID
  | 'usb_optical';    // Sensor pembaca sidik jari optik USB eksternal (500 DPI)

export interface RegisteredFinger {
  id: string; // unique ID
  finger: FingerType; // which finger
  label: string; // e.g. "Jempol Kanan", "Telunjuk Kanan", "Jari Tengah Kiri"
  hand: 'Kanan' | 'Kiri';
  sampleCount: number; // 3 samples required per finger
  quality: number; // percentage quality (e.g. 98%)
  registeredAt: string; // ISO date string
  templateHash: string; // biometric feature representation / template
  deviceId?: string; // USB reader serial or smartphone biometric key ID
  deviceType: 'USB' | 'SMARTPHONE';
  sensorPosition?: FingerprintSensorPosition;
}

export interface EmployeeFingerprintData {
  registeredFingers: RegisteredFinger[];
  webauthnCredentialId?: string; // if enrolled with smartphone platform biometric
  enrolledAt?: string;
  lastUsedAt?: string;
  preferredSensorPosition?: FingerprintSensorPosition;
  notes?: string;
}

export type AttendanceStatus =
  | 'Hadir'
  | 'Terlambat'
  | 'Ijin'
  | 'Ijin Lelayu'
  | 'Ijin Kepentingan Keluarga'
  | 'Ijin Sakit (Surat Dokter)'
  | 'Sakit'
  | 'Alpha'
  | 'Cuti'
  | 'Setengah Hari';

export interface WorkAttendanceCategory {
  id: string;
  label: string;
  status: AttendanceStatus;
  kategoriIjin?: string;
  bg: string;
  badgeBg: string;
  desc: string;
}

export const WORK_ATTENDANCE_CATEGORIES: WorkAttendanceCategory[] = [
  {
    id: 'HADIR',
    label: 'HADIR',
    status: 'Hadir',
    bg: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800',
    badgeBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    desc: 'Hadir bekerja normal di tempat/kantor'
  },
  {
    id: 'IJIN',
    label: 'IJIN',
    status: 'Ijin',
    kategoriIjin: 'Ijin Umum',
    bg: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800',
    badgeBg: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    desc: 'Ijin tidak masuk kerja karena keperluan umum'
  },
  {
    id: 'IJIN LELAYU',
    label: 'IJIN LELAYU',
    status: 'Ijin Lelayu',
    kategoriIjin: 'Ijin Lelayu',
    bg: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-400 dark:border-purple-800',
    badgeBg: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300',
    desc: 'Ijin duka / kematian anggota keluarga / kerabat'
  },
  {
    id: 'IJIN KEPENTINGAN KELUARGA',
    label: 'IJIN KEPENTINGAN KELUARGA',
    status: 'Ijin Kepentingan Keluarga',
    kategoriIjin: 'Ijin Kepentingan Keluarga',
    bg: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800',
    badgeBg: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300',
    desc: 'Ijin keperluan mendesak kepentingan keluarga'
  },
  {
    id: 'IJIN SAKIT (surat dokter)',
    label: 'IJIN SAKIT (surat dokter)',
    status: 'Ijin Sakit (Surat Dokter)',
    kategoriIjin: 'Ijin Sakit (Surat Dokter)',
    bg: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-400 dark:border-teal-800',
    badgeBg: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300',
    desc: 'Ijin tidak masuk karena sakit dengan melampirkan Surat Dokter'
  },
  {
    id: 'ALPHA',
    label: 'ALPHA',
    status: 'Alpha',
    bg: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800',
    badgeBg: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
    desc: 'Mangkir / Tidak Hadir tanpa keterangan sah'
  },
  {
    id: 'CUTI',
    label: 'CUTI',
    status: 'Cuti',
    bg: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-400 dark:border-indigo-800',
    badgeBg: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300',
    desc: 'Cuti resmi (Otomatis ter-sinkron dari Manajemen Cuti)'
  }
];

export interface AttendanceRecord {
  id: string;
  nik: string;
  nama: string;
  timestamp: string; // YYYY-MM-DD HH:mm:ss
  tanggal: string; // YYYY-MM-DD
  jamMasuk: string; // HH:mm
  jamKeluar: string; // HH:mm
  jamIstirahat: string; // HH:mm
  jamKembali: string; // HH:mm
  jamKerja: number; // in hours
  istirahat: number; // in hours
  totalJamKerja: number; // in hours
  status: AttendanceStatus;
  lemburIstirahat: number; // hours
  kategoriIjin: string;
  keterangan: string;
  jamLembur: number; // hours
  lokasiGps?: string; // e.g. "Lat: -6.2088, Lng: 106.8456 (Akurasi: 12m)"
  gpsCoords?: { latitude: number; longitude: number; accuracy: number };
  isVirtual?: boolean;
  metodePresensi?: 'Wajah' | 'Fingerprint' | 'Smartphone Biometric' | 'Dual (Wajah + Fingerprint)' | 'Manual';
  syncTransactionId?: string;
  syncStatus?: 'synced' | 'pending_offline';
  biometricVerification?: {
    modelVersion: string;
    matchMethod: '1:1' | '1:N';
    similarityScore: number;
    top2Margin?: number;
    livenessPassed: boolean;
    livenessScore: number;
    qualityScore: number;
    challengesCompleted?: string[];
  };
  fingerprintDetail?: {
    finger: FingerType;
    label: string;
    hand: 'Kanan' | 'Kiri';
    deviceType: 'USB' | 'SMARTPHONE';
    sensorPosition?: FingerprintSensorPosition;
    quality: number;
  };
}

export interface BiometricAuditLog {
  id: string;
  timestamp: string;
  action: 'ENROLL' | 'RE_ENROLL' | 'VERIFY_1_TO_1' | 'IDENTIFY_1_TO_N' | 'DELETE_BIOMETRIC' | 'OFFLINE_SYNC';
  outcome: 'SUCCESS' | 'REJECTED';
  employeeId?: string;
  nik?: string;
  nama?: string;
  modelVersion: string;
  similarityScore?: number;
  top2Margin?: number;
  livenessPassed?: boolean;
  livenessScore?: number;
  qualityScore?: number;
  reasonCode: string;
  message: string;
  deviceInfo?: string;
  transactionId?: string;
}

export interface PayrollSummary {
  nik: string;
  nama: string;
  jabatan: string;
  departemen?: string;
  grup?: string;
  masaKerja: string;
  jumlahJamKehadiran: number;
  jumlahJamLembur1: number; // overtime <= 1 hour
  jumlahJamLembur: number; // total overtime
  jumlahJamLemburLibur?: number; // total holiday overtime
  ijin: number; // count of ijin days
  sakit: number; // count of sakit days
  alpha: number; // count of alpha days
  cuti: number; // count of cuti days
  hadir: number; // count of present days
  gajiPokok: number;
  tunjanganKehadiran: number;
  tunjanganPrestasi: number;
  tunjanganJabatan: number;
  tunjanganLain: number;
  
  // New Default Insentif Rules
  insentifKehadiran: number;
  insentifTambahan: number;
  insentifKehadiranStatus: 'Diterima' | 'Gugur';
  insentifTambahanStatus: 'Diterima' | 'Gugur';
  insentifKeterangan: string;
  
  // New variables in summary
  tunjanganSkill: number;
  bonus: number;
  bonusKhusus: number;
  potonganBpjsKetenagakerjaan: number;
  potonganBpjsPensiun: number;
  potonganBpjsKesehatan: number;
  potonganKoperasi: number;
  potonganToko: number;
  potonganTerlambat: number;
  terlambatCount: number; // count of late check-ins

  totalPotongan: number; // deductions based on Alpha, Sakit, Ijin, and new deductions
  totalGajiBersih: number;
  dynamicValues?: Record<string, number>;
  
  // Non-permanent & Cooperative Deductions breakdown
  potonganBelanjaKoperasi?: number;
  potonganIuranKoperasi?: number;
  nonPermanentDeductionsTotal?: number;
  nonPermanentDeductionItems?: PotonganKaryawanDetail[];
  isDeductionInherited?: boolean;

  // Prestasi & Penghargaan dynamic bonus
  tambahanBonusPrestasi?: number;
  prestasiRecordsDetail?: PrestasiRecord[];
}

// ==========================================
// MASTER & RINCIAN POTONGAN GAJI NON-PERMANEN (KOPERASI & LAINNYA)
// ==========================================
export type KategoriPotonganNonPermanen = 'Koperasi' | 'Kasbon' | 'Iuran' | 'Tabungan' | 'Lainnya';

export interface JenisPotonganItem {
  id: string; // e.g. "belanja_koperasi", "iuran_koperasi", or custom generated id
  kode: string; // e.g. "POT-KOP-01"
  nama: string; // e.g. "Potongan Belanja Koperasi", "Potongan Iuran / Tabungan Koperasi"
  kategori: KategoriPotonganNonPermanen;
  deskripsi?: string;
  isDefault?: boolean; // Default system categories cannot be accidentally deleted
  isActive: boolean;
}

export interface PotonganKaryawanDetail {
  id: string; // unique item id
  jenisPotonganId: string;
  jenisPotonganNama: string;
  nominal: number;
  keterangan?: string;
  tanggalTransaksi?: string; // YYYY-MM-DD
}

export interface EmployeePeriodDeduction {
  id: string; // format: `${periodeKey}_${nik}` e.g. "2026-06_EMP004"
  periodeKey: string; // format: YYYY-MM (e.g. "2026-06")
  periodeNama: string; // e.g. "Juni 2026"
  nik: string;
  nama: string;
  jabatan: string;
  departemen?: string;
  items: PotonganKaryawanDetail[];
  totalPotongan: number; // sum of items
  catatan?: string;
  updatedAt?: string;
  updatedBy?: string;
  isLocked?: boolean; // if period is closed/tutup buku
}

export interface PayrollPeriod {
  id: string;
  namaPeriode: string; // e.g., "Juni 2026"
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  status: 'Draft' | 'Selesai';
}

export interface RegulasiKhususConfig {
  aktifkanAturanPulangAwal: boolean; // default: true
  maxMenitIjinTidakHadir: number;    // default: 240 (<= 240m -> Ijin Tidak Hadir)
  minMenitSetengahHari: number;      // default: 241
  maxMenitSetengahHari: number;      // default: 360 (241-360m -> Masuk Setengah Hari)
  minMenitFullHari: number;          // default: 361 (>= 361m -> Masuk Full 1 Hari)
  minimalDurasiLemburIstirahatMenit: number; // default: 30 (minimal 30m dari jam istirahat)
  potonganLemburTelatPer15Menit?: number;
  dendaAlphaPerHari?: number;
  syaratMasukGajiSetengahHari?: string;
  persentaseSetengahHari?: number;
}

export interface ShiftConfig {
  id: 'dayshift' | 'shift1' | 'shift2' | 'shift3';
  namaShift: string;
  jamMasuk: string;                     // HH:mm, e.g. "08:00"
  jamPulang: string;                    // HH:mm, e.g. "17:00"
  toleransiKeterlambatanMenit: number; // in minutes, e.g. 15
  keterangan?: string;
}

export interface DayshiftSabtuConfig {
  aktifkan: boolean;
  jamMasuk: string;            // HH:mm, e.g. "08:00"
  jamPulang: string;           // HH:mm, e.g. "13:00"
  durasiIstirahatMenit: number; // in minutes, e.g. 0 or 30
  keterangan?: string;
}

export interface BreakScheduleConfig {
  // Senin - Kamis
  jamMulaiSeninKamis: string;    // HH:mm, e.g. "12:00"
  jamSelesaiSeninKamis: string;  // HH:mm, e.g. "13:00"
  durasiSeninKamisMenit: number; // e.g. 60
  
  // Hari Jum'at
  jamMulaiJumat: string;         // HH:mm, e.g. "11:30"
  jamSelesaiJumat: string;       // HH:mm, e.g. "13:00"
  durasiJumatMenit: number;      // e.g. 90
}

export interface PeriodeCutoffConfig {
  tanggalMulaiCutoff: number; // e.g. 26 (default: 26)
  tanggalTutupBuku: number;   // e.g. 25 (default: 25)
  keterangan?: string;
}

export interface WorkScheduleConfig {
  jamMasukStandard: string;      // HH:mm, e.g. "08:00"
  jamPulangStandard: string;     // HH:mm, e.g. "17:00"
  durasiIstirahatMenit: number;  // in minutes, e.g. 60
  toleransiKeterlambatanMenit: number; // in minutes, e.g. 15
  regulasiKhusus?: RegulasiKhususConfig;
  
  // Multishift, Sabtu Dayshift & Break Schedules
  shifts?: {
    dayshift: ShiftConfig;
    shift1: ShiftConfig;
    shift2: ShiftConfig;
    shift3: ShiftConfig;
  };
  sabtuDayshift?: DayshiftSabtuConfig;
  jadwalIstirahat?: BreakScheduleConfig;
  periodeCutoff?: PeriodeCutoffConfig;
}

export function normalizeWorkSchedule(parsed?: Partial<WorkScheduleConfig> | null): WorkScheduleConfig {
  const jamMasukStd = parsed?.jamMasukStandard || '08:00';
  const jamPulangStd = parsed?.jamPulangStandard || '17:00';
  const tolMins = parsed?.toleransiKeterlambatanMenit ?? 15;
  const breakMins = parsed?.durasiIstirahatMenit ?? 60;

  return {
    jamMasukStandard: jamMasukStd,
    jamPulangStandard: jamPulangStd,
    durasiIstirahatMenit: breakMins,
    toleransiKeterlambatanMenit: tolMins,
    regulasiKhusus: {
      minimalDurasiLemburIstirahatMenit: parsed?.regulasiKhusus?.minimalDurasiLemburIstirahatMenit ?? 30,
      potonganLemburTelatPer15Menit: parsed?.regulasiKhusus?.potonganLemburTelatPer15Menit ?? 0,
      dendaAlphaPerHari: parsed?.regulasiKhusus?.dendaAlphaPerHari ?? 0,
      aktifkanAturanPulangAwal: parsed?.regulasiKhusus?.aktifkanAturanPulangAwal ?? true,
      maxMenitIjinTidakHadir: parsed?.regulasiKhusus?.maxMenitIjinTidakHadir ?? 240,
      minMenitSetengahHari: parsed?.regulasiKhusus?.minMenitSetengahHari ?? 241,
      maxMenitSetengahHari: parsed?.regulasiKhusus?.maxMenitSetengahHari ?? 360,
      minMenitFullHari: parsed?.regulasiKhusus?.minMenitFullHari ?? 361,
      syaratMasukGajiSetengahHari: parsed?.regulasiKhusus?.syaratMasukGajiSetengahHari ?? 'Ijin Resmi (Sakit/Ijin Kantor)',
      persentaseSetengahHari: parsed?.regulasiKhusus?.persentaseSetengahHari ?? 50
    },
    shifts: {
      dayshift: {
        id: 'dayshift',
        namaShift: parsed?.shifts?.dayshift?.namaShift || 'Dayshift (Kantor)',
        jamMasuk: parsed?.shifts?.dayshift?.jamMasuk || jamMasukStd,
        jamPulang: parsed?.shifts?.dayshift?.jamPulang || jamPulangStd,
        toleransiKeterlambatanMenit: parsed?.shifts?.dayshift?.toleransiKeterlambatanMenit ?? tolMins,
        keterangan: parsed?.shifts?.dayshift?.keterangan || 'Jam kerja standar perkantoran Senin - Jumat'
      },
      shift1: {
        id: 'shift1',
        namaShift: parsed?.shifts?.shift1?.namaShift || 'Shift 1 (Pagi)',
        jamMasuk: parsed?.shifts?.shift1?.jamMasuk || '07:00',
        jamPulang: parsed?.shifts?.shift1?.jamPulang || '15:00',
        toleransiKeterlambatanMenit: parsed?.shifts?.shift1?.toleransiKeterlambatanMenit ?? 15,
        keterangan: parsed?.shifts?.shift1?.keterangan || 'Shift pagi operasional/produksi'
      },
      shift2: {
        id: 'shift2',
        namaShift: parsed?.shifts?.shift2?.namaShift || 'Shift 2 (Siang)',
        jamMasuk: parsed?.shifts?.shift2?.jamMasuk || '15:00',
        jamPulang: parsed?.shifts?.shift2?.jamPulang || '23:00',
        toleransiKeterlambatanMenit: parsed?.shifts?.shift2?.toleransiKeterlambatanMenit ?? 15,
        keterangan: parsed?.shifts?.shift2?.keterangan || 'Shift siang/sore operasional/produksi'
      },
      shift3: {
        id: 'shift3',
        namaShift: parsed?.shifts?.shift3?.namaShift || 'Shift 3 (Malam)',
        jamMasuk: parsed?.shifts?.shift3?.jamMasuk || '23:00',
        jamPulang: parsed?.shifts?.shift3?.jamPulang || '07:00',
        toleransiKeterlambatanMenit: parsed?.shifts?.shift3?.toleransiKeterlambatanMenit ?? 15,
        keterangan: parsed?.shifts?.shift3?.keterangan || 'Shift malam operasional/produksi'
      }
    },
    sabtuDayshift: {
      aktifkan: parsed?.sabtuDayshift?.aktifkan ?? true,
      jamMasuk: parsed?.sabtuDayshift?.jamMasuk || '08:00',
      jamPulang: parsed?.sabtuDayshift?.jamPulang || '13:00',
      durasiIstirahatMenit: parsed?.sabtuDayshift?.durasiIstirahatMenit ?? 0
    },
    jadwalIstirahat: {
      jamMulaiSeninKamis: parsed?.jadwalIstirahat?.jamMulaiSeninKamis || '12:00',
      jamSelesaiSeninKamis: parsed?.jadwalIstirahat?.jamSelesaiSeninKamis || '13:00',
      durasiSeninKamisMenit: parsed?.jadwalIstirahat?.durasiSeninKamisMenit ?? breakMins,
      jamMulaiJumat: parsed?.jadwalIstirahat?.jamMulaiJumat || '11:30',
      jamSelesaiJumat: parsed?.jadwalIstirahat?.jamSelesaiJumat || '13:00',
      durasiJumatMenit: parsed?.jadwalIstirahat?.durasiJumatMenit ?? 90
    },
    periodeCutoff: {
      tanggalMulaiCutoff: parsed?.periodeCutoff?.tanggalMulaiCutoff ?? 26,
      tanggalTutupBuku: parsed?.periodeCutoff?.tanggalTutupBuku ?? 25,
      keterangan: parsed?.periodeCutoff?.keterangan || 'Periode penggajian dihitung dari tanggal 26 bulan lalu hingga tanggal 25 bulan ini (Tutup Buku).'
    }
  };
}

export interface CompanyProfile {
  namaPerusahaan: string;
  slogan: string;
  alamat: string;
  telepon: string;
  email: string;
  website: string;
  logoUrl?: string; // base64 string or image path
}

export interface DynamicField {
  id: string;
  name: string;
  type: 'tambahan' | 'potongan';
  defaultValue: number;
}

export interface PayrollParameters {
  potonganAlpha: number;
  potonganIjin: number;
  potonganSakit: number;
  tarifLembur: number;
  
  // Dynamic Attendance & Incentive Parameters
  insentifKehadiran?: number; // Default 60000
  insentifTambahan?: number;  // Default 35000
  potonganAlphaMultiplier?: number; // Default 2 (2x Gaji Pokok Harian)

  potonganBpjsKetenagakerjaan: number;
  potonganBpjsPensiun: number;
  potonganBpjsKesehatan: number;
  tunjanganSkill: number;
  bonus: number;
  potonganKoperasi: number;
  potonganToko: number;
  potonganTerlambat: number; // penalty per-late
  bonusKhusus: number;
  
  // BPJS Ketenagakerjaan Dynamic Calculations
  bpjsKetenagakerjaan_enabled?: boolean;
  bpjsKesehatan_enabled?: boolean;
  bpjs_kes_nominal?: number;
  bpjsKetenagakerjaan_isDynamic?: boolean;
  bpjsKetenagakerjaan_jht_enabled?: boolean;
  bpjsKetenagakerjaan_jht_rate?: number;
  bpjs_jht_nominal?: number;
  bpjsKetenagakerjaan_jkk_enabled?: boolean;
  bpjsKetenagakerjaan_jkk_rate?: number;
  bpjs_jkk_nominal?: number;
  bpjsKetenagakerjaan_jkm_enabled?: boolean;
  bpjsKetenagakerjaan_jkm_rate?: number;
  bpjs_jkm_nominal?: number;
  bpjsKetenagakerjaan_jp_enabled?: boolean;
  bpjsKetenagakerjaan_jp_rate?: number;
  bpjs_jp_nominal?: number;
  bpjsKetenagakerjaan_jkp_enabled?: boolean;
  bpjsKetenagakerjaan_jkp_rate?: number;
  bpjs_jkp_nominal?: number;

  // BPJS Kesehatan Dynamic Calculations
  bpjsKesehatan_isDynamic?: boolean;
  bpjsKesehatan_rate?: number;

  // Holiday Overtime rate
  tarifLemburHariLibur?: number;

  // Overtime Categories (Dynamic)
  overtimeCategories?: OvertimeCategory[];

  // UMR Rate for THR & Payroll calculations
  umrNominal?: number; // Default e.g. Rp 4.500.000

  dynamicFields?: DynamicField[];
}

export interface OvertimeCategory {
  id: string;
  kode: string; // e.g. "LMB-PRT"
  nama: string; // e.g. "Perintah Lembur Hari Kerja"
  tipe: 'Perintah Lembur' | 'Hari Libur' | 'Istirahat' | 'Lainnya';
  tarifPerJam: number;
  keterangan: string;
  isSystemDefault?: boolean;
  minimalDurasiMenit?: number; // Minimal duration in minutes, e.g. 30 for Istirahat
}

export interface ThrPaymentRecord {
  id: string;
  nik: string;
  nama: string;
  jabatan: string;
  statusPekerjaan?: string;
  tanggalMasuk: string; // YYYY-MM-DD
  masaKerjaHari: number;
  masaKerjaFormatted: string; // e.g. "450 Hari (1 Thn 2 Bln)"
  isFullOneYear: boolean; // true if masaKerjaHari >= 365
  acuanGaji: 'Gaji Pokok' | 'UMR' | 'Mana Lebih Tinggi';
  basisGajiNominal: number; // nominal Gaji Pokok or UMR
  rumusDeskripsi: string; // e.g. "Full 100% Gaji Pokok" or "(250 / 365) x Rp 4.500.000"
  nominalThr: number;
  bonusTambahan?: number; // Optional custom bonus THR
  totalDiterima: number;
  periodeHariRaya: string; // e.g. "THR Idul Fitri 2026"
  tanggalPembayaran: string; // YYYY-MM-DD
  statusPembayaran: 'Lunas' | 'Belum Dibayar' | 'Diproses';
  catatan?: string;
}

export interface CustomHoliday {
  id: string; // formatted as YYYY-MM-DD
  date: string; // YYYY-MM-DD
  name: string; // name of the holiday
  isManual?: boolean;
}

export interface OvertimeRecord {
  id: string;
  nik: string;
  nama: string;
  jabatan: string;
  tanggal: string; // YYYY-MM-DD
  jamMulai: string; // HH:mm
  jamSelesai: string; // HH:mm
  totalJam: number; // in hours
  jenisLembur: 'Hari Kerja' | 'Hari Libur / Akhir Pekan' | string;
  kategoriLemburId?: string;
  tarifPerJam: number;
  totalBiaya: number; // Rp
  keterangan: string;
  status: 'Disetujui' | 'Pending' | 'Ditolak';
  disetujuiOleh?: string;
  createdAt?: string;
}

export interface LeaveCategory {
  id: string;
  kode: string; // e.g. CT-01
  nama: string; // e.g. Cuti Tahunan
  kuotaHari: number; // e.g. 12
  potongKuotaTahunan: boolean;
  potongGaji: boolean;
  butuhLampiran: boolean;
  deskripsi: string;
}

export interface LeaveRecord {
  id: string;
  nik: string;
  nama: string;
  jabatan: string;
  kategoriCutiId: string;
  kategoriCutiNama: string;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  jumlahHari: number;
  sisaKuotaSaatIni?: number;
  alasan: string;
  lampiranUrl?: string;
  status: 'Disetujui' | 'Pending' | 'Ditolak';
  disetujuiOleh?: string;
  createdAt?: string;
}

export type JenisMutasi = 
  | 'Perpanjangan Kontrak'
  | 'Pengangkatan Karyawan Tetap'
  | 'Resign / Pengunduran Diri'
  | 'PHK / Pemutusan Hubungan Kerja'
  | 'Mutasi Jabatan'
  | 'Mutasi Divisi'
  | 'Mutasi Grup Kerja'
  | 'Reaktivasi Karyawan';

export interface MutationRecord {
  id: string;
  employeeId: string;
  nik: string;
  nama: string;
  tanggalEfektif: string; // YYYY-MM-DD
  jenisMutasi: JenisMutasi;
  statusSebelumnya: string;
  statusBaru: string;
  kontrakSebelumnya?: {
    mulai?: string;
    akhir?: string;
    durasi?: string;
  };
  kontrakBaru?: {
    mulai?: string;
    akhir?: string;
    durasi?: string;
  };
  jabatanSebelumnya?: string;
  jabatanBaru?: string;
  departemenSebelumnya?: string;
  departemenBaru?: string;
  grupSebelumnya?: string;
  grupBaru?: string;
  alasan?: string;
  keterangan?: string;
  nomorSk?: string;
  clearanceStatus?: {
    asetDiserahkan: boolean;
    idCardDikembalikan: boolean;
    pekerjaanDiserahterimakan: boolean;
    clearanceKeuangan: boolean;
  };
  createdBy?: string;
  createdAt: string;
}

// ==========================================
// PRESTASI & PENGHARGAAN KARYAWAN
// ==========================================
export type KategoriPrestasi = 
  | 'Employee of the Month'
  | 'Disiplin & Kehadiran Sempurna'
  | 'Pencapaian Target / KPI Terbaik'
  | 'Inovasi & Efisiensi Kerja'
  | 'Loyalitas & Dedikasi Kerja'
  | 'Sertifikasi Keahlian'
  | 'Penghargaan Khusus Manajemen';

export type BentukReward = 
  | 'Piagam / Sertifikat'
  | 'Bonus Finansial (Uang Tunai)'
  | 'Piagam + Bonus Finansial'
  | 'Promosi Jabatan / Kenaikan Golongan'
  | 'Cuti Tambahan'
  | 'Plakat & Souvenir';

export interface PrestasiRecord {
  id: string;
  employeeId: string;
  nik: string;
  nama: string;
  jabatan: string;
  departemen: string;
  tanggalPenghargaan: string; // YYYY-MM-DD
  kategori: KategoriPrestasi;
  judulPrestasi: string;
  deskripsi: string;
  bentukReward: BentukReward;
  nominalReward?: number; // Rp jika reward berupa uang/bonus
  nominalBonus?: number;
  rewardNominal?: number;
  jumlahHariKerja?: number; // Jumlah hari kerja sesuai rekap absensi
  nominalPerHari?: number; // Nominal Hadiah / Bonus per hari kerja (Rp)
  totalBonusPrestasi?: number; // Hasil perhitungan: nominalPerHari * jumlahHariKerja
  nomorPiagam?: string; // e.g. PGM/HRD-REWARD/2026/08/001
  diberikanOleh: string; // Nama Manajer / Direktur
  pemberiPenghargaan?: string;
  jabatanPemberi?: string;
  tingkatPrestasi?: string;
  dampakPositif?: string;
  lampiranUrl?: string; // URL / Base64 gambar piagam atau foto penyerahan
  catatan?: string;
  keterangan?: string;
  createdAt: string;
  createdBy?: string;
}

// ==========================================
// PELANGGARAN & SURAT PERINGATAN (SP 1, SP 2, SP 3)
// ==========================================
export type JenisSanksiSp = 
  | 'Teguran Lisan'
  | 'Teguran Tertulis'
  | 'Surat Peringatan I (SP 1)'
  | 'Surat Peringatan II (SP 2)'
  | 'Surat Peringatan III (SP 3)'
  | 'Skorsing Sementara'
  | 'Pemutusan Hubungan Kerja (PHK)';

export type TingkatPelanggaran = 'Ringan' | 'Sedang' | 'Berat';

export type StatusSp = 
  | 'Aktif' 
  | 'Kadaluarsa / Selesai' 
  | 'Dibatalkan / Pemulihan' 
  | 'Aktif Berlaku' 
  | 'Selesai / Kedaluwarsa' 
  | 'Pemutihan / Dicabut';

export interface PelanggaranSpRecord {
  id: string;
  employeeId: string;
  nik: string;
  nama: string;
  jabatan: string;
  departemen: string;
  nomorSurat: string; // e.g. 008/HRD-SP1/VIII/2026
  jenisSanksi: JenisSanksiSp;
  tingkatPelanggaran: TingkatPelanggaran;
  tanggalPelanggaran: string; // YYYY-MM-DD (tanggal kejadian)
  tanggalSurat: string; // YYYY-MM-DD (tanggal diterbitkan)
  tanggalBerakhir: string; // YYYY-MM-DD (otomatis +6 bulan untuk SP 1, 2, 3)
  tanggalBerlakuMulai?: string;
  tanggalBerlakuSampai?: string;
  tanggalSp?: string;
  tanggalBerakhirSp?: string;
  statusSp: StatusSp;
  pasalPelanggaran?: string; // misal Pasal 15 Ayat 2 Peraturan Perusahaan
  deskripsiPelanggaran: string; // Kronologi peristiwa
  kronologiPelanggaran?: string;
  dampakPelanggaran?: string; // Dampak terhadap operasional
  sanksiTambahan?: string; // misal Pemotongan insentif, larangan lembur sementara
  tindakanDisipliner?: string;
  targetPerbaikan?: string;
  sudahKonseling: boolean; // Apakah sudah dilakukan konseling & klarifikasi BAP
  komitmenKaryawan?: string; // Pernyataan komitmen perbaikan
  pejabatPenandatangan: string; // HR Manager / Direktur
  jabatanPenandatangan: string;
  lampiranBAP?: string; // Lampiran dokumen BAP / bukti
  catatanPemutihan?: string; // Catatan jika status dibatalkan/dipulihkan
  alasanPelanggaran?: string;
  diterbitkanOleh?: string;
  kategoriPelanggaran?: string;
  jenisSp?: string;
  createdAt: string;
  createdBy?: string;
}




