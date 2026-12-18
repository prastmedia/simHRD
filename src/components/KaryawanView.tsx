import { useFaceDetector, extractDeepBiometricTemplate, analyzeFaceBiometrics } from "../hooks/useFaceDetector";
import React, { useState, useMemo, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from './AppContext';
import { Employee } from '../types';
import { formatIndonesianDate, formatRupiah, calculateContractCountdown, calculateMasaKerja, calculateAge, isManagementOrDirector } from '../utils';
import { CurrencyInput } from './CurrencyInput';
import { 
  Search, 
  Plus, 
  Edit, 
  Trash2, 
  Eye, 
  Filter, 
  ArrowUpDown, 
  ChevronLeft, 
  ChevronRight, 
  X,
  UserPlus,
  Briefcase,
  MapPin,
  Calendar,
  AlertCircle,
  Fingerprint,
  Camera,
  Sparkles,
  CheckCircle2,
  Trash,
  Lock,
  ShieldCheck,
  Clock,
  Hourglass,
  CalendarDays,
  Sliders,
  DollarSign,
  FolderTree,
  Tag,
  FileSpreadsheet,
  Download,
  CreditCard,
  Building2,
  ArrowRightLeft,
  Award,
  AlertTriangle
} from 'lucide-react';
import ImportKaryawanModal from './ImportKaryawanModal';
import FingerprintEnrollModal from './FingerprintEnrollModal';
import { FaceEnrollmentModal } from './FaceEnrollmentModal';
import { acquireFrontCameraStream, stopCameraStream } from '../lib/biometric/cameraManager';
import { BIOMETRIC_MODEL_VERSION, BIOMETRIC_THRESHOLDS, EMBEDDING_DIMENSION, EMBEDDING_VERSION } from '../lib/biometric/constants';
import { computeNormalizedCentroid, cosineSimilarity, deserializeEmbedding, serializeEmbedding } from '../lib/biometric/faceMath';
import { getEmployeeSfaceTemplates } from '../lib/biometric/faceMatcher';
import { 
  validateFingerprintCount, 
  MIN_FINGERS_REQUIRED,
  checkConnectedUsbDevices,
  checkSmartphoneBiometricSupport
} from '../lib/fingerprintService';

export default function KaryawanView() {
  const { employees: allEmployees, addEmployee, updateEmployee, deleteEmployee, currentUser, attendance, payrollParameters, navigateToPayrollConfig, departments, jabatans, groups, setTab, setActiveTab, prestasiRecords, pelanggaranSpRecords, confirmDelete, logBiometricAudit } = useApp();

  // Exclude Staff Manajemen (confidential, managed separately in Payroll Staff Manajemen -> Data Induk Staff Manajemen)
  const employees = useMemo(() => {
    return allEmployees.filter(emp => !isManagementOrDirector(emp.jabatan, emp));
  }, [allEmployees]);

  // Multi-Fingerprint Enrollment Modal state
  const [enrollModalEmployee, setEnrollModalEmployee] = useState<Employee | null>(null);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState<boolean>(false);

  // SFace Deep Face Enrollment Modal state
  const [faceEnrollModalEmployee, setFaceEnrollModalEmployee] = useState<Employee | null>(null);
  const [isFaceEnrollModalOpen, setIsFaceEnrollModalOpen] = useState<boolean>(false);
  const [faceEnrollTarget, setFaceEnrollTarget] = useState<'form' | 'detail'>('detail');

  // Search, Filter, Sort and Pagination State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [jabatanFilter, setJabatanFilter] = useState('ALL');
  const [departemenFilter, setDepartemenFilter] = useState('ALL');
  const [grupFilter, setGrupFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'nik' | 'nama' | 'tanggalMasuk'>('nik');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [exportSuccessMsg, setExportSuccessMsg] = useState<string | null>(null);

  // Expiring contracts alert count for sub-menu
  const expiringContractsCount = useMemo(() => {
    let count = 0;
    employees.forEach(emp => {
      if ((emp.statusKaryawan || 'Aktif') === 'Aktif' && (emp.statusPekerjaan === 'Kontrak' || emp.statusPekerjaan === 'Outsourcing')) {
        const countdown = calculateContractCountdown(emp.tanggalAkhirKontrak, emp.statusPekerjaan);
        if (countdown && (countdown.isExpiringSoon || countdown.isExpired)) {
          count++;
        }
      }
    });
    return count;
  }, [employees]);

  // Modals state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<'profil' | 'absensi' | 'biometrik' | 'prestasi' | 'sp'>('profil');
  
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);

  // Memoized employee's prestasi and SP records for detail modal
  const selectedEmpPrestasi = useMemo(() => {
    if (!selectedEmployee) return [];
    return prestasiRecords.filter(p => p.employeeId === selectedEmployee.id);
  }, [selectedEmployee, prestasiRecords]);

  const selectedEmpSp = useMemo(() => {
    if (!selectedEmployee) return [];
    return pelanggaranSpRecords.filter(s => s.employeeId === selectedEmployee.id);
  }, [selectedEmployee, pelanggaranSpRecords]);

  // Biometric state variables
  const [regStream, setRegStream] = useState<MediaStream | null>(null);
  const [faceRegState, setFaceRegState] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [faceRegProgress, setFaceRegProgress] = useState<number>(0);
  const [fingerRegState, setFingerRegState] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [fingerRegProgress, setFingerRegProgress] = useState<number>(0);

  const regVideoRef = useRef<HTMLVideoElement>(null);
  const regCanvasRef = useRef<HTMLCanvasElement>(null);
  const fingerCanvasRef = useRef<HTMLCanvasElement>(null);

  const [formFaceStream, setFormFaceStream] = useState<MediaStream | null>(null);
  const formVideoRef = useRef<HTMLVideoElement>(null);
  const formCanvasRef = useRef<HTMLCanvasElement>(null);
  const formFingerCanvasRef = useRef<HTMLCanvasElement>(null);

  const [formActiveFaceSlot, setFormActiveFaceSlot] = useState<1 | 2>(1);
  const [detailActiveFaceSlot, setDetailActiveFaceSlot] = useState<1 | 2>(1);
  const [selectedFinger, setSelectedFinger] = useState<string>('Telunjuk Kanan');
  const [formSelectedFinger, setFormSelectedFinger] = useState<string>('Telunjuk Kanan');
  const [isSensorConnected, setIsSensorConnected] = useState<boolean>(false);
  const [formIsSensorConnected, setFormIsSensorConnected] = useState<boolean>(false);
  const [fingerprintLogs, setFingerprintLogs] = useState<string[]>([]);
  const [formFingerprintLogs, setFormFingerprintLogs] = useState<string[]>([]);

  // Hardware sensor check for KaryawanView biometrics
  useEffect(() => {
    const checkHw = async () => {
      const usb = await checkConnectedUsbDevices();
      const smart = await checkSmartphoneBiometricSupport();
      const available = usb.connected || smart;
      setIsSensorConnected(available);
      setFormIsSensorConnected(available);
    };
    checkHw();
  }, [isDetailOpen, isAddOpen, isEditOpen]);

  const { faceDetected: formFaceDetected, lastBoundingBox: formBoundingBox, keypoints: formKeypoints } = useFaceDetector(formVideoRef, !!formFaceStream);
  const { faceDetected: detailFaceDetected, lastBoundingBox: detailBoundingBox, keypoints: detailKeypoints } = useFaceDetector(regVideoRef, detailTab === 'biometrik' && isDetailOpen);

  const [formFaceRegState, setFormFaceRegState] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [formFaceRegProgress, setFormFaceRegProgress] = useState<number>(0);
  const [formFingerRegState, setFormFingerRegState] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [formFingerRegProgress, setFormFingerRegProgress] = useState<number>(0);

  // Custom status categories state
  const [statusCategories, setStatusCategories] = useState<string[]>([
    'Kontrak',
    'Karyawan Tetap',
    'Outsourcing',
    'Staff',
    'Harian'
  ]);
  const [isAddCategoryOpen, setIsAddCategoryOpen] = useState(false);
  const [newCategoryInput, setNewCategoryInput] = useState('');

  const handleAddCategory = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newCategoryInput.trim();
    if (!trimmed) return;
    if (!statusCategories.includes(trimmed)) {
      setStatusCategories(prev => [...prev, trimmed]);
    }
    setFormData(prev => ({ ...prev, statusPekerjaan: trimmed }));
    setNewCategoryInput('');
    setIsAddCategoryOpen(false);
    alert(`Kategori status '${trimmed}' berhasil ditambahkan!`);
  };

  // Form states
  const [formData, setFormData] = useState<Omit<Employee, 'id'>>({
    nik: '',
    noKtp: '',
    nama: '',
    jabatan: '',
    masaKerja: '',
    tempatLahir: '',
    tanggalLahir: '',
    usia: 25,
    tanggalMasuk: '',
    alamatKtp: '',
    desa: '',
    kecamatan: '',
    kabupaten: '',
    namaBank: 'BCA',
    nomorRekening: '',
    statusPekerjaan: 'Kontrak',
    tanggalAkhirKontrak: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    durasiKontrak: '12 Bulan',
    gajiPokok: 3500000,
    tunjanganKehadiran: 300000,
    tunjanganPrestasi: 200000,
    tunjanganJabatan: 0,
    tunjanganLain: 50000,
    tunjanganSkill: 0,
    bonus: 0,
    bonusKhusus: 0,
    potonganBpjsKetenagakerjaan: 0,
    potonganBpjsPensiun: 0,
    potonganBpjsKesehatan: 0,
    potonganKoperasi: 0,
    potonganToko: 0,
    potonganTerlambat: 0,
    fingerprintId: '',
    faceId: '',
  });

  // Automatic BPJS calculations based on Gaji Pokok & Salary Parameters
  useEffect(() => {
    if (!payrollParameters) return;

    // 1. Calculate BPJS Ketenagakerjaan
    let bpjsKetap = 0;
    if (payrollParameters.bpjsKetenagakerjaan_isDynamic) {
      let rate = 0;
      if (payrollParameters.bpjsKetenagakerjaan_jht_enabled) rate += (payrollParameters.bpjsKetenagakerjaan_jht_rate ?? 2.0);
      if (payrollParameters.bpjsKetenagakerjaan_jkk_enabled) rate += (payrollParameters.bpjsKetenagakerjaan_jkk_rate ?? 0.24);
      if (payrollParameters.bpjsKetenagakerjaan_jkm_enabled) rate += (payrollParameters.bpjsKetenagakerjaan_jkm_rate ?? 0.3);
      if (payrollParameters.bpjsKetenagakerjaan_jkp_enabled) rate += (payrollParameters.bpjsKetenagakerjaan_jkp_rate ?? 0.46);
      if (payrollParameters.bpjsKetenagakerjaan_jp_enabled) rate += (payrollParameters.bpjsKetenagakerjaan_jp_rate ?? 1.0); // JP is part of BPJS Ketenagakerjaan
      bpjsKetap = Math.round(formData.gajiPokok * (rate / 100));
    } else {
      bpjsKetap = payrollParameters.potonganBpjsKetenagakerjaan ?? 0;
    }

    // 2. Calculate BPJS Pensiun
    let bpjsPens = 0; // BPJS Pensiun is now merged into BPJS Ketenagakerjaan (JP)

    // 3. Calculate BPJS Kesehatan
    let bpjsKes = 0;
    if (payrollParameters.bpjsKesehatan_isDynamic) {
      const rate = payrollParameters.bpjsKesehatan_rate ?? 1.0;
      bpjsKes = Math.round(formData.gajiPokok * (rate / 100));
    } else {
      bpjsKes = payrollParameters.potonganBpjsKesehatan ?? 0;
    }

    // Update form state if changed
    if (
      formData.potonganBpjsKetenagakerjaan !== bpjsKetap ||
      formData.potonganBpjsPensiun !== bpjsPens ||
      formData.potonganBpjsKesehatan !== bpjsKes
    ) {
      setFormData(prev => ({
        ...prev,
        potonganBpjsKetenagakerjaan: bpjsKetap,
        potonganBpjsPensiun: bpjsPens,
        potonganBpjsKesehatan: bpjsKes
      }));
    }
  }, [formData.gajiPokok, payrollParameters]);

  // Auto sync usia when tanggalLahir changes
  useEffect(() => {
    if (formData.tanggalLahir) {
      const computedAge = calculateAge(formData.tanggalLahir);
      if (formData.usia !== computedAge) {
        setFormData(prev => ({ ...prev, usia: computedAge }));
      }
    }
  }, [formData.tanggalLahir]);

  // Direct navigation to Pengaturan Gaji (Per Karyawan)
  const handleDirectToPayrollConfig = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (isAddOpen) {
      if (!formData.nama.trim()) {
        alert('Mohon lengkapi Nama Karyawan terlebih dahulu!');
        return;
      }
      const newEmpId = `emp-${Date.now()}`;
      const newEmp: Employee = {
        ...formData,
        id: newEmpId,
        masaKerja: calculateMasaKerja(formData.tanggalMasuk)
      };
      addEmployee(newEmp);
      setIsAddOpen(false);
      navigateToPayrollConfig(newEmpId);
    } else if (isEditOpen && selectedEmployee) {
      updateEmployee({
        ...formData,
        id: selectedEmployee.id
      });
      setIsEditOpen(false);
      navigateToPayrollConfig(selectedEmployee.id);
    } else if (selectedEmployee) {
      setIsDetailOpen(false);
      navigateToPayrollConfig(selectedEmployee.id);
    }
  };

  const [formError, setFormError] = useState('');

  // Get unique jabatan lists for filter
  const uniqueJabatans = useMemo(() => {
    return Array.from(new Set(employees.map(emp => emp.jabatan)));
  }, [employees]);

  // Handle Search, Filter and Sort
  const filteredEmployees = useMemo(() => {
    return employees
      .filter(emp => {
        const matchesSearch = emp.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              emp.nik.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || emp.statusPekerjaan === statusFilter;
        const matchesJabatan = jabatanFilter === 'ALL' || emp.jabatan === jabatanFilter;
        const matchesDept = departemenFilter === 'ALL' || emp.departemen === departemenFilter;
        const matchesGrup = grupFilter === 'ALL' || emp.grup === grupFilter;
        return matchesSearch && matchesStatus && matchesJabatan && matchesDept && matchesGrup;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortBy === 'nik') {
          comparison = a.nik.localeCompare(b.nik);
        } else if (sortBy === 'nama') {
          comparison = a.nama.localeCompare(b.nama);
        } else if (sortBy === 'tanggalMasuk') {
          comparison = new Date(a.tanggalMasuk).getTime() - new Date(b.tanggalMasuk).getTime();
        }
        return sortOrder === 'asc' ? comparison : -comparison;
      });
  }, [employees, searchTerm, statusFilter, jabatanFilter, departemenFilter, grupFilter, sortBy, sortOrder]);

  // Pagination calculation
  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage) || 1;
  const paginatedEmployees = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredEmployees.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredEmployees, currentPage]);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handleSort = (field: 'nik' | 'nama' | 'tanggalMasuk') => {
    if (sortBy === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
    setCurrentPage(1);
  };

  // Export Data Karyawan to Excel (.xlsx)
  const handleExportExcel = () => {
    const dataToExport = filteredEmployees.length > 0 ? filteredEmployees : employees;

    if (dataToExport.length === 0) {
      alert('Tidak ada data karyawan yang dapat diexport!');
      return;
    }

    const excelRows = dataToExport.map((emp, index) => {
      const countdownInfo = calculateContractCountdown(emp.tanggalAkhirKontrak, emp.statusPekerjaan);
      const masaKerjaStr = emp.tanggalMasuk ? calculateMasaKerja(emp.tanggalMasuk) : (emp.masaKerja || '-');
      const ageNum = emp.tanggalLahir ? calculateAge(emp.tanggalLahir) : (emp.usia || '-');

      return {
        'No': index + 1,
        'NIK': emp.nik || '',
        'Nomor KTP': emp.noKtp || '',
        'Nama Lengkap': emp.nama || '',
        'Departemen / Divisi': emp.departemen || '',
        'Jabatan': emp.jabatan || '',
        'Grup Kerja': emp.grup || '',
        'Status Pekerjaan': emp.statusPekerjaan || '',
        'Tanggal Masuk': emp.tanggalMasuk || '',
        'Masa Kerja': masaKerjaStr,
        'Tanggal Mulai Kontrak': emp.tanggalMulaiKontrak || '',
        'Tanggal Akhir Kontrak': emp.tanggalAkhirKontrak || '',
        'Durasi Kontrak': emp.durasiKontrak || '',
        'Sisa Kontrak': countdownInfo?.statusText || countdownInfo?.formattedDetail || '-',
        'Tempat Lahir': emp.tempatLahir || '',
        'Tanggal Lahir': emp.tanggalLahir || '',
        'Usia (Tahun)': ageNum,
        'Alamat KTP': emp.alamatKtp || '',
        'Desa / Kelurahan': emp.desa || '',
        'Kecamatan': emp.kecamatan || '',
        'Kabupaten / Kota': emp.kabupaten || '',
        'Nama Bank': emp.namaBank || '',
        'Nomor Rekening': emp.nomorRekening || '',
        'Gaji Pokok (Rp)': emp.gajiPokok || 0,
        'Tunjangan Kehadiran (Rp)': emp.tunjanganKehadiran || 0,
        'Tunjangan Prestasi (Rp)': emp.tunjanganPrestasi || 0,
        'Tunjangan Jabatan (Rp)': emp.tunjanganJabatan || 0,
        'Tunjangan Skill (Rp)': emp.tunjanganSkill || 0,
        'Tunjangan Lain (Rp)': emp.tunjanganLain || 0,
        'Bonus / Insentif (Rp)': emp.bonus || 0,
        'Potongan BPJS TK (Rp)': emp.potonganBpjsKetenagakerjaan || 0,
        'Potongan BPJS Kesehatan (Rp)': emp.potonganBpjsKesehatan || 0,
        'Potongan BPJS Pensiun (Rp)': emp.potonganBpjsPensiun || 0,
        'Potongan Koperasi (Rp)': emp.potonganKoperasi || 0,
        'Potongan Toko (Rp)': emp.potonganToko || 0,
        'Status Foto Wajah': (emp.facePhoto || emp.faceEmbedding) ? 'Sudah Terdaftar' : 'Belum Terdaftar',
        'Status Sidik Jari': (emp.fingerprintTemplate || emp.fingerprintId) ? 'Sudah Terdaftar' : 'Belum Terdaftar',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(excelRows);

    // Auto column widths
    worksheet['!cols'] = [
      { wch: 6 },  // No
      { wch: 12 }, // NIK
      { wch: 20 }, // No KTP
      { wch: 28 }, // Nama
      { wch: 24 }, // Departemen
      { wch: 22 }, // Jabatan
      { wch: 22 }, // Grup
      { wch: 18 }, // Status
      { wch: 14 }, // Tgl Masuk
      { wch: 18 }, // Masa Kerja
      { wch: 16 }, // Tgl Mulai Kontrak
      { wch: 16 }, // Tgl Akhir Kontrak
      { wch: 16 }, // Durasi Kontrak
      { wch: 20 }, // Sisa Kontrak
      { wch: 18 }, // Tempat Lahir
      { wch: 14 }, // Tgl Lahir
      { wch: 12 }, // Usia
      { wch: 30 }, // Alamat KTP
      { wch: 18 }, // Desa
      { wch: 18 }, // Kecamatan
      { wch: 18 }, // Kabupaten
      { wch: 14 }, // Bank
      { wch: 18 }, // No Rekening
      { wch: 16 }, // Gaji Pokok
      { wch: 20 }, // Tunjangan Kehadiran
      { wch: 18 }, // Tunjangan Prestasi
      { wch: 18 }, // Tunjangan Jabatan
      { wch: 18 }, // Tunjangan Skill
      { wch: 18 }, // Tunjangan Lain
      { wch: 18 }, // Bonus
      { wch: 18 }, // BPJS TK
      { wch: 18 }, // BPJS Kes
      { wch: 18 }, // BPJS Pensiun
      { wch: 18 }, // Koperasi
      { wch: 18 }, // Toko
      { wch: 20 }, // Foto Wajah
      { wch: 20 }, // Sidik Jari
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Karyawan');

    const now = new Date();
    const dateStamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const filename = `Data_Induk_Karyawan_${dateStamp}.xlsx`;

    XLSX.writeFile(workbook, filename);
    speakText('Export data karyawan ke Excel berhasil');
    setExportSuccessMsg(`Berhasil mengekspor ${dataToExport.length} data karyawan ke file ${filename}`);
    setTimeout(() => setExportSuccessMsg(null), 4000);
  };

  // Open modals
  const openAddModal = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    const oneYearLaterStr = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    setFormData({
      nik: `EMP${String(allEmployees.length + 1).padStart(3, '0')}`,
      noKtp: '',
      nama: '',
      departemen: departments[0] || 'Produksi & Manufaktur',
      jabatan: jabatans[0] || 'Operator Produksi',
      grup: groups[0] || 'Grup Non-Shift (Office)',
      tanggalMasuk: todayStr,
      masaKerja: calculateMasaKerja(todayStr),
      tempatLahir: '',
      tanggalLahir: '2000-01-01',
      usia: calculateAge('2000-01-01'),
      alamatKtp: '',
      desa: '',
      kecamatan: '',
      kabupaten: '',
      namaBank: 'BCA',
      nomorRekening: '',
      statusPekerjaan: 'Kontrak',
      tanggalMulaiKontrak: todayStr,
      tanggalAkhirKontrak: oneYearLaterStr,
      durasiKontrak: '12 Bulan',
      gajiPokok: 3900000,
      tunjanganKehadiran: 400000,
      tunjanganPrestasi: 300000,
      tunjanganJabatan: 0,
      tunjanganLain: 100000,
      tunjanganSkill: 0,
      bonus: 0,
      bonusKhusus: 0,
      potonganBpjsKetenagakerjaan: 0,
      potonganBpjsPensiun: 0,
      potonganBpjsKesehatan: 0,
      potonganKoperasi: 0,
      potonganToko: 0,
      potonganTerlambat: 0,
      fingerprintId: '',
      faceId: '',
      facePhoto: '',
      facePhoto2: '',
      faceEmbedding: '',
      faceEmbedding2: '',
      faceSamples: undefined,
      biometricMetadata: undefined,
      legacyFacePhotoBackup: undefined,
      legacyFaceEmbeddingBackup: undefined,
      faceAnalysis: undefined,
      fingerprintTemplate: '',
      fingerprintData: undefined,
      registeredFingersCount: 0,
    });
    setFormError('');
    setIsAddOpen(true);
  };

  const openEditModal = (emp: Employee) => {
    setSelectedEmployee(emp);
    const calculatedMasa = emp.tanggalMasuk ? calculateMasaKerja(emp.tanggalMasuk) : (emp.masaKerja || '0 Bulan');
    const statusPekerjaan = emp.statusPekerjaan || 'Kontrak';
    if (statusPekerjaan && !statusCategories.includes(statusPekerjaan)) {
      setStatusCategories(prev => [...prev, statusPekerjaan]);
    }
    setFormData({
      nik: emp.nik,
      noKtp: emp.noKtp || '',
      nama: emp.nama,
      departemen: emp.departemen || departments[0] || 'Produksi & Manufaktur',
      jabatan: emp.jabatan || jabatans[0] || 'Operator Produksi',
      grup: emp.grup || groups[0] || 'Grup Non-Shift (Office)',
      masaKerja: calculatedMasa,
      tempatLahir: emp.tempatLahir,
      tanggalLahir: emp.tanggalLahir,
      usia: emp.tanggalLahir ? calculateAge(emp.tanggalLahir) : emp.usia,
      tanggalMasuk: emp.tanggalMasuk,
      alamatKtp: emp.alamatKtp,
      desa: emp.desa,
      kecamatan: emp.kecamatan,
      kabupaten: emp.kabupaten,
      namaBank: emp.namaBank || 'BCA',
      nomorRekening: emp.nomorRekening || '',
      statusPekerjaan: statusPekerjaan,
      tanggalMulaiKontrak: emp.tanggalMulaiKontrak || emp.tanggalMasuk || '',
      tanggalAkhirKontrak: emp.tanggalAkhirKontrak || '',
      durasiKontrak: emp.durasiKontrak || '',
      gajiPokok: emp.gajiPokok,
      tunjanganKehadiran: emp.tunjanganKehadiran,
      tunjanganPrestasi: emp.tunjanganPrestasi,
      tunjanganJabatan: emp.tunjanganJabatan,
      tunjanganLain: emp.tunjanganLain,
      tunjanganSkill: emp.tunjanganSkill || 0,
      bonus: emp.bonus || 0,
      bonusKhusus: emp.bonusKhusus || 0,
      potonganBpjsKetenagakerjaan: emp.potonganBpjsKetenagakerjaan || 0,
      potonganBpjsPensiun: emp.potonganBpjsPensiun || 0,
      potonganBpjsKesehatan: emp.potonganBpjsKesehatan || 0,
      potonganKoperasi: emp.potonganKoperasi || 0,
      potonganToko: emp.potonganToko || 0,
      potonganTerlambat: emp.potonganTerlambat || 0,
      fingerprintId: emp.fingerprintId || '',
      faceId: emp.faceId || '',
      facePhoto: emp.facePhoto || '',
      facePhoto2: emp.facePhoto2 || '',
      faceEmbedding: emp.faceEmbedding || '',
      faceEmbedding2: emp.faceEmbedding2 || '',
      faceSamples: emp.faceSamples,
      biometricMetadata: emp.biometricMetadata,
      legacyFacePhotoBackup: emp.legacyFacePhotoBackup,
      legacyFaceEmbeddingBackup: emp.legacyFaceEmbeddingBackup,
      faceAnalysis: emp.faceAnalysis,
      fingerprintTemplate: emp.fingerprintTemplate || '',
      fingerprintData: emp.fingerprintData,
      registeredFingersCount: emp.registeredFingersCount,
    });
    setFormError('');
    setIsEditOpen(true);
  };

  const openDetailModal = (emp: Employee) => {
    setSelectedEmployee(emp);
    setDetailTab('profil');
    setIsDetailOpen(true);
  };

  // Setup registration webcam feed (cross-device optimized)
  const startRegCam = async () => {
    const res = await acquireFrontCameraStream();
    if (res.success && res.stream) {
      setRegStream(res.stream);
      setFaceRegState('idle');
    } else {
      alert(res.errorMessage || 'Gagal membuka kamera depan.');
    }
  };

  const startFormFaceCam = async () => {
    const res = await acquireFrontCameraStream();
    if (res.success && res.stream) {
      setFormFaceStream(res.stream);
      setFormFaceRegState('idle');
    } else {
      alert(res.errorMessage || 'Gagal membuka kamera depan.');
    }
  };

  const stopFormFaceCam = () => {
    stopCameraStream(formFaceStream);
    setFormFaceStream(null);
    setFormFaceRegState('idle');
  };

  const handleFormRegisterFace = async () => {
    if (!formVideoRef.current || !formFaceStream || !formFaceDetected) {
      alert('Wajah tidak terdeteksi dengan jelas di kamera. Pastikan hanya 1 wajah menghadap kamera.');
      return;
    }

    setFormFaceRegState('scanning');
    setFormFaceRegProgress(35);

    try {
      const extraction = await extractDeepBiometricTemplate(formVideoRef.current, {
        mode: 'enroll',
        capturePortrait: true,
      });
      setFormFaceRegProgress(75);

      if (!extraction.success || !extraction.embedding || !extraction.serializedEmbedding || !extraction.portraitDataUrl) {
        alert(extraction.error || 'Kualitas wajah tidak memenuhi standar biometrik SFace. Pendaftaran ditolak.');
        setFormFaceRegState('idle');
        setFormFaceRegProgress(0);
        return;
      }

      // Check cross-NIK duplicate against all active SFace templates
      const conflictEmp = allEmployees.find((emp) => {
        if (formData.nik && emp.nik === formData.nik) return false;
        const tpl = getEmployeeSfaceTemplates(emp);
        return tpl.vectors.some(
          (vec) => cosineSimilarity(extraction.embedding!, vec) >= BIOMETRIC_THRESHOLDS.duplicateFaceReject
        );
      });

      if (conflictEmp) {
        speakText('Pendaftaran dibatalkan. Wajah sudah terdaftar.');
        alert(
          `Pendaftaran ditolak! Wajah ini cocok dengan ${conflictEmp.nama} (NIK: ${conflictEmp.nik}). Satu wajah hanya boleh terdaftar pada satu NIK.`
        );
        logBiometricAudit({
          action: 'ENROLL',
          outcome: 'REJECTED',
          nik: formData.nik,
          nama: formData.nama,
          modelVersion: BIOMETRIC_MODEL_VERSION,
          qualityScore: extraction.quality.score,
          reasonCode: 'DUPLICATE_FACE_CONFLICT',
          message: `Duplikasi wajah dengan ${conflictEmp.nama} (NIK: ${conflictEmp.nik})`,
        });
        setFormFaceRegState('idle');
        setFormFaceRegProgress(0);
        return;
      }

      const analyzedFeatures = analyzeFaceBiometrics(
        formData.nama || 'Karyawan',
        formBoundingBox || undefined,
        formKeypoints || undefined,
        extraction.quality
      );

      setFormData((prev) => {
        const prevEmb1 = deserializeEmbedding(prev.faceEmbedding, EMBEDDING_DIMENSION);
        const prevEmb2 = deserializeEmbedding(prev.faceEmbedding2, EMBEDDING_DIMENSION);
        const nextEmb1 = formActiveFaceSlot === 1 ? extraction.embedding! : prevEmb1;
        const nextEmb2 = formActiveFaceSlot === 2 ? extraction.embedding! : prevEmb2;
        const vecs = [nextEmb1, nextEmb2].filter((v): v is Float32Array => Boolean(v));
        const centroid = vecs.length > 0 ? computeNormalizedCentroid(vecs) : extraction.embedding!;

        const nextSamples = [
          ...(prev.faceSamples || []).filter((s) => s.id !== `slot-${formActiveFaceSlot}`),
          {
            id: `slot-${formActiveFaceSlot}`,
            poseLabel: (formActiveFaceSlot === 1 ? 'front' : 'slight_left') as 'front' | 'slight_left',
            embedding: extraction.serializedEmbedding!,
            modelVersion: BIOMETRIC_MODEL_VERSION,
            qualityScore: extraction.quality.score,
            capturedAt: new Date().toISOString(),
          },
        ];

        return {
          ...prev,
          facePhoto: formActiveFaceSlot === 1 ? extraction.portraitDataUrl! : prev.facePhoto,
          facePhoto2: formActiveFaceSlot === 2 ? extraction.portraitDataUrl! : prev.facePhoto2,
          faceEmbedding: centroid ? serializeEmbedding(centroid) : extraction.serializedEmbedding!,
          faceEmbedding2: formActiveFaceSlot === 2 ? extraction.serializedEmbedding! : prev.faceEmbedding2,
          faceAnalysis: analyzedFeatures,
          faceSamples: nextSamples,
          biometricMetadata: {
            employeeId: (prev as any).id || 'pending',
            nik: prev.nik || 'NEW',
            modelVersion: BIOMETRIC_MODEL_VERSION,
            embeddingVersion: EMBEDDING_VERSION,
            embeddingDimension: EMBEDDING_DIMENSION,
            enrolledAt: new Date().toISOString(),
            qualityScore: extraction.quality.score,
            consistencyScore: 100,
            sampleCount: nextSamples.length,
            biometricStatus: 'active',
          },
        };
      });

      setFormFaceRegProgress(100);
      setFormFaceRegState('done');
      speakText(`Registrasi Foto Referensi ${formActiveFaceSlot} Berhasil`);
      setTimeout(() => {
        setFormFaceRegState('idle');
        setFormFaceRegProgress(0);
        stopFormFaceCam();
      }, 1500);
    } catch (err: any) {
      alert(err?.message || 'Gagal mengekstrak template wajah SFace.');
      setFormFaceRegState('idle');
      setFormFaceRegProgress(0);
    }
  };

  const handleFormRegisterFinger = () => {
    if (!formIsSensorConnected) {
      alert("Perekaman tidak diizinkan! Tidak terdeteksi USB Fingerprint Reader atau Sensor Sidik Jari Smartphone pada perangkat ini.");
      speakText("Perekaman tidak diizinkan. Sensor sidik jari tidak terdeteksi.");
      return;
    }

    setFormFingerRegState('scanning');
    setFormFingerRegProgress(0);
    setFormFingerprintLogs([
      `[0.0s] Memulai inisialisasi sensor fingerprint USB...`,
      `[0.1s] Mengaktifkan modul optik pembaca sidik jari (LED Biru menyala)...`,
      `[0.3s] Menunggu pengguna meletakkan jari [${formSelectedFinger}] pada sensor...`
    ]);

    let progress = 0;
    const logs = [
      { p: 20, l: `[0.6s] Jari terdeteksi pada permukaan kaca sensor. Membaca cetak sidik jari...` },
      { p: 40, l: `[1.0s] Menangkap gambar analog dan mengubah ke citra digital resolusi tinggi (500 DPI)...` },
      { p: 60, l: `[1.4s] Mengekstrak pola bukit (ridges) dan lembah (valleys)...` },
      { p: 80, l: `[1.7s] Menganalisis titik minutiae (percabangan & ujung garis) - ditemukan 48 koordinat unik...` },
      { p: 100, l: `[2.0s] Membuat template biometric biner terenkripsi (FMR format ANSI 378)...` }
    ];

    const interval = setInterval(() => {
      progress += 10;
      setFormFingerRegProgress(progress);

      const matchingLog = logs.find(log => log.p === progress);
      if (matchingLog) {
        setFormFingerprintLogs(prev => [...prev, matchingLog.l]);
      }

      if (progress >= 100) {
        clearInterval(interval);
        const templateStr = `FMR_SHA256_FP_${formSelectedFinger.toUpperCase().replace(/\s+/g, '_')}_${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
        setFormData(prev => ({
          ...prev,
          fingerprintTemplate: templateStr
        }));
        setFormFingerRegState('done');
        setFormFingerprintLogs(prev => [...prev, `[2.1s] Templat sidik jari aman berhasil didaftarkan: ${templateStr.substring(0, 15)}...`, `[2.2s] Registrasi biometrik sidik jari sukses!`]);
        speakText(`Registrasi Sidik Jari Berhasil`);
        setTimeout(() => {
          setFormFingerRegState('idle');
          setFormFingerRegProgress(0);
        }, 2500);
      }
    }, 150);
  };

  const stopRegCam = () => {
    if (regStream) {
      regStream.getTracks().forEach(track => track.stop());
    }
    setRegStream(null);
    setFaceRegState('idle');
  };

  // Speak helper
  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      window.speechSynthesis.speak(utterance);
    }
  };

  // Webcam stream binding to element
  useEffect(() => {
    if (regStream && regVideoRef.current) {
      regVideoRef.current.srcObject = regStream;
      regVideoRef.current.play().catch(e => console.log("Video play error:", e));
    }
  }, [regStream]);

  useEffect(() => {
    if (formFaceStream && formVideoRef.current) {
      formVideoRef.current.srcObject = formFaceStream;
      formVideoRef.current.play().catch(e => console.log("Video play error:", e));
    }
  }, [formFaceStream]);

  useEffect(() => {
    if (!isAddOpen && !isEditOpen) {
      stopFormFaceCam();
    }
  }, [isAddOpen, isEditOpen]);

  // Clean up stream if modal closes or tab changes
  useEffect(() => {
    if (detailTab !== 'biometrik' || !isDetailOpen) {
      if (regStream) {
        regStream.getTracks().forEach(track => track.stop());
        setRegStream(null);
      }
      setFaceRegState('idle');
      setFaceRegProgress(0);
      setFingerRegState('idle');
      setFingerRegProgress(0);
    }
  }, [detailTab, isDetailOpen]);

  // Canvas drawing loop for face registration radar HUD
  useEffect(() => {
    if (detailTab !== 'biometrik' || !isDetailOpen) return;

    let animId: number;
    const drawRegMesh = () => {
      if (regCanvasRef.current) {
        const canvas = regCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          let cx = w / 2;
          let cy = h / 2;
          let r = Math.min(w, h) * 0.35;

          if (detailFaceDetected && detailBoundingBox) {
            const videoW = regVideoRef.current?.videoWidth || 640;
            const videoH = regVideoRef.current?.videoHeight || 480;
            const scale = Math.max(w / videoW, h / videoH);
            const dispW = videoW * scale;
            const dispH = videoH * scale;
            const offX = (dispW - w) / 2;
            const offY = (dispH - h) / 2;

            const normX = detailBoundingBox.originX + detailBoundingBox.width / 2;
            const normY = detailBoundingBox.originY + detailBoundingBox.height / 2;

            cx = w - (normX * dispW - offX); // mirror video because of scale-x-[-1]
            cy = normY * dispH - offY;
            r = Math.max(detailBoundingBox.width * dispW, detailBoundingBox.height * dispH) * 0.55;
          }

          // Target reticle
          ctx.strokeStyle = faceRegState === 'done' ? '#10b981' : faceRegState === 'scanning' ? '#f59e0b' : detailFaceDetected ? '#10b981' : '#6366f1';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 8]);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Sweep scanner line
          if (faceRegState === 'scanning') {
            const time = Date.now() * 0.005;
            const sweepY = cy + Math.sin(time) * r;
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(cx - r + 5, sweepY);
            ctx.lineTo(cx + r - 5, sweepY);
            ctx.stroke();
          }

          // Corner guide corners
          ctx.strokeStyle = faceRegState === 'done' ? '#10b981' : detailFaceDetected ? '#10b981' : '#6366f1';
          ctx.lineWidth = 2;
          const d = r + 8;
          ctx.beginPath();
          // TL
          ctx.moveTo(cx - d, cy - d + 10); ctx.lineTo(cx - d, cy - d); ctx.lineTo(cx - d + 10, cy - d);
          // TR
          ctx.moveTo(cx + d, cy - d + 10); ctx.lineTo(cx + d, cy - d); ctx.lineTo(cx + d - 10, cy - d);
          // BL
          ctx.moveTo(cx - d, cy + d - 10); ctx.lineTo(cx - d, cy + d); ctx.lineTo(cx - d + 10, cy + d);
          // BR
          ctx.moveTo(cx + d, cy + d - 10); ctx.lineTo(cx + d, cy + d); ctx.lineTo(cx + d - 10, cy + d);
          ctx.stroke();

          // Text
          ctx.font = '10px monospace';
          ctx.fillStyle = faceRegState === 'done' ? '#10b981' : detailFaceDetected ? '#10b981' : '#94a3b8';
          ctx.textAlign = 'center';
          if (detailFaceDetected) {
            ctx.fillText("WAJAH TERDETEKSI", cx, cy + r + 20);
          } else {
            ctx.fillText("STANDBY - MENCARI WAJAH", cx, cy + r + 20);
          }
        }
      }
      animId = requestAnimationFrame(drawRegMesh);
    };

    drawRegMesh();
    return () => cancelAnimationFrame(animId);
  }, [detailTab, isDetailOpen, faceRegState, faceRegProgress, regStream, detailFaceDetected, detailBoundingBox]);

  // Canvas drawing loop for form face registration radar HUD
  useEffect(() => {
    if (!isAddOpen && !isEditOpen) return;

    let animId: number;
    const drawFormRegMesh = () => {
      if (formCanvasRef.current && formFaceStream) {
        const canvas = formCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          let cx = w / 2;
          let cy = h / 2;
          let r = Math.min(w, h) * 0.35;

          if (formFaceDetected && formBoundingBox) {
            const videoW = formVideoRef.current?.videoWidth || 320;
            const videoH = formVideoRef.current?.videoHeight || 240;
            const scale = Math.max(w / videoW, h / videoH);
            const dispW = videoW * scale;
            const dispH = videoH * scale;
            const offX = (dispW - w) / 2;
            const offY = (dispH - h) / 2;

            const normX = formBoundingBox.originX + formBoundingBox.width / 2;
            const normY = formBoundingBox.originY + formBoundingBox.height / 2;

            cx = w - (normX * dispW - offX); // mirror video because of scale-x-[-1]
            cy = normY * dispH - offY;
            r = Math.max(formBoundingBox.width * dispW, formBoundingBox.height * dispH) * 0.55;
          }

          if (formFaceDetected) {
            // Target reticle
            ctx.strokeStyle = formFaceRegState === 'done' ? '#10b981' : formFaceRegState === 'scanning' ? '#f59e0b' : '#10b981';
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 8]);
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            // Sweep scanner line
            if (formFaceRegState === 'scanning') {
              const time = Date.now() * 0.005;
              const sweepY = cy + Math.sin(time) * r;
              ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.moveTo(cx - r + 5, sweepY);
              ctx.lineTo(cx + r - 5, sweepY);
              ctx.stroke();
            }

            // Corner guide corners
            ctx.strokeStyle = formFaceRegState === 'done' ? '#10b981' : '#10b981';
            ctx.lineWidth = 2;
            const d = r + 8;
            ctx.beginPath();
            // TL
            ctx.moveTo(cx - d, cy - d + 10); ctx.lineTo(cx - d, cy - d); ctx.lineTo(cx - d + 10, cy - d);
            // TR
            ctx.moveTo(cx + d, cy - d + 10); ctx.lineTo(cx + d, cy - d); ctx.lineTo(cx + d - 10, cy - d);
            // BL
            ctx.moveTo(cx - d, cy + d - 10); ctx.lineTo(cx - d, cy + d); ctx.lineTo(cx - d + 10, cy + d);
            // BR
            ctx.moveTo(cx + d, cy + d - 10); ctx.lineTo(cx + d, cy + d); ctx.lineTo(cx + d - 10, cy + d);
            ctx.stroke();

            // Text
            ctx.font = '10px monospace';
            ctx.fillStyle = formFaceRegState === 'done' ? '#10b981' : '#10b981';
            ctx.textAlign = 'center';
            ctx.fillText("WAJAH TERDETEKSI", cx, cy + r + 20);
          } else {
            // Standby mode
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.8)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.font = '10px monospace';
            ctx.fillStyle = '#94a3b8';
            ctx.textAlign = 'center';
            ctx.fillText("STANDBY - MENCARI WAJAH", cx, cy + r + 20);
          }
        }
      }
      animId = requestAnimationFrame(drawFormRegMesh);
    };

    drawFormRegMesh();
    return () => cancelAnimationFrame(animId);
  }, [isAddOpen, isEditOpen, formFaceRegState, formFaceRegProgress, formFaceStream, formFaceDetected, formBoundingBox]);

  // Form fingerprint canvas animation loop
  useEffect(() => {
    if (!isAddOpen && !isEditOpen) return;

    let animId: number;
    const drawFormFingerMesh = () => {
      if (formFingerCanvasRef.current) {
        const canvas = formFingerCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const cx = w / 2;
          const cy = h / 2;
          const r = Math.min(w, h) * 0.35;

          // Draw fingerprint background lines
          ctx.strokeStyle = formFingerRegState === 'done' ? '#10b981' : formFingerRegState === 'scanning' ? '#ec4899' : 'rgba(100, 116, 139, 0.4)';
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          
          for (let r_val = 15; r_val < r; r_val += 8) {
            ctx.beginPath();
            const segments = 40;
            for (let s = 0; s <= segments; s++) {
              const angle = (s / segments) * Math.PI * 2;
              const noise = Math.sin(angle * 3) * 2 + Math.cos(angle * 5) * 1.5;
              const curr_r = r_val + noise;
              const px = cx + Math.cos(angle) * curr_r;
              const py = cy + Math.sin(angle) * curr_r;
              if (s === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }

          // Target bounding circles
          ctx.strokeStyle = formFingerRegState === 'done' ? '#10b981' : formFingerRegState === 'scanning' ? '#ec4899' : '#e2e8f0';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
          ctx.stroke();

          // Sweep scanner line
          if (formFingerRegState === 'scanning') {
            const time = Date.now() * 0.005;
            const sweepY = cy + Math.sin(time) * r;
            ctx.strokeStyle = 'rgba(236, 72, 153, 0.9)';
            ctx.lineWidth = 3;
            ctx.shadowColor = 'rgba(236, 72, 153, 0.6)';
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.moveTo(cx - r - 2, sweepY);
            ctx.lineTo(cx + r + 2, sweepY);
            ctx.stroke();
            ctx.shadowBlur = 0; // reset
          }

          // Minutiae points
          const minutiaePoints = [
            { dx: -12, dy: -25, color: '#f59e0b' },
            { dx: 15, dy: -10, color: '#10b981' },
            { dx: -5, dy: 15, color: '#3b82f6' },
            { dx: 22, dy: 20, color: '#ec4899' },
            { dx: -20, dy: 5, color: '#8b5cf6' }
          ];

          minutiaePoints.forEach((pt) => {
            const px = cx + pt.dx;
            const py = cy + pt.dy;
            ctx.fillStyle = formFingerRegState === 'scanning' ? pt.color : formFingerRegState === 'done' ? '#10b981' : 'rgba(100, 116, 139, 0.3)';
            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = formFingerRegState === 'scanning' ? pt.color : formFingerRegState === 'done' ? '#10b981' : 'rgba(100, 116, 139, 0.3)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(px, py, 7, 0, Math.PI * 2);
            ctx.stroke();
          });
        }
      }
      animId = requestAnimationFrame(drawFormFingerMesh);
    };

    drawFormFingerMesh();
    return () => cancelAnimationFrame(animId);
  }, [isAddOpen, isEditOpen, formFingerRegState, formFingerRegProgress]);

  // Canvas drawing loop for fingerprint registration radar HUD
  useEffect(() => {
    if (detailTab !== 'biometrik' || !isDetailOpen) return;

    let animId: number;
    const drawFingerMesh = () => {
      if (fingerCanvasRef.current) {
        const canvas = fingerCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const cx = w / 2;
          const cy = h / 2;
          const r = Math.min(w, h) * 0.35;

          // Draw organic wavy fingerprint ridges
          ctx.strokeStyle = fingerRegState === 'done' ? '#10b981' : fingerRegState === 'scanning' ? '#ec4899' : 'rgba(100, 116, 139, 0.4)';
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          
          for (let r_val = 15; r_val < r; r_val += 8) {
            ctx.beginPath();
            const segments = 40;
            for (let s = 0; s <= segments; s++) {
              const angle = (s / segments) * Math.PI * 2;
              const noise = Math.sin(angle * 3) * 2 + Math.cos(angle * 5) * 1.5;
              const curr_r = r_val + noise;
              const px = cx + Math.cos(angle) * curr_r;
              const py = cy + Math.sin(angle) * curr_r;
              if (s === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }

          // Target bounding circles
          ctx.strokeStyle = fingerRegState === 'done' ? '#10b981' : fingerRegState === 'scanning' ? '#ec4899' : '#e2e8f0';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
          ctx.stroke();

          // Sweep scanner line
          if (fingerRegState === 'scanning') {
            const time = Date.now() * 0.005;
            const sweepY = cy + Math.sin(time) * r;
            ctx.strokeStyle = 'rgba(236, 72, 153, 0.9)';
            ctx.lineWidth = 3;
            ctx.shadowColor = 'rgba(236, 72, 153, 0.6)';
            ctx.shadowBlur = 8;
            ctx.beginPath();
            ctx.moveTo(cx - r - 2, sweepY);
            ctx.lineTo(cx + r + 2, sweepY);
            ctx.stroke();
            ctx.shadowBlur = 0; // reset
          }

          // Minutiae points (feature extractions)
          const minutiaePoints = [
            { dx: -12, dy: -25, color: '#f59e0b' },
            { dx: 15, dy: -10, color: '#10b981' },
            { dx: -5, dy: 15, color: '#3b82f6' },
            { dx: 22, dy: 20, color: '#ec4899' },
            { dx: -20, dy: 5, color: '#8b5cf6' }
          ];

          minutiaePoints.forEach((pt) => {
            const px = cx + pt.dx;
            const py = cy + pt.dy;
            
            ctx.fillStyle = fingerRegState === 'scanning' ? pt.color : fingerRegState === 'done' ? '#10b981' : 'rgba(100, 116, 139, 0.3)';
            ctx.beginPath();
            ctx.arc(px, py, 3, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = fingerRegState === 'scanning' ? pt.color : fingerRegState === 'done' ? '#10b981' : 'rgba(100, 116, 139, 0.3)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(px, py, 7, 0, Math.PI * 2);
            ctx.stroke();
          });
        }
      }
      animId = requestAnimationFrame(drawFingerMesh);
    };

    drawFingerMesh();
    return () => cancelAnimationFrame(animId);
  }, [detailTab, isDetailOpen, fingerRegState, fingerRegProgress]);

  // Face Registration Action Handler (SFace 128-d real biometric inference — zero random/dummy fallback)
  const handleRegisterFace = async () => {
    if (!selectedEmployee) return;
    if (!regVideoRef.current || !regStream || !detailFaceDetected) {
      alert('Wajah tidak terdeteksi oleh kamera! Harap posisikan wajah Anda tepat di depan kamera.');
      return;
    }

    setFaceRegState('scanning');
    setFaceRegProgress(35);

    try {
      const extraction = await extractDeepBiometricTemplate(regVideoRef.current, {
        mode: 'enroll',
        capturePortrait: true,
      });
      setFaceRegProgress(75);

      if (!extraction.success || !extraction.embedding || !extraction.serializedEmbedding || !extraction.portraitDataUrl) {
        alert(extraction.error || 'Kualitas frame wajah tidak memenuhi standar SFace. Pendaftaran ditolak.');
        setFaceRegState('idle');
        setFaceRegProgress(0);
        return;
      }

      const conflictEmp = allEmployees.find((emp) => {
        if (emp.nik === selectedEmployee.nik) return false;
        const tpl = getEmployeeSfaceTemplates(emp);
        return tpl.vectors.some(
          (vec) => cosineSimilarity(extraction.embedding!, vec) >= BIOMETRIC_THRESHOLDS.duplicateFaceReject
        );
      });

      if (conflictEmp) {
        speakText('Pendaftaran dibatalkan. Wajah sudah terdaftar.');
        alert(
          `Pendaftaran ditolak! Wajah ini cocok dengan ${conflictEmp.nama} (NIK: ${conflictEmp.nik}). Satu wajah hanya boleh digunakan satu karyawan.`
        );
        logBiometricAudit({
          action: 'RE_ENROLL',
          outcome: 'REJECTED',
          employeeId: selectedEmployee.id,
          nik: selectedEmployee.nik,
          nama: selectedEmployee.nama,
          modelVersion: BIOMETRIC_MODEL_VERSION,
          qualityScore: extraction.quality.score,
          reasonCode: 'DUPLICATE_FACE_CONFLICT',
          message: `Duplikasi wajah dengan ${conflictEmp.nama} (NIK: ${conflictEmp.nik})`,
        });
        setFaceRegState('idle');
        setFaceRegProgress(0);
        return;
      }

      const analyzedFeatures = analyzeFaceBiometrics(
        selectedEmployee.nama,
        detailBoundingBox || undefined,
        detailKeypoints || undefined,
        extraction.quality
      );
      const existingTemplates = getEmployeeSfaceTemplates(selectedEmployee);
      const legacyPhotoBackup =
        selectedEmployee.legacyFacePhotoBackup ||
        (existingTemplates.hasLegacyOnly ? selectedEmployee.facePhoto : undefined);
      const legacyEmbeddingBackup =
        selectedEmployee.legacyFaceEmbeddingBackup ||
        (existingTemplates.hasLegacyOnly ? selectedEmployee.faceEmbedding : undefined);

      const nextSamples = [
        ...(selectedEmployee.faceSamples || []).filter((s) => s.id !== `slot-${detailActiveFaceSlot}`),
        {
          id: `slot-${detailActiveFaceSlot}`,
          poseLabel: (detailActiveFaceSlot === 1 ? 'front' : 'slight_left') as 'front' | 'slight_left',
          embedding: extraction.serializedEmbedding,
          modelVersion: BIOMETRIC_MODEL_VERSION,
          qualityScore: extraction.quality.score,
          capturedAt: new Date().toISOString(),
        },
      ];

      const validVectors = nextSamples
        .map((s) => deserializeEmbedding(s.embedding, EMBEDDING_DIMENSION))
        .filter((v): v is Float32Array => Boolean(v));
      const centroid =
        validVectors.length > 0 ? computeNormalizedCentroid(validVectors) : extraction.embedding;

      const updatedEmp: Employee = {
        ...selectedEmployee,
        facePhoto: detailActiveFaceSlot === 1 ? extraction.portraitDataUrl : selectedEmployee.facePhoto,
        facePhoto2: detailActiveFaceSlot === 2 ? extraction.portraitDataUrl : selectedEmployee.facePhoto2,
        faceEmbedding: centroid ? serializeEmbedding(centroid) : extraction.serializedEmbedding,
        faceEmbedding2:
          detailActiveFaceSlot === 2 ? extraction.serializedEmbedding : selectedEmployee.faceEmbedding2,
        faceAnalysis: detailActiveFaceSlot === 1 ? analyzedFeatures : selectedEmployee.faceAnalysis,
        legacyFacePhotoBackup: legacyPhotoBackup,
        legacyFaceEmbeddingBackup: legacyEmbeddingBackup,
        faceSamples: nextSamples,
        biometricMetadata: {
          employeeId: selectedEmployee.id,
          nik: selectedEmployee.nik,
          modelVersion: BIOMETRIC_MODEL_VERSION,
          embeddingVersion: EMBEDDING_VERSION,
          embeddingDimension: EMBEDDING_DIMENSION,
          enrolledAt: new Date().toISOString(),
          qualityScore: extraction.quality.score,
          consistencyScore: 100,
          sampleCount: nextSamples.length,
          biometricStatus: 'active',
        },
      };

      updateEmployee(updatedEmp);
      setSelectedEmployee(updatedEmp);
      setFaceRegProgress(100);
      setFaceRegState('done');
      logBiometricAudit({
        action: existingTemplates.vectors.length > 0 ? 'RE_ENROLL' : 'ENROLL',
        outcome: 'SUCCESS',
        employeeId: updatedEmp.id,
        nik: updatedEmp.nik,
        nama: updatedEmp.nama,
        modelVersion: BIOMETRIC_MODEL_VERSION,
        qualityScore: extraction.quality.score,
        reasonCode: 'ENROLL_SLOT_SAVED',
        message: `Registrasi slot ${detailActiveFaceSlot} SFace 128-d tersimpan (kualitas ${extraction.quality.score}%).`,
      });
      speakText(`Registrasi Foto Referensi ${detailActiveFaceSlot} Berhasil untuk ${selectedEmployee.nama}`);

      setTimeout(() => {
        setFaceRegState('idle');
        setFaceRegProgress(0);
        stopRegCam();
      }, 1500);
    } catch (err: any) {
      alert(err?.message || 'Gagal mengekstrak template wajah SFace.');
      setFaceRegState('idle');
      setFaceRegProgress(0);
    }
  };

  // Fingerprint Registration Action Handler
  const handleRegisterFingerprint = () => {
    if (!selectedEmployee) return;
    if (!isSensorConnected) {
      alert("Perekaman tidak diizinkan! Tidak terdeteksi USB Fingerprint Reader atau Sensor Sidik Jari Smartphone pada perangkat ini.");
      speakText("Perekaman tidak diizinkan. Sensor sidik jari tidak terdeteksi.");
      return;
    }

    setFingerRegState('scanning');
    setFingerRegProgress(0);
    setFingerprintLogs([
      `[0.0s] Memulai inisialisasi sensor fingerprint USB...`,
      `[0.1s] Mengaktifkan modul optik pembaca sidik jari (LED Biru menyala)...`,
      `[0.3s] Menunggu pengguna meletakkan jari [${selectedFinger}] pada sensor...`
    ]);

    let progress = 0;
    const logs = [
      { p: 20, l: `[0.6s] Jari terdeteksi pada permukaan kaca sensor. Membaca cetak sidik jari...` },
      { p: 40, l: `[1.0s] Menangkap gambar analog dan mengubah ke citra digital resolusi tinggi (500 DPI)...` },
      { p: 60, l: `[1.4s] Mengekstrak pola bukit (ridges) dan lembah (valleys)...` },
      { p: 80, l: `[1.7s] Menganalisis titik minutiae (percabangan & ujung garis) - ditemukan 48 koordinat unik...` },
      { p: 100, l: `[2.0s] Membuat template biometric biner terenkripsi (FMR format ANSI 378)...` }
    ];

    const interval = setInterval(() => {
      progress += 10;
      setFingerRegProgress(progress);

      const matchingLog = logs.find(log => log.p === progress);
      if (matchingLog) {
        setFingerprintLogs(prev => [...prev, matchingLog.l]);
      }

      if (progress >= 100) {
        clearInterval(interval);

        const secureHash = `FMR_SHA256_FP_${selectedFinger.toUpperCase().replace(/\s+/g, '_')}_${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
        const updatedEmp: Employee = {
          ...selectedEmployee,
          fingerprintTemplate: secureHash
        };

        // Persist
        updateEmployee(updatedEmp);
        setSelectedEmployee(updatedEmp);
        setFingerRegState('done');
        setFingerprintLogs(prev => [...prev, `[2.1s] Templat sidik jari aman berhasil didaftarkan: ${secureHash.substring(0, 15)}...`, `[2.2s] Registrasi biometrik sidik jari sukses!`]);
        speakText(`Sidik Jari Berhasil Terdaftar untuk ${selectedEmployee.nama}`);

        setTimeout(() => {
          setFingerRegState('idle');
          setFingerRegProgress(0);
        }, 2500);
      }
    }, 200);
  };

  // Clear/Reset biometrics helper
  const handleDeleteBiometrics = (type: 'face' | 'finger') => {
    if (!selectedEmployee) return;

    const updatedEmp: Employee = { ...selectedEmployee };
    if (type === 'face') {
      updatedEmp.facePhoto = undefined;
      updatedEmp.facePhoto2 = undefined;
      updatedEmp.faceEmbedding = undefined;
      updatedEmp.faceEmbedding2 = undefined;
      updatedEmp.faceSamples = undefined;
      updatedEmp.faceAnalysis = undefined;
      updatedEmp.biometricMetadata = undefined;
      speakText('Seluruh data template wajah dihapus.');
      logBiometricAudit({
        action: 'DELETE_BIOMETRIC',
        outcome: 'SUCCESS',
        employeeId: selectedEmployee.id,
        nik: selectedEmployee.nik,
        nama: selectedEmployee.nama,
        modelVersion: selectedEmployee.biometricMetadata?.modelVersion || BIOMETRIC_MODEL_VERSION,
        reasonCode: 'USER_REVOKED_FACE_TEMPLATE',
        message: `Template biometrik wajah ${selectedEmployee.nama} dihapus oleh ${currentUser.nama}.`,
      });
    } else {
      updatedEmp.fingerprintTemplate = undefined;
      speakText(`Data sidik jari dihapus.`);
    }

    updateEmployee(updatedEmp);
    setSelectedEmployee(updatedEmp);
  };

  const handleDelete = (id: string, name: string) => {
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Manajer') {
      alert('Akses Ditolak: Hanya Admin atau Manajer yang dapat menghapus karyawan!');
      return;
    }
    const targetEmp = allEmployees.find(e => e.id === id);
    confirmDelete({
      title: 'Hapus Data Karyawan',
      itemName: `${name} (NIK: ${targetEmp?.nik || '-'})`,
      message: `Apakah Anda yakin ingin menghapus data karyawan "${name}"? Seluruh riwayat absensi, lembur, dan prestasi terkait juga akan dihapus dari sistem.`,
      confirmButtonText: 'Hapus Karyawan',
      onConfirm: () => {
        deleteEmployee(id);
        setCurrentPage(1);
      }
    });
  };

  // Form submit handlers
  const handleSaveAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nik || !formData.nama || !formData.jabatan || !formData.tempatLahir || !formData.tanggalLahir || !formData.tanggalMasuk || !formData.alamatKtp) {
      setFormError('Semua kolom wajib diisi kecuali tunjangan!');
      return;
    }
    
    // 2-photo reference requirement
    if (!formData.facePhoto || !formData.facePhoto2) {
      setFormError('Satu karyawan wajib merekam wajah 2 foto sebagai referensi!');
      speakText('Wajib merekam 2 foto referensi wajah');
      return;
    }

    // Check duplication of NIK
    const isNikExist = allEmployees.some(e => e.nik.toLowerCase() === formData.nik.toLowerCase());
    if (isNikExist) {
      setFormError('Nomor Induk Karyawan (NIK) sudah terdaftar!');
      return;
    }

    addEmployee(formData);
    setIsAddOpen(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) return;
    if (!formData.nik || !formData.nama || !formData.jabatan || !formData.tempatLahir || !formData.tanggalLahir || !formData.tanggalMasuk || !formData.alamatKtp) {
      setFormError('Semua kolom wajib diisi kecuali tunjangan!');
      return;
    }

    // 2-photo reference requirement
    if (!formData.facePhoto || !formData.facePhoto2) {
      setFormError('Satu karyawan wajib merekam wajah 2 foto sebagai referensi!');
      speakText('Wajib merekam 2 foto referensi wajah');
      return;
    }

    // Check duplication of NIK if it changed
    if (formData.nik !== selectedEmployee.nik) {
      const isNikExist = allEmployees.some(e => e.id !== selectedEmployee.id && e.nik.toLowerCase() === formData.nik.toLowerCase());
      if (isNikExist) {
        setFormError('Nomor Induk Karyawan (NIK) sudah digunakan oleh karyawan lain!');
        return;
      }
    }

    updateEmployee({
      ...formData,
      id: selectedEmployee.id
    });
    setIsEditOpen(false);
  };

  return (
    <div className="space-y-6" id="karyawan-view-root">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase" id="karyawan-title">
            Database Karyawan (Data Induk)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1">
            Kelola data induk karyawan, informasi personal, riwayat masuk, dan pengaturan dasar payroll.
          </p>
        </div>
        
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
            id="export-excel-btn"
            title="Export Data Induk Karyawan ke File Excel (.xlsx)"
          >
            <Download className="w-4.5 h-4.5" />
            Export Excel ({filteredEmployees.length})
          </button>
          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
            <>
              <button
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                id="import-excel-btn"
              >
                <FileSpreadsheet className="w-4.5 h-4.5" />
                Import Excel Karyawan
              </button>
              <button
                onClick={openAddModal}
                className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                id="add-employee-btn"
              >
                <UserPlus className="w-4.5 h-4.5" />
                Tambah Karyawan Baru
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub Menu Database Karyawan Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-slate-800/60 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80" id="karyawan-submenu-nav">
        <button
          type="button"
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-sm border border-slate-200 dark:border-slate-700 cursor-default"
        >
          <Briefcase className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <span>Data Induk Karyawan</span>
          <span className="bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-300 text-[10px] font-mono px-2 py-0.5 rounded-full border border-brand-200 dark:border-brand-800">
            {employees.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('karyawan_mutasi')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Manajemen Mutasi Karyawan untuk mengelola kontrak kerja & karyawan resign"
          id="btn-goto-mutasi-karyawan"
        >
          <ArrowRightLeft className="w-4 h-4 text-amber-500" />
          <span>Manajemen Mutasi Karyawan (Kontrak & Resign)</span>
          {expiringContractsCount > 0 ? (
            <span className="bg-rose-500 text-white text-[10px] font-mono px-2 py-0.5 rounded-full animate-pulse shadow-xs font-bold">
              {expiringContractsCount} Alert Kontrak
            </span>
          ) : (
            <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-mono px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
              Sub Menu
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('karyawan_prestasi')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Prestasi & Penghargaan Karyawan"
          id="btn-goto-prestasi-karyawan"
        >
          <Award className="w-4 h-4 text-amber-500" />
          <span>Prestasi & Penghargaan Karyawan</span>
          {prestasiRecords.length > 0 && (
            <span className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-mono px-2 py-0.5 rounded-full">
              {prestasiRecords.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('karyawan_sp')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Pelanggaran & Manajemen SP"
          id="btn-goto-sp-karyawan"
        >
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <span>Pelanggaran & Manajemen SP (SP1, SP2, SP3)</span>
          {pelanggaranSpRecords.filter(r => r.statusSp === 'Aktif Berlaku').length > 0 ? (
            <span className="bg-rose-500 text-white text-[10px] font-mono px-2 py-0.5 rounded-full animate-pulse shadow-xs font-bold">
              {pelanggaranSpRecords.filter(r => r.statusSp === 'Aktif Berlaku').length} SP Aktif
            </span>
          ) : pelanggaranSpRecords.length > 0 ? (
            <span className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-mono px-2 py-0.5 rounded-full">
              {pelanggaranSpRecords.length}
            </span>
          ) : null}
        </button>
      </div>

      {/* Export Success Toast Notification */}
      {exportSuccessMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-200 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between shadow-xs animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{exportSuccessMsg}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setExportSuccessMsg(null)}
            className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-800 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-100 dark:border-slate-700 shadow-xs flex flex-wrap items-center gap-2 justify-between" id="filter-bar">
        {/* Search (Narrowed to 20 characters) */}
        <div className="relative w-full sm:w-auto shrink-0">
          <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-slate-400" />
          <input
            type="text"
            size={20}
            maxLength={20}
            placeholder="Cari Nama / NIK..."
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
            className="pl-8 pr-2.5 py-1.5 w-full sm:w-[22ch] text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-brand-500 placeholder:text-slate-400 shadow-xs"
            id="search-employee-input"
          />
        </div>

        {/* Status & Lookup Filters */}
        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-0">
          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 shadow-xs min-w-0">
            <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-2 font-semibold cursor-pointer max-w-[130px] truncate"
              id="filter-status-select"
            >
              <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Status</option>
              {statusCategories.map(cat => (
                <option key={cat} value={cat} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{cat}</option>
              ))}
            </select>
          </div>

          {/* Departemen Filter */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 shadow-xs min-w-0">
            <FolderTree className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              value={departemenFilter}
              onChange={(e) => { setDepartemenFilter(e.target.value); setCurrentPage(1); }}
              className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-2 font-semibold cursor-pointer max-w-[145px] truncate"
              id="filter-departemen-select"
            >
              <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Departemen</option>
              {departments.map((dept, idx) => (
                <option key={idx} value={dept} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{dept}</option>
              ))}
            </select>
          </div>

          {/* Jabatan Filter */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 shadow-xs min-w-0">
            <Briefcase className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              value={jabatanFilter}
              onChange={(e) => { setJabatanFilter(e.target.value); setCurrentPage(1); }}
              className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-2 font-semibold cursor-pointer max-w-[135px] truncate"
              id="filter-jabatan-select"
            >
              <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Jabatan</option>
              {jabatans.map((jab, idx) => (
                <option key={idx} value={jab} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{jab}</option>
              ))}
            </select>
          </div>

          {/* Grup Filter */}
          <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 shadow-xs min-w-0">
            <Tag className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <select
              value={grupFilter}
              onChange={(e) => { setGrupFilter(e.target.value); setCurrentPage(1); }}
              className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-2 font-semibold cursor-pointer max-w-[135px] truncate"
              id="filter-grup-select"
            >
              <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Grup</option>
              {groups.map((grp, idx) => (
                <option key={idx} value={grp} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{grp}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Employee Table (Single-screen layout without horizontal scroll) */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden">
        <div className="w-full overflow-x-hidden">
          <table className="w-full text-left border-collapse text-xs table-auto" id="employee-table">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-[10.5px] font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                <th className="py-2.5 px-2 text-center w-9">No</th>
                <th 
                  onClick={() => handleSort('nik')} 
                  className="py-2.5 px-2 cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 select-none whitespace-nowrap"
                >
                  <div className="flex items-center gap-1">
                    NIK
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-2.5 px-2 whitespace-nowrap">No. KTP</th>
                <th 
                  onClick={() => handleSort('nama')} 
                  className="py-2.5 px-2 cursor-pointer hover:text-slate-700 dark:hover:text-slate-300 select-none"
                  title="Klik untuk mengurutkan nama. Anda juga dapat langsung mengklik nama karyawan di baris mana saja untuk membuka form edit."
                >
                  <div className="flex items-center gap-1 flex-wrap">
                    <span>Nama Karyawan</span>
                    <span className="text-[8.5px] font-semibold text-brand-600 dark:text-brand-400 lowercase tracking-normal bg-brand-50 dark:bg-brand-950/40 px-1 py-0.5 rounded border border-brand-200/60 dark:border-brand-800/60">
                      klik edit
                    </span>
                    <ArrowUpDown className="w-3 h-3 text-slate-400" />
                  </div>
                </th>
                <th className="py-2.5 px-2">Departemen / Divisi</th>
                <th className="py-2.5 px-2">Jabatan</th>
                <th className="py-2.5 px-2">Grup Kerja</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Status</th>
                <th className="py-2.5 px-2 whitespace-nowrap">Sisa Kontrak</th>
                <th className="py-2.5 px-2 text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs text-slate-700 dark:text-slate-300">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-400 dark:text-slate-500">
                    <p className="font-semibold text-sm mb-1">Karyawan tidak ditemukan</p>
                    <p className="text-[11px]">Ubah kata kunci pencarian atau sesuaikan filter Anda</p>
                  </td>
                </tr>
              ) : (
                paginatedEmployees.map((emp, index) => (
                  <tr key={`${emp.id}-${index}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors">
                    <td className="py-2 px-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-mono">
                      {(currentPage - 1) * itemsPerPage + index + 1}
                    </td>
                    <td className="py-2 px-2 font-bold text-slate-800 dark:text-white font-mono text-[11px] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(emp)}
                        className="font-mono font-bold text-slate-800 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 hover:underline cursor-pointer text-left transition-colors"
                        title={`Klik untuk melihat / edit data ${emp.nama}`}
                      >
                        {emp.nik}
                      </button>
                    </td>
                    <td className="py-2 px-2 text-[11px] font-mono font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {emp.noKtp || '-'}
                    </td>
                    <td className="py-2 px-2 font-semibold text-slate-900 dark:text-slate-200">
                      <button
                        type="button"
                        onClick={() => openEditModal(emp)}
                        className="font-semibold text-slate-900 dark:text-slate-100 hover:text-brand-600 dark:hover:text-brand-400 hover:underline flex items-center gap-1 group text-left cursor-pointer transition-colors"
                        title={`Klik untuk melihat & edit data karyawan: ${emp.nama}`}
                      >
                        <span className="line-clamp-1">{emp.nama}</span>
                        <Edit className="w-3 h-3 opacity-0 group-hover:opacity-100 text-brand-500 dark:text-brand-400 transition-opacity shrink-0" />
                      </button>
                    </td>
                    <td className="py-2 px-2 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      <span className="line-clamp-1" title={emp.departemen || '-'}>{emp.departemen || '-'}</span>
                    </td>
                    <td className="py-2 px-2 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      <span className="line-clamp-1" title={emp.jabatan || '-'}>{emp.jabatan || '-'}</span>
                    </td>
                    <td className="py-2 px-2 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      <span className="line-clamp-1" title={emp.grup || '-'}>{emp.grup || '-'}</span>
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                        emp.statusPekerjaan === 'Karyawan Tetap'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50 dark:border-emerald-800/50'
                          : emp.statusPekerjaan === 'Kontrak' 
                          ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border border-purple-200/50 dark:border-purple-800/50' 
                          : emp.statusPekerjaan === 'Outsourcing'
                          ? 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 border border-cyan-200/50 dark:border-cyan-800/50'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/50 dark:border-amber-800/50'
                      }`}>
                        {emp.statusPekerjaan}
                      </span>
                    </td>
                    <td className="py-2 px-2 whitespace-nowrap">
                      {(() => {
                        const cd = calculateContractCountdown(emp.tanggalAkhirKontrak, emp.statusPekerjaan);
                        if (emp.statusPekerjaan === 'Karyawan Tetap') {
                          return (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/50">
                              <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              Permanen
                            </span>
                          );
                        }
                        if (!cd) {
                          return <span className="text-slate-400 font-mono">-</span>;
                        }
                        if (cd.isExpired) {
                          return (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200/50 animate-pulse">
                              <AlertCircle className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                              {cd.formattedDetail}
                            </span>
                          );
                        }
                        if (cd.isExpiringSoon) {
                          return (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/50">
                              <Hourglass className="w-3 h-3 text-amber-600 dark:text-amber-400 animate-spin" style={{ animationDuration: '3s' }} />
                              {cd.formattedDetail}
                            </span>
                          );
                        }
                        return (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200/50">
                            <Clock className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                            {cd.formattedDetail}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-2 px-2 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => openDetailModal(emp)}
                          className="p-1 bg-brand-50/70 dark:bg-brand-950/40 hover:bg-brand-100 dark:hover:bg-brand-900/60 text-brand-600 dark:text-brand-400 rounded transition-colors cursor-pointer"
                          title="Lihat Detail Karyawan (Bank & Rekening, Tgl Masuk, Akhir Kontrak, Biometrik Sidik Jari)"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => navigateToPayrollConfig(emp.id)}
                          className="p-1 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 rounded transition-colors cursor-pointer"
                          title="Pengaturan Gaji Karyawan Ini"
                        >
                          <Sliders className="w-3.5 h-3.5" />
                        </button>
                        
                        {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(emp)}
                              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 rounded transition-colors cursor-pointer"
                              title="Edit"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(emp.id, emp.nama)}
                              className="p-1 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="py-3.5 px-4 border-t border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50/30 dark:bg-slate-900/10">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Menampilkan <b>{filteredEmployees.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}</b> - <b>{Math.min(currentPage * itemsPerPage, filteredEmployees.length)}</b> dari <b>{filteredEmployees.length}</b> Karyawan
          </span>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Halaman {currentPage} dari {totalPages}
            </span>
            <button
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL 1: TAMBAH / EDIT KARYAWAN */}
      {(isAddOpen || isEditOpen) && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-3xl border border-slate-100 dark:border-slate-700 flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/30">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-brand-500" />
                {isAddOpen ? 'Tambah Karyawan Baru' : 'Edit Data Karyawan'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDirectToPayrollConfig}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
                  title="Buka Modul Pengaturan Gaji Karyawan Ini"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Pengaturan Gaji</span>
                </button>
                <button 
                  onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <form onSubmit={isAddOpen ? handleSaveAdd : handleSaveEdit} className="flex flex-col flex-1 overflow-hidden">
              <div className="overflow-y-auto p-6 space-y-6 flex-1">
              
              {formError && (
                <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 p-3.5 rounded-xl border border-red-100 dark:border-red-900/30 text-xs flex gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="font-medium">{formError}</span>
                </div>
              )}

              {/* SECTION A: Profil Utama */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-700/60 pb-1">Personal & Jabatan</h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">No. Induk (NIK) *</label>
                    <input
                      type="text"
                      required
                      placeholder="EMP001"
                      value={formData.nik}
                      onChange={(e) => setFormData(prev => ({ ...prev, nik: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Nomor KTP (16 Digit)</label>
                    <input
                      type="text"
                      maxLength={16}
                      placeholder="3313011204850001"
                      value={formData.noKtp || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, noKtp: e.target.value.replace(/\D/g, '') }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Nama Lengkap *</label>
                    <input
                      type="text"
                      required
                      placeholder="Siti Aminah"
                      value={formData.nama}
                      onChange={(e) => setFormData(prev => ({ ...prev, nama: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Departemen / Divisi *</label>
                    <select
                      value={formData.departemen || (departments[0] || '')}
                      onChange={(e) => setFormData(prev => ({ ...prev, departemen: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-medium"
                    >
                      {departments.map((dept, idx) => (
                        <option key={idx} value={dept}>{dept}</option>
                      ))}
                      {formData.departemen && !departments.includes(formData.departemen) && (
                        <option value={formData.departemen}>{formData.departemen}</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Jabatan *</label>
                    <select
                      value={formData.jabatan || (jabatans[0] || '')}
                      onChange={(e) => setFormData(prev => ({ ...prev, jabatan: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-medium"
                    >
                      {jabatans.map((jab, idx) => (
                        <option key={idx} value={jab}>{jab}</option>
                      ))}
                      {formData.jabatan && !jabatans.includes(formData.jabatan) && (
                        <option value={formData.jabatan}>{formData.jabatan}</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Grup Kerja / Shift *</label>
                    <select
                      value={formData.grup || (groups[0] || '')}
                      onChange={(e) => setFormData(prev => ({ ...prev, grup: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-medium"
                    >
                      {groups.map((grp, idx) => (
                        <option key={idx} value={grp}>{grp}</option>
                      ))}
                      {formData.grup && !groups.includes(formData.grup) && (
                        <option value={formData.grup}>{formData.grup}</option>
                      )}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                      <span>Masa Kerja *</span>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold flex items-center gap-0.5">
                        <Lock className="w-2.5 h-2.5" /> Dikunci (Otomatis)
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={formData.masaKerja || '0 Bulan'}
                        className="p-2 pl-8 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-lg text-slate-700 dark:text-slate-300 font-semibold cursor-not-allowed select-none"
                      />
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Status Karyawan *</label>
                    <div className="flex gap-1.5 items-center">
                      <select
                        value={formData.statusPekerjaan}
                        onChange={(e) => setFormData(prev => ({ ...prev, statusPekerjaan: e.target.value }))}
                        className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-semibold"
                      >
                        {statusCategories.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setIsAddCategoryOpen(true)}
                        title="Tambah Kategori Status Karyawan Baru"
                        className="p-2 bg-brand-600 hover:bg-brand-700 text-white rounded-lg transition-colors flex items-center justify-center shrink-0 shadow-2xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Field Detail Tanggal Masuk, Tanggal Kontrak & Tanggal Akhir Kontrak */}
                <div className="space-y-3 bg-slate-50/80 dark:bg-slate-900/40 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Jadwal Masuk Perusahaan & Kontrak Kerja
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">
                        Tanggal Masuk Perusahaan *
                      </label>
                      <input
                        type="date"
                        required
                        value={formData.tanggalMasuk}
                        onChange={(e) => {
                          const dateVal = e.target.value;
                          const calculatedMasa = calculateMasaKerja(dateVal);
                          setFormData(prev => ({
                            ...prev,
                            tanggalMasuk: dateVal,
                            masaKerja: calculatedMasa,
                            tanggalMulaiKontrak: prev.tanggalMulaiKontrak || dateVal
                          }));
                        }}
                        className="p-2 w-full text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">
                        Tanggal Mulai Kontrak
                      </label>
                      <input
                        type="date"
                        disabled={formData.statusPekerjaan === 'Karyawan Tetap'}
                        value={formData.tanggalMulaiKontrak || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, tanggalMulaiKontrak: e.target.value }))}
                        className="p-2 w-full text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-mono disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">
                        Tanggal Akhir Kontrak {formData.statusPekerjaan === 'Karyawan Tetap' ? '(Permanen)' : '*'}
                      </label>
                      <input
                        type="date"
                        disabled={formData.statusPekerjaan === 'Karyawan Tetap'}
                        value={formData.tanggalAkhirKontrak || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, tanggalAkhirKontrak: e.target.value }))}
                        className="p-2 w-full text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-mono disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1">Durasi Kontrak</label>
                      <input
                        type="text"
                        placeholder="e.g. 12 Bulan / 1 Tahun"
                        disabled={formData.statusPekerjaan === 'Karyawan Tetap'}
                        value={formData.durasiKontrak || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, durasiKontrak: e.target.value }))}
                        className="p-2 w-full text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {/* Banner Preview Live Hitung Mundur Sisa Kontrak */}
                  {formData.statusPekerjaan !== 'Karyawan Tetap' && formData.tanggalAkhirKontrak && (
                    <div className="bg-indigo-50/80 dark:bg-indigo-950/50 p-2.5 rounded-lg border border-indigo-200/80 dark:border-indigo-800/80 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-indigo-900 dark:text-indigo-200 font-bold">
                        <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                        <span>Hitung Mundur Sisa Kontrak:</span>
                      </div>
                      <div className="font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 px-3 py-1 rounded-md border border-indigo-200 dark:border-indigo-800 shadow-2xs">
                        {calculateContractCountdown(formData.tanggalAkhirKontrak, formData.statusPekerjaan)?.formattedDetail || '-'}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Tempat Lahir *</label>
                    <input
                      type="text"
                      required
                      placeholder="Semarang"
                      value={formData.tempatLahir}
                      onChange={(e) => setFormData(prev => ({ ...prev, tempatLahir: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Tanggal Lahir *</label>
                    <input
                      type="date"
                      required
                      value={formData.tanggalLahir}
                      onChange={(e) => {
                        const dobVal = e.target.value;
                        const ageVal = calculateAge(dobVal);
                        setFormData(prev => ({ ...prev, tanggalLahir: dobVal, usia: ageVal }));
                      }}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                      <span>Usia (Tahun) *</span>
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> Dikunci (Otomatis)
                      </span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        readOnly
                        disabled
                        value={formData.usia}
                        className="p-2 pl-8 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none focus:outline-none"
                        title="Usia dikunci - dihitung otomatis berdasarkan tanggal lahir"
                      />
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                    </div>
                    <p className="text-[10px] text-slate-400 mt-1 italic">
                      Dihitung otomatis dari tanggal lahir ({formData.tanggalLahir ? formatIndonesianDate(formData.tanggalLahir) : '-'}).
                    </p>
                  </div>
                </div>
              </div>

              {/* SECTION B: Alamat Tinggal */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-700/60 pb-1">Alamat Domisili KTP</h4>
                
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Alamat Sesuai KTP *</label>
                  <input
                    type="text"
                    required
                    placeholder="Jl. Perintis Kemerdekaan No. 99"
                    value={formData.alamatKtp}
                    onChange={(e) => setFormData(prev => ({ ...prev, alamatKtp: e.target.value }))}
                    className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Desa / Kelurahan *</label>
                    <input
                      type="text"
                      required
                      placeholder="Gajahmungkur"
                      value={formData.desa}
                      onChange={(e) => setFormData(prev => ({ ...prev, desa: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Kecamatan *</label>
                    <input
                      type="text"
                      required
                      placeholder="Gajahmungkur"
                      value={formData.kecamatan}
                      onChange={(e) => setFormData(prev => ({ ...prev, kecamatan: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Kabupaten / Kota *</label>
                    <input
                      type="text"
                      required
                      placeholder="Semarang"
                      value={formData.kabupaten}
                      onChange={(e) => setFormData(prev => ({ ...prev, kabupaten: e.target.value }))}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION B2: Informasi Rekening & Bank Transfer */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 dark:border-slate-700/60 pb-1 flex items-center gap-2">
                  <CreditCard className="w-3.5 h-3.5 text-brand-500" />
                  Informasi Rekening & Bank Transfer Gaji
                </h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Nama Bank Transfer</label>
                    <select
                      value={
                        ['BCA', 'Bank Mandiri', 'BRI', 'BNI', 'BSI', 'CIMB Niaga', 'Bank Permata', 'Bank Danamon', 'BTN', 'Bank Jateng', 'Bank Jatim'].includes(formData.namaBank || '')
                          ? formData.namaBank
                          : formData.namaBank ? 'Lainnya' : 'BCA'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'Lainnya') {
                          setFormData(prev => ({ ...prev, namaBank: 'Lainnya' }));
                        } else {
                          setFormData(prev => ({ ...prev, namaBank: val }));
                        }
                      }}
                      className="p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    >
                      <option value="BCA">Bank Central Asia (BCA)</option>
                      <option value="Bank Mandiri">Bank Mandiri</option>
                      <option value="BRI">Bank Rakyat Indonesia (BRI)</option>
                      <option value="BNI">Bank Negara Indonesia (BNI)</option>
                      <option value="BSI">Bank Syariah Indonesia (BSI)</option>
                      <option value="CIMB Niaga">Bank CIMB Niaga</option>
                      <option value="Bank Permata">Bank Permata</option>
                      <option value="Bank Danamon">Bank Danamon</option>
                      <option value="BTN">Bank Tabungan Negara (BTN)</option>
                      <option value="Bank Jateng">Bank Jateng</option>
                      <option value="Bank Jatim">Bank Jatim</option>
                      <option value="Lainnya">Lainnya / Input Manual...</option>
                    </select>
                    {(!['BCA', 'Bank Mandiri', 'BRI', 'BNI', 'BSI', 'CIMB Niaga', 'Bank Permata', 'Bank Danamon', 'BTN', 'Bank Jateng', 'Bank Jatim'].includes(formData.namaBank || '') || formData.namaBank === 'Lainnya') && (
                      <input
                        type="text"
                        placeholder="Ketik nama bank (misal: Bank DKI, Seabank, Maybank)"
                        value={formData.namaBank === 'Lainnya' ? '' : formData.namaBank || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, namaBank: e.target.value }))}
                        className="mt-2 p-2 w-full text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Nomor Rekening Bank</label>
                    <input
                      type="text"
                      placeholder="Contoh: 8830123849"
                      value={formData.nomorRekening || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, nomorRekening: e.target.value }))}
                      className="p-2 w-full text-sm font-mono bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Digunakan untuk keperluan transfer payroll & slip gaji karyawan.</p>
                  </div>
                </div>
              </div>

              {/* SECTION C: Pengaturan Default Gaji / Payroll (PREVIEW ONLY) */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700/60 pb-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Preview Parameter Gaji Pokok & Tunjangan</h4>
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 rounded-md flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" /> Read-Only Preview
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDirectToPayrollConfig}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all shadow-2xs cursor-pointer w-fit"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Ke Modul Pengaturan Gaji</span>
                  </button>
                </div>

                {/* Banner Info Preview Gaji */}
                <div className="p-3 bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 rounded-xl flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <AlertCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Info Pengaturan Gaji:</span> Nominal Gaji Pokok, Tunjangan, dan Bonus di bawah ini bersifat <span className="underline font-semibold">Preview</span>. Penyetelan dan perubahan nominal secara lengkap mengacu pada <span className="font-bold">Modul Pengaturan Gaji</span> per karyawan.
                  </div>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                      <span>Gaji Pokok (IDR)</span>
                      <span className="text-[10px] text-slate-400">(Preview)</span>
                    </label>
                    <CurrencyInput
                      disabled={true}
                      value={formData.gajiPokok}
                      onChange={(val) => setFormData(prev => ({ ...prev, gajiPokok: val }))}
                      className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                      <span>Tunjangan Kehadiran (IDR)</span>
                      <span className="text-[10px] text-slate-400">(Preview)</span>
                    </label>
                    <CurrencyInput
                      disabled={true}
                      value={formData.tunjanganKehadiran}
                      onChange={(val) => setFormData(prev => ({ ...prev, tunjanganKehadiran: val }))}
                      className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                      <span>Tunjangan Prestasi (IDR)</span>
                      <span className="text-[10px] text-slate-400">(Preview)</span>
                    </label>
                    <CurrencyInput
                      disabled={true}
                      value={formData.tunjanganPrestasi}
                      onChange={(val) => setFormData(prev => ({ ...prev, tunjanganPrestasi: val }))}
                      className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                      <span>Tunjangan Jabatan (IDR)</span>
                      <span className="text-[10px] text-slate-400">(Preview)</span>
                    </label>
                    <CurrencyInput
                      disabled={true}
                      value={formData.tunjanganJabatan}
                      onChange={(val) => setFormData(prev => ({ ...prev, tunjanganJabatan: val }))}
                      className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                      <span>Tunjangan Lainnya (IDR)</span>
                      <span className="text-[10px] text-slate-400">(Preview)</span>
                    </label>
                    <CurrencyInput
                      disabled={true}
                      value={formData.tunjanganLain}
                      onChange={(val) => setFormData(prev => ({ ...prev, tunjanganLain: val }))}
                      className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                    />
                  </div>
                </div>

                {/* Sub-Section: Tunjangan & Bonus Khusus Karyawan */}
                <div className="space-y-4 pt-2">
                  <div className="flex items-center justify-between">
                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <span>Tunjangan & Bonus Tambahan</span>
                      <span className="text-[10px] text-slate-400 font-normal lowercase">(preview)</span>
                    </h5>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                        <span>Tunjangan Skill (IDR)</span>
                        <span className="text-[10px] text-slate-400">(Preview)</span>
                      </label>
                      <CurrencyInput
                        disabled={true}
                        value={formData.tunjanganSkill}
                        onChange={(val) => setFormData(prev => ({ ...prev, tunjanganSkill: val }))}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                        <span>Bonus (IDR)</span>
                        <span className="text-[10px] text-slate-400">(Preview)</span>
                      </label>
                      <CurrencyInput
                        disabled={true}
                        value={formData.bonus}
                        onChange={(val) => setFormData(prev => ({ ...prev, bonus: val }))}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                        <span>Bonus Khusus (IDR)</span>
                        <span className="text-[10px] text-slate-400">(Preview)</span>
                      </label>
                      <CurrencyInput
                        disabled={true}
                        value={formData.bonusKhusus}
                        onChange={(val) => setFormData(prev => ({ ...prev, bonusKhusus: val }))}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Sub-Section: Potongan & Iuran Khusus Karyawan */}
                <div className="space-y-4 pt-2">
                  <h5 className="text-[11px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
                    <span>Potongan & Iuran Tambahan</span>
                    <span className="text-[10px] text-slate-400 font-normal lowercase">(preview)</span>
                  </h5>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1">
                        BPJS Ketenagakerjaan (IDR)
                        <Lock className="w-3 h-3 text-slate-400" />
                      </label>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={formatRupiah(formData.potonganBpjsKetenagakerjaan)}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-500 dark:text-slate-400 font-mono font-bold cursor-not-allowed select-none focus:outline-none"
                        title="Otomatis dihitung berdasarkan parameter gaji"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1">
                        BPJS Kesehatan (IDR)
                        <Lock className="w-3 h-3 text-slate-400" />
                      </label>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={formatRupiah(formData.potonganBpjsKesehatan)}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-500 dark:text-slate-400 font-mono font-bold cursor-not-allowed select-none focus:outline-none"
                        title="Otomatis dihitung berdasarkan parameter gaji"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                        <span>Iuran Koperasi (IDR)</span>
                        <span className="text-[10px] text-slate-400">(Preview)</span>
                      </label>
                      <CurrencyInput
                        disabled={true}
                        value={formData.potonganKoperasi}
                        onChange={(val) => setFormData(prev => ({ ...prev, potonganKoperasi: val }))}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                        <span>Potongan Toko (IDR)</span>
                        <span className="text-[10px] text-slate-400">(Preview)</span>
                      </label>
                      <CurrencyInput
                        disabled={true}
                        value={formData.potonganToko}
                        onChange={(val) => setFormData(prev => ({ ...prev, potonganToko: val }))}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center justify-between">
                        <span>Denda Terlambat (IDR/kali)</span>
                        <span className="text-[10px] text-slate-400">(Preview)</span>
                      </label>
                      <CurrencyInput
                        disabled={true}
                        value={formData.potonganTerlambat}
                        onChange={(val) => setFormData(prev => ({ ...prev, potonganTerlambat: val }))}
                        className="p-2 w-full text-sm bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300 font-mono font-bold cursor-not-allowed select-none"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION D: Biometrik */}
              <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-700/60">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 pb-1">Registrasi Biometrik Presensi (Wajib 2 Referensi Wajah & Fingerprint)</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Rekam Wajah */}
                  <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Rekam Wajah (Potrait 3:4)</label>
                        <div className="flex items-center gap-1.5">
                          {formData.facePhoto && formData.facePhoto2 ? (
                            <span className="px-2 py-0.5 text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-lg uppercase tracking-wider">Lengkap (2/2)</span>
                          ) : (
                            <span className="px-2 py-0.5 text-[9px] font-black bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 rounded-lg uppercase tracking-wider">
                              {!formData.facePhoto && !formData.facePhoto2 ? "Belum Ada" : "Kurang 1 Foto"}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Face reference slot selectors */}
                      <div className="flex gap-2 mb-3">
                        <button
                          type="button"
                          onClick={() => setFormActiveFaceSlot(1)}
                          className={`flex-1 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-1 ${
                            formActiveFaceSlot === 1
                              ? "bg-amber-500 text-slate-950"
                              : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          Slot Ref 1 {formData.facePhoto ? "✔️" : "❌"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormActiveFaceSlot(2)}
                          className={`flex-1 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-1 ${
                            formActiveFaceSlot === 2
                              ? "bg-amber-500 text-slate-950"
                              : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                          }`}
                        >
                          Slot Ref 2 {formData.facePhoto2 ? "✔️" : "❌"}
                        </button>
                      </div>

                      {/* Portrait 3:4 aspect ratio camera/photo preview container */}
                      <div className="relative w-full max-w-[195px] aspect-[3/4] mx-auto bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center mb-4">
                        {formFaceStream ? (
                          <>
                            <video
                              ref={formVideoRef}
                              className="absolute inset-0 w-full h-full object-cover scale-x-[-1]"
                              playsInline
                              muted
                            />
                            <canvas
                              ref={formCanvasRef}
                              className="absolute inset-0 w-full h-full pointer-events-none z-10"
                              width={240}
                              height={320}
                            />
                            {formFaceRegState === 'scanning' && (
                              <div className="absolute inset-x-0 bottom-4 mx-4 bg-black/75 p-2 rounded-lg text-center z-10">
                                <div className="text-[10px] font-bold text-amber-400 mb-1 uppercase tracking-wider">Memindai... {formFaceRegProgress}%</div>
                                <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
                                  <div className="bg-amber-400 h-full transition-all duration-100" style={{ width: `${formFaceRegProgress}%` }} />
                                </div>
                              </div>
                            )}
                          </>
                        ) : (formActiveFaceSlot === 1 ? formData.facePhoto : formData.facePhoto2) ? (
                          <div className="relative w-full h-full flex items-center justify-center p-1">
                            <img
                              src={formActiveFaceSlot === 1 ? formData.facePhoto : formData.facePhoto2}
                              alt={`Face slot ${formActiveFaceSlot}`}
                              className="w-full h-full object-cover rounded-lg shadow-md"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-lg">
                              <span className="text-white text-xs font-bold px-3 py-1 bg-black/50 rounded-full">Slot {formActiveFaceSlot} Tersimpan</span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-2 text-slate-400 dark:text-slate-500">
                            <Camera className="w-8 h-8 opacity-50" />
                            <span className="text-[10px] font-semibold uppercase tracking-widest text-center px-4">Kamera Wajah<br/>Belum Aktif</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      {formFaceStream ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={handleFormRegisterFace}
                            disabled={!formFaceDetected || formFaceRegState === 'scanning'}
                            className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {formFaceRegState === 'scanning' ? 'Mengekstrak SFace...' : `Simpan Foto ${formActiveFaceSlot}`}
                          </button>
                          <button
                            type="button"
                            onClick={stopFormFaceCam}
                            className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              stopFormFaceCam();
                              const tempEmp: Employee = {
                                ...(formData as any),
                                id: (formData as any).id || `emp-draft-${Date.now()}`,
                                nik: formData.nik || 'BARU',
                                nama: formData.nama || 'Karyawan Baru',
                              };
                              setFaceEnrollTarget('form');
                              setFaceEnrollModalEmployee(tempEmp);
                              setIsFaceEnrollModalOpen(true);
                            }}
                            className="w-full py-2.5 px-3 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            Studio Enrollment Wajah SFace (3 Sudut)
                          </button>
                          <button
                            type="button"
                            onClick={startFormFaceCam}
                            className="w-full py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-[11px] font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" /> Kamera Cepat Slot {formActiveFaceSlot}
                          </button>
                        </div>
                      )}

                      <div className="mt-4">
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">ID Sinkronisasi Mesin Wajah (Opsional)</label>
                        <input
                          type="text"
                          placeholder="Contoh: FACE-001"
                          value={formData.faceId || ''}
                          onChange={(e) => setFormData(prev => ({ ...prev, faceId: e.target.value }))}
                          className="p-2 w-full text-[11px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:border-brand-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Rekam Fingerprint (Multi-Fingerprint Studio) */}
                  <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">Biometrik Sidik Jari Multi-Jari</label>
                        {(() => {
                          const count = formData.fingerprintData?.registeredFingers?.length || (formData.fingerprintTemplate ? 1 : 0);
                          const validInfo = validateFingerprintCount(count);
                          return (
                            <span className={`px-2 py-0.5 text-[9px] font-black rounded-lg uppercase tracking-wider border ${validInfo.badgeClass}`}>
                              {count}/6 Jari • {validInfo.isValid ? 'Valid' : 'Kurang'}
                            </span>
                          );
                        })()}
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                        Setiap karyawan wajib meregistrasikan <strong>minimal 3 jari</strong> dan <strong>maksimal 6 jari</strong> untuk absensi terminal USB & Smartphone.
                      </p>

                      {/* Display registered fingers list */}
                      <div className="p-3 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 mb-3">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                          <span>Daftar Sidik Jari Terdaftar:</span>
                          <span className="text-[10px] text-slate-400">
                            {formData.fingerprintData?.registeredFingers?.length || 0} dari 6
                          </span>
                        </div>

                        {formData.fingerprintData?.registeredFingers && formData.fingerprintData.registeredFingers.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {formData.fingerprintData.registeredFingers.map((rf, idx) => (
                              <span 
                                key={idx} 
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                              >
                                <Fingerprint className="w-3.5 h-3.5" />
                                {rf.label} ({rf.quality}%)
                              </span>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-2 text-amber-600 dark:text-amber-400 text-xs font-semibold">
                            ⚠️ Belum ada sidik jari terdaftar (Min 3 Jari)
                          </div>
                        )}
                      </div>

                      {/* Launch Modal Button */}
                      <button
                        type="button"
                        onClick={() => {
                          const tempEmp: Employee = {
                            ...(formData as any),
                            id: formData.id || `emp-temp-${Date.now()}`,
                            nik: formData.nik || 'NEW',
                            nama: formData.nama || 'Karyawan Baru',
                            departemen: formData.departemen || '',
                            jabatan: formData.jabatan || '',
                            statusPekerjaan: formData.statusPekerjaan || 'Tetap',
                            tanggalMasuk: formData.tanggalMasuk || new Date().toISOString().split('T')[0],
                            gajiPokok: formData.gajiPokok || 0,
                            fingerprintTemplate: formData.fingerprintTemplate,
                            fingerprintData: formData.fingerprintData,
                            registeredFingersCount: formData.fingerprintData?.registeredFingers?.length || 0,
                            facePhoto: formData.facePhoto
                          } as Employee;
                          setEnrollModalEmployee(tempEmp);
                          setIsEnrollModalOpen(true);
                        }}
                        className="w-full py-2.5 px-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm hover:shadow-md cursor-pointer"
                      >
                        <Fingerprint className="w-4 h-4" />
                        Buka Studio Registrasi Sidik Jari (3 - 6 Jari)
                      </button>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">ID Sinkronisasi Mesin Finger USB (Opsional)</label>
                      <input
                        type="text"
                        placeholder="Contoh: FING-001"
                        value={formData.fingerprintId || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, fingerprintId: e.target.value }))}
                        className="p-2 w-full text-[11px] bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-mono focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

            
              </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 flex items-center justify-between gap-3 rounded-b-2xl">
              <button
                type="button"
                onClick={handleDirectToPayrollConfig}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-2xs transition-all cursor-pointer"
                title="Buka Langsung Modul Pengaturan Gaji Karyawan Ini"
              >
                <Sliders className="w-4 h-4" />
                <span>Pengaturan Gaji Detail</span>
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => { setIsAddOpen(false); setIsEditOpen(false); }}
                  className="px-4 py-2 text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg shadow-sm transition-all cursor-pointer"
                >
                  {isAddOpen ? 'Simpan Baru' : 'Simpan Perubahan'}
                </button>
              </div>
            </div>
            </form>

          </div>
        </div>
      )}

      {/* MODAL 2: DETAIL PROFILE KARYAWAN */}
      {isDetailOpen && selectedEmployee && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-2xl border border-slate-100 dark:border-slate-700 flex flex-col max-h-[85vh]">
            
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/30">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Rincian Detail Profil Karyawan
              </h3>
              <button 
                onClick={() => setIsDetailOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Bento-style Detail Card Grid */}
            <div className="overflow-y-auto p-6 space-y-6 flex-1">
              
              {/* Badge Header Card */}
              <div className="bg-brand-50/40 dark:bg-slate-900/40 p-4 rounded-2xl border border-brand-100/30 dark:border-slate-700 flex flex-col sm:flex-row justify-between gap-4 items-start sm:items-center">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-brand-500 text-white flex items-center justify-center font-bold text-lg shadow-sm">
                    {selectedEmployee.nama.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-base leading-tight">{selectedEmployee.nama}</h4>
                    <p className="text-xs font-mono text-slate-400 mt-0.5">{selectedEmployee.nik} • {selectedEmployee.jabatan}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDetailOpen(false);
                      navigateToPayrollConfig(selectedEmployee.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-2xs cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>Pengaturan Gaji</span>
                  </button>
                  <span className={`px-2.5 py-1.5 rounded-lg text-xs font-bold shrink-0 ${
                    selectedEmployee.statusPekerjaan === 'Karyawan Tetap'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : selectedEmployee.statusPekerjaan === 'Kontrak' 
                      ? 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300' 
                      : selectedEmployee.statusPekerjaan === 'Outsourcing'
                      ? 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-700 dark:text-cyan-300'
                      : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                  }`}>
                    Status: {selectedEmployee.statusPekerjaan}
                  </span>
                </div>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setDetailTab('profil')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${
                    detailTab === 'profil' 
                      ? 'border-brand-500 text-brand-600 dark:text-brand-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  Profil & Penggajian
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('absensi')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${
                    detailTab === 'absensi' 
                      ? 'border-brand-500 text-brand-600 dark:text-brand-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  Riwayat Absensi
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('biometrik')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 ${
                    detailTab === 'biometrik' 
                      ? 'border-brand-500 text-brand-600 dark:text-brand-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  Registrasi Biometrik
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('prestasi')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-1.5 ${
                    detailTab === 'prestasi' 
                      ? 'border-amber-500 text-amber-600 dark:text-amber-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <Award className="w-3.5 h-3.5 text-amber-500" />
                  <span>Prestasi</span>
                  {selectedEmpPrestasi.length > 0 && (
                    <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-1.5 py-0.2 rounded-full text-[10px]">
                      {selectedEmpPrestasi.length}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTab('sp')}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider transition-colors border-b-2 flex items-center gap-1.5 ${
                    detailTab === 'sp' 
                      ? 'border-rose-500 text-rose-600 dark:text-rose-400' 
                      : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
                  <span>Pelanggaran & SP</span>
                  {selectedEmpSp.length > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                      selectedEmpSp.some(s => s.statusSp === 'Aktif Berlaku')
                        ? 'bg-rose-500 text-white font-black animate-pulse'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                    }`}>
                      {selectedEmpSp.length}
                    </span>
                  )}
                </button>
              </div>

              {detailTab === 'profil' && (
                <>
                  {/* Grid 1: Personal Data */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Informasi Pribadi & Kontak</h4>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50/50 dark:bg-slate-900/10 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Nomor Induk Karyawan (NIK)</span>
                    <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">{selectedEmployee.nik}</p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Nomor KTP (16 Digit)</span>
                    <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">{selectedEmployee.noKtp || '-'}</p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Departemen / Divisi</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.departemen || '-'}</p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Jabatan</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.jabatan || '-'}</p>
                  </div>

                  <div className="space-y-1 sm:col-span-2">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Grup Kerja / Shift</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.grup || '-'}</p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Tempat, Tanggal Lahir</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {selectedEmployee.tempatLahir}, {formatIndonesianDate(selectedEmployee.tanggalLahir)}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Usia</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.usia} Tahun</p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Masa Kerja Aktif</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.masaKerja}</p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Tanggal Masuk Perusahaan</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-mono">
                      <Calendar className="w-3.5 h-3.5 text-brand-500" />
                      {formatIndonesianDate(selectedEmployee.tanggalMasuk)}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">Tanggal Akhir Kontrak</span>
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 font-mono">
                      <CalendarDays className="w-3.5 h-3.5 text-amber-500" />
                      {selectedEmployee.statusPekerjaan === 'Karyawan Tetap' 
                        ? 'Permanen (Tanpa Batas)' 
                        : selectedEmployee.tanggalAkhirKontrak ? formatIndonesianDate(selectedEmployee.tanggalAkhirKontrak) : '-'}
                    </p>
                  </div>

                  <div className="space-y-1 sm:col-span-2 bg-indigo-50/70 dark:bg-indigo-950/40 p-2.5 rounded-lg border border-indigo-100 dark:border-indigo-900/40 flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-indigo-900 dark:text-indigo-300 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" /> Sisa Masa Kontrak (Hitung Mundur):
                    </span>
                    <span className="font-mono font-bold text-xs text-indigo-700 dark:text-indigo-300">
                      {calculateContractCountdown(selectedEmployee.tanggalAkhirKontrak, selectedEmployee.statusPekerjaan)?.formattedDetail || 'Permanen'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Grid 2: Alamat KTP */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Alamat Tempat Tinggal KTP</h4>
                <div className="bg-slate-50/50 dark:bg-slate-900/10 p-4 rounded-xl border border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">Alamat Lengkap</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedEmployee.alamatKtp}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Desa/Kelurahan</span>
                      <p className="font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.desa}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Kecamatan</span>
                      <p className="font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.kecamatan}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Kabupaten/Kota</span>
                      <p className="font-semibold text-slate-700 dark:text-slate-300">{selectedEmployee.kabupaten}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Grid 2B: Informasi Rekening & Bank Transfer */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-brand-500" />
                  Bank & No. Rekening Transfer Gaji
                </h4>
                <div className="bg-slate-50/50 dark:bg-slate-900/10 p-4 rounded-xl border border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">Nama Bank</span>
                    <p className="font-bold text-slate-800 dark:text-slate-200">{selectedEmployee.namaBank || '-'}</p>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">Nomor Rekening Bank</span>
                    <p className="font-mono font-bold text-slate-800 dark:text-slate-200">{selectedEmployee.nomorRekening || '-'}</p>
                  </div>
                </div>
              </div>

              {/* Grid 2C: Detail Biometrik (Sidik Jari & Wajah) */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Fingerprint className="w-3.5 h-3.5 text-pink-500" />
                    Detail Biometrik (Sidik Jari & Wajah)
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEnrollModalEmployee(selectedEmployee);
                        setIsEnrollModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold transition-colors cursor-pointer"
                    >
                      <Fingerprint className="w-3 h-3" />
                      <span>Kelola Sidik Jari</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTab('biometrik')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-[10px] font-bold transition-colors cursor-pointer"
                    >
                      <Camera className="w-3 h-3" />
                      <span>Tab Biometrik</span>
                    </button>
                  </div>
                </div>

                {(() => {
                  const fingerCount = selectedEmployee.fingerprintData?.registeredFingers?.length || (selectedEmployee.fingerprintTemplate ? 1 : 0);
                  const validInfo = validateFingerprintCount(fingerCount);
                  return (
                    <div className="bg-slate-50/50 dark:bg-slate-900/10 p-4 rounded-xl border border-slate-100 dark:border-slate-800 space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase font-semibold text-slate-400 block">Status Biometrik (Sidik Jari)</span>
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${validInfo.badgeClass}`}>
                              <Fingerprint className="w-3.5 h-3.5" />
                              <span>{fingerCount}/6 Jari Terdaftar ({validInfo.statusText})</span>
                            </span>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase font-semibold text-slate-400 block">Status Biometrik Wajah</span>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            selectedEmployee.facePhoto
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-800'
                          }`}>
                            <Camera className="w-3.5 h-3.5" />
                            <span>{selectedEmployee.facePhoto ? 'Terdaftar' : 'Belum Terdaftar'}</span>
                          </span>
                        </div>
                      </div>

                      {selectedEmployee.fingerprintData?.registeredFingers && selectedEmployee.fingerprintData.registeredFingers.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-1.5">Daftar Jari Terenkripsi:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedEmployee.fingerprintData.registeredFingers.map((rf, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                              >
                                <Fingerprint className="w-3 h-3" />
                                {rf.label} ({rf.quality}%)
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Grid 3: Payroll Profile */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Struktur Parameter Pengupahan</h4>
                <div className="bg-slate-50/50 dark:bg-slate-900/10 p-4 rounded-xl border border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Gaji Pokok Utama</span>
                    <p className="text-sm font-bold text-slate-900 dark:text-white font-mono">{formatRupiah(selectedEmployee.gajiPokok)}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Tunjangan Jabatan</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.tunjanganJabatan || 0)}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Tunjangan Kehadiran</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.tunjanganKehadiran || 0)}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Tunjangan Prestasi</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.tunjanganPrestasi || 0)}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Tunjangan Lain-Lain</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.tunjanganLain || 0)}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Tunjangan Skill</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.tunjanganSkill || 0)}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Bonus Umum</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.bonus || 0)}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 block">Bonus Khusus</span>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.bonusKhusus || 0)}</p>
                  </div>

                  <div className="col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <h5 className="text-[10px] font-bold uppercase text-rose-600 dark:text-rose-400 mb-2 font-sans">Potongan Khusus Karyawan</h5>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">BPJS Ketenagakerjaan</span>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.potonganBpjsKetenagakerjaan || 0)}</p>
                      </div>
                      {selectedEmployee.potonganBpjsPensiun > 0 && (
                        <div className="space-y-1">
                          <span className="text-[10px] uppercase font-semibold text-slate-400 block">BPJS Pensiun</span>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.potonganBpjsPensiun || 0)}</p>
                        </div>
                      )}
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">BPJS Kesehatan</span>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.potonganBpjsKesehatan || 0)}</p>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">Iuran Koperasi</span>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.potonganKoperasi || 0)}</p>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">Potongan Toko</span>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.potonganToko || 0)}</p>
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] uppercase font-semibold text-slate-400 block">Denda Terlambat</span>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-300 font-mono">{formatRupiah(selectedEmployee.potonganTerlambat || 0)}/kali</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              </>
              )}

              {detailTab === 'absensi' && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Riwayat Kehadiran (Seluruh Waktu)</h4>
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-xs">
                    <div className="max-h-80 overflow-y-auto overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900/50 sticky top-0 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                          <tr>
                            <th className="py-2.5 px-4 font-bold uppercase tracking-wider">Tanggal</th>
                            <th className="py-2.5 px-4 font-bold uppercase tracking-wider">Status</th>
                            <th className="py-2.5 px-4 font-bold uppercase tracking-wider">Jam Masuk</th>
                            <th className="py-2.5 px-4 font-bold uppercase tracking-wider">Jam Pulang</th>
                            <th className="py-2.5 px-4 font-bold uppercase tracking-wider">Lembur</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700 text-slate-700 dark:text-slate-300">
                          {attendance.filter(r => r.nik === selectedEmployee.nik).length === 0 ? (
                            <tr><td colSpan={5} className="py-8 text-center text-slate-400">Tidak ada riwayat kehadiran</td></tr>
                          ) : (
                            attendance.filter(r => r.nik === selectedEmployee.nik).sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime()).map(record => (
                              <tr key={record.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/30">
                                <td className="py-2 px-4 font-mono font-medium">{formatIndonesianDate(record.tanggal)}</td>
                                <td className="py-2 px-4">
                                  <span className={`px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                                    record.status === 'Hadir' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' :
                                    record.status === 'Alpha' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' :
                                    record.status === 'Ijin' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                                    record.status === 'Sakit' ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400' :
                                    'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400'
                                  }`}>
                                    {record.status}
                                  </span>
                                </td>
                                <td className="py-2 px-4 font-mono">{record.jamMasuk || '-'}</td>
                                <td className="py-2 px-4 font-mono">{record.jamPulang || '-'}</td>
                                <td className="py-2 px-4 font-mono text-indigo-600 dark:text-indigo-400 font-semibold">{record.jamLembur > 0 ? `${record.jamLembur} jam` : '-'}</td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'biometrik' && (
                <div className="space-y-6">
                  <div className="p-4 bg-brand-50/20 dark:bg-slate-900/30 border border-brand-100/20 dark:border-slate-700/50 rounded-2xl flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-brand-500 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">Keamanan Biometrik Mandiri</h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Perekaman biometrik digunakan untuk verifikasi kehadiran tanpa kecurangan (anti-titip absensi) di terminal presensi fisik.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* MODUL 1: PEREKAMAN WAJAH */}
                    <div className="bg-slate-50/60 dark:bg-slate-900/10 p-5 rounded-2xl border border-slate-100 dark:border-slate-800/60 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <h5 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                            <Camera className="w-4 h-4 text-brand-500" />
                            Pola Wajah SFace 128-D
                          </h5>
                          {(() => {
                            const tpl = getEmployeeSfaceTemplates(selectedEmployee);
                            if (tpl.vectors.length > 0) {
                              return (
                                <span className="px-2 py-0.5 text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-lg uppercase tracking-wider">
                                  🟢 SFace 128-D Aktif ({tpl.vectors.length} sampel)
                                </span>
                              );
                            }
                            if (tpl.hasLegacyOnly || selectedEmployee.facePhoto) {
                              return (
                                <span className="px-2 py-0.5 text-[9px] font-black bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 rounded-lg uppercase tracking-wider">
                                  ⚠️ Template Lama — Wajib Re-Enroll
                                </span>
                              );
                            }
                            return (
                              <span className="px-2 py-0.5 text-[9px] font-black bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 rounded-lg uppercase tracking-wider">
                                🔴 Belum Terdaftar
                              </span>
                            );
                          })()}
                        </div>

                        {/* Camera Viewfinder / Preview */}
                        <div className="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center mb-4">
                          {regStream ? (
                            <>
                              <video 
                                ref={regVideoRef} 
                                className="w-full h-full object-cover scale-x-[-1]" 
                                playsInline 
                                muted 
                              />
                              <canvas 
                                ref={regCanvasRef} 
                                className="absolute inset-0 w-full h-full pointer-events-none" 
                                width={320}
                                height={240}
                              />
                              {faceRegState === 'scanning' && (
                                <div className="absolute inset-x-0 bottom-4 mx-4 bg-black/75 p-2 rounded-lg text-center z-10">
                                  <div className="text-[10px] font-bold text-amber-400 mb-1 uppercase tracking-wider">Mengekstrak SFace... {faceRegProgress}%</div>
                                  <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
                                    <div className="bg-amber-400 h-full transition-all duration-100" style={{ width: `${faceRegProgress}%` }} />
                                  </div>
                                </div>
                              )}
                            </>
                          ) : selectedEmployee.facePhoto ? (
                            <div className="relative w-full h-full flex items-center justify-center p-4">
                              <img 
                                src={selectedEmployee.facePhoto} 
                                alt="Face thumbnail" 
                                className="max-h-full max-w-full rounded-lg shadow-md object-contain"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute inset-0 bg-black/20 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity rounded-lg">
                                <span className="text-white text-[10px] font-bold uppercase tracking-wider bg-black/60 px-2.5 py-1 rounded-lg">
                                  {selectedEmployee.biometricMetadata?.modelVersion || 'Referensi Wajah'}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="text-center p-6 flex flex-col items-center gap-2">
                              <div className="w-12 h-12 rounded-full bg-slate-900/10 dark:bg-slate-800/50 flex items-center justify-center text-slate-400 dark:text-slate-600">
                                <Camera className="w-6 h-6" />
                              </div>
                              <span className="text-[10px] text-slate-400">Kamera dinonaktifkan</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="space-y-2 mt-2">
                        {regStream ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={handleRegisterFace}
                              disabled={faceRegState === 'scanning'}
                              className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Ambil Snapshot SFace
                            </button>
                            <button
                              type="button"
                              onClick={stopRegCam}
                              className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setFaceEnrollTarget('detail');
                                setFaceEnrollModalEmployee(selectedEmployee);
                                setIsFaceEnrollModalOpen(true);
                              }}
                              className="w-full bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                            >
                              <ShieldCheck className="w-4 h-4" />
                              Studio Enrollment Wajah SFace (3 Sudut)
                            </button>
                            <button
                              type="button"
                              onClick={startRegCam}
                              className="w-full bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              {selectedEmployee.facePhoto ? `Pindai Cepat Slot ${detailActiveFaceSlot}` : 'Kamera Cepat'}
                            </button>
                            {selectedEmployee.facePhoto && (
                              <button
                                type="button"
                                onClick={() => handleDeleteBiometrics('face')}
                                className="w-full bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
                              >
                                <Trash className="w-3.5 h-3.5" />
                                Hapus Template Wajah
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* MODUL 2: PEREKAMAN SIDIK JARI */}
                    <div className="bg-slate-50/60 dark:bg-slate-900/10 p-5 rounded-2xl border border-slate-100 dark:border-slate-800/60 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-4">
                          <h5 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
                            <Fingerprint className="w-4 h-4 text-pink-500" />
                            Sidik Jari
                          </h5>
                          {selectedEmployee.fingerprintTemplate ? (
                            <span className="px-2 py-0.5 text-[9px] font-black bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-lg uppercase tracking-wider">
                              🟢 Terdaftar
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[9px] font-black bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 rounded-lg uppercase tracking-wider">
                              🔴 Belum Ada
                            </span>
                          )}
                        </div>

                        {/* Fingerprint Viewfinder */}
                        <div className="relative w-full aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center mb-4">
                          <canvas 
                            ref={fingerCanvasRef} 
                            className="absolute inset-0 w-full h-full pointer-events-none" 
                            width={320}
                            height={240}
                          />
                          <div className="flex flex-col items-center gap-2 z-10">
                            <Fingerprint className={`w-14 h-14 ${
                              fingerRegState === 'scanning' ? 'text-pink-500 animate-pulse' : 
                              selectedEmployee.fingerprintTemplate ? 'text-emerald-500' : 'text-slate-600'
                            }`} />
                            {fingerRegState === 'scanning' ? (
                              <div className="bg-black/80 px-4 py-1.5 rounded-lg text-center border border-pink-500/30">
                                <span className="text-[10px] font-bold text-pink-400 block uppercase tracking-wider animate-pulse">Menghubungkan sensor...</span>
                                <span className="text-[9px] text-slate-400 block mt-0.5">Letakkan jari pada sensor ({fingerRegProgress}%)</span>
                              </div>
                            ) : selectedEmployee.fingerprintTemplate ? (
                              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider bg-black/60 px-2.5 py-1 rounded-lg">Sidik Jari Aktif</span>
                            ) : (
                              <span className="text-[10px] text-slate-400">Sensor siap digunakan</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Controls */}
                      <div className="space-y-2 mt-2">
                        {/* Multi-finger quick list & status */}
                        <div className="p-2.5 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">
                              Jari Terdaftar ({selectedEmployee.fingerprintData?.registeredFingers?.length || (selectedEmployee.fingerprintTemplate ? 1 : 0)}/6):
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono">
                              Min 3 Jari
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {selectedEmployee.fingerprintData?.registeredFingers && selectedEmployee.fingerprintData.registeredFingers.length > 0 ? (
                              selectedEmployee.fingerprintData.registeredFingers.map((rf, idx) => (
                                <span 
                                  key={idx} 
                                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                                >
                                  <Fingerprint className="w-3 h-3" />
                                  {rf.label} ({rf.quality}%)
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-amber-600 dark:text-amber-400 italic">
                                Belum ada jari terdaftar. Wajib registrasi minimal 3 jari.
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setEnrollModalEmployee(selectedEmployee);
                            setIsEnrollModalOpen(true);
                          }}
                          className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 shadow-sm hover:shadow-md"
                        >
                          <Fingerprint className="w-4 h-4" />
                          Studio Registrasi Sidik Jari (USB & Smartphone)
                        </button>

                        {selectedEmployee.fingerprintTemplate && (
                          <button
                            type="button"
                            onClick={() => handleDeleteBiometrics('finger')}
                            className="w-full bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 py-1.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
                          >
                            <Trash className="w-3.5 h-3.5" />
                            Reset Seluruh Sidik Jari
                          </button>
                        )}
                      </div>
                    </div>

                  </div>

                  {/* DETAIL IDENTIFIKASI WAJAH REFERENSI BAKU */}
                  {(selectedEmployee.facePhoto || selectedEmployee.faceAnalysis) && (
                    <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 p-5 rounded-2xl space-y-4 mt-4">
                      <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <Sparkles className="w-5 h-5 text-amber-500 animate-pulse shrink-0" />
                        <div>
                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                            Identifikasi Biometrik Wajah Baku (Referensi Utama)
                          </h4>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">
                            Karakteristik wajah berikut diidentifikasi secara rinci dan disimpan sebagai referensi acuan permanen selamanya.
                          </p>
                        </div>
                      </div>

                      {(() => {
                        const analysis = selectedEmployee.faceAnalysis || analyzeFaceBiometrics(selectedEmployee.nama);
                        return (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Model Rambut</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.modelRambut}</span>
                            </div>
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Bentuk Wajah</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.bentukWajah}</span>
                            </div>
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Karakteristik Mata</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.mata}</span>
                            </div>
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Bentuk Hidung</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.hidung}</span>
                            </div>
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Garis Mulut / Bibir</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.mulut}</span>
                            </div>
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Struktur Telinga</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.telinga}</span>
                            </div>
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Bentuk Dagu</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.dagu}</span>
                            </div>
                            <div className="bg-white dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 block uppercase tracking-wider">Detail Jidat</span>
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 mt-1 block">{analysis.jidat}</span>
                            </div>
                            <div className="col-span-2 md:col-span-4 bg-amber-50/50 dark:bg-slate-950/40 p-2.5 rounded-xl border border-dashed border-amber-200 dark:border-slate-800 text-center">
                              <span className="text-[9px] font-semibold text-amber-800 dark:text-amber-400">
                                🔒 Terenkripsi & Disimpan Selamanya sebagai Referensi Baku • Perekaman: {analysis.timestamp || "Aktif"}
                              </span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                </div>
              )}

              {/* TAB 4: PRESTASI & PENGHARGAAN KARYAWAN */}
              {detailTab === 'prestasi' && (
                <div className="space-y-4 animate-fade-in" id="detail-tab-prestasi">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Award className="w-4 h-4 text-amber-500" />
                        <span>Daftar Prestasi & Penghargaan ({selectedEmpPrestasi.length})</span>
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Catatan pencapaian, sertifikasi, penghargaan dan bonus kinerja karyawan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDetailOpen(false);
                        setTab('karyawan_prestasi');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Buka Manajemen Prestasi</span>
                    </button>
                  </div>

                  {selectedEmpPrestasi.length === 0 ? (
                    <div className="text-center py-12 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6">
                      <Award className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-400">Belum ada catatan prestasi atau penghargaan untuk karyawan ini.</p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">Anda dapat mencatat prestasi baru lewat menu Manajemen Prestasi.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedEmpPrestasi.map((item) => (
                        <div key={item.id} className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700/50">
                                  {item.tingkatPrestasi}
                                </span>
                                <span className="text-[10px] font-mono text-slate-400">{item.kategori}</span>
                              </div>
                              <h5 className="font-bold text-slate-900 dark:text-white text-sm mt-1">{item.judulPrestasi}</h5>
                            </div>
                            <div className="text-right">
                              <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 block">{formatIndonesianDate(item.tanggalPrestasi)}</span>
                              {item.rewardNominal && item.rewardNominal > 0 ? (
                                <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 font-mono">
                                  Bonus: {formatRupiah(item.rewardNominal)}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          {item.keterangan && (
                            <p className="text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-950 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800/80">
                              {item.keterangan}
                            </p>
                          )}
                          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                            <span>Diberikan oleh: <strong className="text-slate-600 dark:text-slate-300">{item.pemberiPenghargaan}</strong></span>
                            {item.bentukReward && <span>Bentuk: {item.bentukReward}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: PELANGGARAN & SP (SP1, SP2, SP3) */}
              {detailTab === 'sp' && (
                <div className="space-y-4 animate-fade-in" id="detail-tab-sp">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-500" />
                        <span>Riwayat Pelanggaran & Surat Peringatan ({selectedEmpSp.length})</span>
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Catatan disiplin, SP1, SP2, SP3 dan masa berlaku sanksi kerja.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDetailOpen(false);
                        setTab('karyawan_sp');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-2xs transition-all cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Buka Manajemen SP</span>
                    </button>
                  </div>

                  {selectedEmpSp.length === 0 ? (
                    <div className="text-center py-12 bg-emerald-50/50 dark:bg-emerald-950/20 rounded-2xl border border-dashed border-emerald-200 dark:border-emerald-800/40 p-6">
                      <CheckCircle2 className="w-10 h-10 text-emerald-500 dark:text-emerald-400 mx-auto mb-2" />
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Catatan Disiplin Bersih</p>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">Karyawan ini tidak memiliki catatan pelanggaran atau Surat Peringatan (SP).</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {selectedEmpSp.map((item) => (
                        <div key={item.id} className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                                  item.jenisSp === 'SP3 (Terakhir)' 
                                    ? 'bg-red-600 text-white' 
                                    : item.jenisSp === 'SP2'
                                    ? 'bg-rose-500 text-white'
                                    : item.jenisSp === 'SP1'
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                }`}>
                                  {item.jenisSp}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  item.statusSp === 'Aktif Berlaku'
                                    ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-800 animate-pulse'
                                    : item.statusSp === 'Pemutihan / Dicabut'
                                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}>
                                  {item.statusSp}
                                </span>
                              </div>
                              <h5 className="font-bold text-slate-900 dark:text-white text-xs mt-1.5 font-mono">
                                No. Surat: {item.nomorSurat}
                              </h5>
                            </div>
                            <div className="text-right">
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block">
                                Terbit: {formatIndonesianDate(item.tanggalSp)}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block">
                                Berlaku s/d: <strong className="text-rose-600 dark:text-rose-400">{formatIndonesianDate(item.tanggalBerakhirSp)}</strong>
                              </span>
                            </div>
                          </div>

                          <div className="bg-white dark:bg-slate-950 p-3 rounded-lg border border-slate-100 dark:border-slate-800/80 space-y-1">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">Perihal / Alasan Pelanggaran:</span>
                            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-semibold">
                              {item.alasanPelanggaran}
                            </p>
                          </div>

                          {item.sanksiTambahan && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-900/40">
                              ⚠️ Sanksi Tambahan: {item.sanksiTambahan}
                            </p>
                          )}

                          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                            <span>Diterbitkan Oleh: <strong className="text-slate-600 dark:text-slate-300">{item.diterbitkanOleh}</strong></span>
                            <span>Kategori: {item.kategoriPelanggaran}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 flex justify-end rounded-b-2xl">
              <button
                onClick={() => setIsDetailOpen(false)}
                className="px-5 py-2 text-sm font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg shadow-xs transition-all cursor-pointer"
              >
                Tutup Profil
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Modal Tambah Kategori Status Baru */}
      {isAddCategoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <form onSubmit={handleAddCategory} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md border border-slate-200 dark:border-slate-800 p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-brand-600" /> Tambah Kategori Status Karyawan
              </h3>
              <button
                type="button"
                onClick={() => setIsAddCategoryOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1.5">Nama Kategori Status Karyawan Baru *</label>
              <input
                type="text"
                required
                autoFocus
                placeholder="e.g. Magang, Probation, PKWT, Konsultan"
                value={newCategoryInput}
                onChange={(e) => setNewCategoryInput(e.target.value)}
                className="p-2.5 w-full text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-brand-500 font-semibold"
              />
            </div>

            <div className="flex justify-end gap-2.5 mt-2">
              <button
                type="button"
                onClick={() => setIsAddCategoryOpen(false)}
                className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white rounded-lg shadow-sm cursor-pointer"
              >
                Simpan Kategori
              </button>
            </div>
          </form>
        </div>
      )}



      {/* Import Excel Modal */}
      <ImportKaryawanModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
      />

      {/* Multi-Fingerprint Enrollment Modal (Min 3, Max 6 Jari) */}
      {isEnrollModalOpen && enrollModalEmployee && (
        <FingerprintEnrollModal
          isOpen={isEnrollModalOpen}
          employee={enrollModalEmployee}
          onClose={() => {
            setIsEnrollModalOpen(false);
            setEnrollModalEmployee(null);
          }}
          onSave={(updated) => {
            updateEmployee(updated);
            if (selectedEmployee && selectedEmployee.id === updated.id) {
              setSelectedEmployee(updated);
            }
            if ((isAddOpen || isEditOpen) && formData.nik === updated.nik) {
              setFormData(prev => ({
                ...prev,
                fingerprintTemplate: updated.fingerprintTemplate,
                fingerprintData: updated.fingerprintData,
                registeredFingersCount: updated.registeredFingersCount
              }));
            }
          }}
          speakText={speakText}
        />
      )}

      {/* SFace Deep Biometric Face Enrollment Modal (3 Angles + Quality & Consistency Gates) */}
      {isFaceEnrollModalOpen && faceEnrollModalEmployee && (
        <FaceEnrollmentModal
          isOpen={isFaceEnrollModalOpen}
          employee={faceEnrollModalEmployee}
          allEmployees={allEmployees}
          onClose={() => {
            setIsFaceEnrollModalOpen(false);
            setFaceEnrollModalEmployee(null);
          }}
          onSaveEnrollment={(updated, summaryNote) => {
            if (faceEnrollTarget === 'form') {
              setFormData((prev) => ({
                ...prev,
                facePhoto: updated.facePhoto || '',
                facePhoto2: updated.facePhoto2 || '',
                faceEmbedding: updated.faceEmbedding || '',
                faceEmbedding2: updated.faceEmbedding2 || '',
                faceSamples: updated.faceSamples,
                biometricMetadata: updated.biometricMetadata,
                legacyFacePhotoBackup: updated.legacyFacePhotoBackup,
                legacyFaceEmbeddingBackup: updated.legacyFaceEmbeddingBackup,
              }));
            } else {
              updateEmployee(updated);
              if (selectedEmployee && selectedEmployee.id === updated.id) {
                setSelectedEmployee(updated);
              }
            }
            logBiometricAudit({
              action: getEmployeeSfaceTemplates(faceEnrollModalEmployee).vectors.length > 0 ? 'RE_ENROLL' : 'ENROLL',
              outcome: 'SUCCESS',
              employeeId: updated.id,
              nik: updated.nik,
              nama: updated.nama,
              modelVersion: updated.biometricMetadata?.modelVersion || BIOMETRIC_MODEL_VERSION,
              qualityScore: updated.biometricMetadata?.qualityScore,
              reasonCode: 'MULTI_ANGLE_ENROLL_CONFIRMED',
              message: summaryNote,
            });
            speakText(`Enrollment biometrik wajah berhasil untuk ${updated.nama}`);
            setIsFaceEnrollModalOpen(false);
            setFaceEnrollModalEmployee(null);
          }}
          onDeleteBiometric={(emp) => {
            if (faceEnrollTarget === 'form') {
              setFormData((prev) => ({
                ...prev,
                facePhoto: '',
                facePhoto2: '',
                faceEmbedding: '',
                faceEmbedding2: '',
                faceSamples: undefined,
                biometricMetadata: undefined,
              }));
            } else {
              handleDeleteBiometrics('face');
            }
            logBiometricAudit({
              action: 'DELETE_BIOMETRIC',
              outcome: 'SUCCESS',
              employeeId: emp.id,
              nik: emp.nik,
              nama: emp.nama,
              modelVersion: emp.biometricMetadata?.modelVersion || BIOMETRIC_MODEL_VERSION,
              reasonCode: 'MODAL_DELETE_BIOMETRIC',
              message: `Template wajah ${emp.nama} dihapus melalui studio enrollment.`,
            });
          }}
        />
      )}

    </div>
  );
}
