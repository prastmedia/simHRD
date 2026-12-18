import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from './AppContext';
import { Employee, PayrollSummary, ThrPaymentRecord } from '../types';
import { 
  formatRupiah, 
  calculatePayrollForPeriod, 
  formatIndonesianDate, 
  isManagementOrDirector, 
  getCutoffDateRange,
  calculateMasaKerja,
  calculateAge
} from '../utils';
import { CurrencyInput } from './CurrencyInput';
import { 
  Printer, 
  Download, 
  Search, 
  Filter, 
  DollarSign, 
  Calendar, 
  Eye, 
  X, 
  CheckCircle2, 
  TrendingUp, 
  Wallet, 
  Clock, 
  Shield, 
  Award,
  Briefcase,
  Lock,
  Sparkles,
  CalendarRange,
  Users,
  Home,
  FileSpreadsheet,
  Gift,
  UserPlus,
  Edit,
  Trash2,
  Building2,
  CreditCard,
  MapPin,
  Save,
  Calculator,
  Check,
  Edit3,
  ArrowRightLeft,
  Sliders,
  BadgeCheck,
  AlertCircle,
  FolderTree
} from 'lucide-react';

export default function RekapPayrollManajemenView() {
  const { 
    employees: allEmployees, 
    addEmployee,
    updateEmployee,
    deleteEmployee,
    attendance, 
    currentPeriod, 
    payrollParameters, 
    companyProfile, 
    holidays, 
    workSchedule, 
    periodDeductions,
    departments,
    jabatans,
    groups,
    currentUser,
    speakText,
    manajemenSubTab,
    setManajemenSubTab,
    confirmDelete,
    prestasiRecords
  } = useApp();

  // Filter ONLY Staff Manajemen (confidential & separated from general modules)
  const managementEmployees = useMemo(() => {
    return allEmployees.filter(emp => isManagementOrDirector(emp.jabatan, emp));
  }, [allEmployees]);

  // Non-management employees (for optional transfer to Staff Manajemen)
  const regularEmployees = useMemo(() => {
    return allEmployees.filter(emp => !isManagementOrDirector(emp.jabatan, emp));
  }, [allEmployees]);

  // Shared toast feedback
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 4000);
  };

  // ============================================================================
  // 1. STATE FOR REKAP & SLIP GAJI + DASHBOARD
  // ============================================================================
  const [searchTerm, setSearchTerm] = useState('');
  const [jabatanFilter, setJabatanFilter] = useState('ALL');

  const cutoffStartDay = workSchedule?.periodeCutoff?.tanggalMulaiCutoff ?? 26;
  const cutoffEndDay = workSchedule?.periodeCutoff?.tanggalTutupBuku ?? 25;

  const initialDateRange = useMemo(() => {
    if (currentPeriod?.tanggalMulai && currentPeriod?.tanggalSelesai) {
      return { startDate: currentPeriod.tanggalMulai, endDate: currentPeriod.tanggalSelesai };
    }
    const range = getCutoffDateRange(2026, 6, cutoffStartDay, cutoffEndDay);
    return { startDate: range.startDate, endDate: range.endDate };
  }, [currentPeriod, cutoffStartDay, cutoffEndDay]);
  
  const [startDate, setStartDate] = useState(initialDateRange.startDate);
  const [endDate, setEndDate] = useState(initialDateRange.endDate);

  useEffect(() => {
    const range = getCutoffDateRange(2026, 6, cutoffStartDay, cutoffEndDay);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  }, [cutoffStartDay, cutoffEndDay]);

  const [periodMode, setPeriodMode] = useState<'daily' | 'weekly' | 'monthly' | 'custom'>('monthly');

  const applyPeriodPreset = (mode: 'daily' | 'weekly' | 'monthly' | 'custom') => {
    setPeriodMode(mode);
    if (mode === 'custom') return;

    let startStr = '';
    let endStr = '';

    if (mode === 'daily') {
      startStr = '2026-06-25';
      endStr = '2026-06-25';
    } else if (mode === 'weekly') {
      startStr = '2026-06-19';
      endStr = '2026-06-25';
    } else if (mode === 'monthly') {
      const range = getCutoffDateRange(2026, 6, cutoffStartDay, cutoffEndDay);
      startStr = range.startDate;
      endStr = range.endDate;
    }

    if (startStr && endStr) {
      setStartDate(startStr);
      setEndDate(endStr);
    }
  };

  const [selectedSummary, setSelectedSummary] = useState<PayrollSummary | null>(null);
  const [isSlipOpen, setIsSlipOpen] = useState(false);

  const summaries = useMemo(() => {
    const activeKey = endDate.substring(0, 7);
    return calculatePayrollForPeriod(
      managementEmployees, 
      attendance, 
      startDate, 
      endDate, 
      payrollParameters, 
      holidays,
      periodDeductions,
      activeKey,
      prestasiRecords
    );
  }, [managementEmployees, attendance, startDate, endDate, payrollParameters, holidays, periodDeductions, prestasiRecords]);

  const aggregates = useMemo(() => {
    let totalPokok = 0;
    let totalTunjangan = 0;
    let totalPotongan = 0;
    let totalBersih = 0;
    let totalLemburJam = 0;

    summaries.forEach(s => {
      totalPokok += s.gajiPokok;
      const lemburS = (s.jumlahJamLembur - (s.jumlahJamLemburLibur || 0)) * (payrollParameters.tarifLembur || 35000) + (s.jumlahJamLemburLibur || 0) * (payrollParameters.tarifLemburHariLibur ?? 50000);
      const bonusPrestasi = s.tambahanBonusPrestasi || 0;
      totalTunjangan += s.tunjanganKehadiran + s.tunjanganPrestasi + bonusPrestasi + s.tunjanganJabatan + s.tunjanganLain + (s.tunjanganSkill || 0) + (s.bonus || 0) + (s.bonusKhusus || 0) + lemburS;
      totalPotongan += s.totalPotongan;
      totalBersih += s.totalGajiBersih;
      totalLemburJam += s.jumlahJamLembur;
    });

    return {
      totalPokok,
      totalTunjangan,
      totalPotongan,
      totalBersih,
      totalLemburJam,
      totalKaryawan: summaries.length
    };
  }, [summaries, payrollParameters]);

  const uniqueJabatans = useMemo(() => {
    return Array.from(new Set(managementEmployees.map(emp => emp.jabatan)));
  }, [managementEmployees]);

  const filteredSummaries = useMemo(() => {
    return summaries.filter(s => {
      const matchesSearch = s.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            s.nik.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesJabatan = jabatanFilter === 'ALL' || s.jabatan === jabatanFilter;
      return matchesSearch && matchesJabatan;
    });
  }, [summaries, searchTerm, jabatanFilter]);

  // ============================================================================
  // 2. STATE FOR DATA INDUK STAFF MANAJEMEN
  // ============================================================================
  const [indukSearch, setIndukSearch] = useState('');
  const [indukDeptFilter, setIndukDeptFilter] = useState('ALL');
  const [indukJabatanFilter, setIndukJabatanFilter] = useState('ALL');
  const [indukStatusFilter, setIndukStatusFilter] = useState('ALL');

  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [isEditStaffOpen, setIsEditStaffOpen] = useState(false);
  const [isDetailStaffOpen, setIsDetailStaffOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [selectedTransferEmpId, setSelectedTransferEmpId] = useState('');
  const [selectedStaff, setSelectedStaff] = useState<Employee | null>(null);
  const [staffFormError, setStaffFormError] = useState('');

  const defaultStaffForm: Omit<Employee, 'id'> = {
    nik: '',
    noKtp: '',
    nama: '',
    departemen: 'Manajemen & Direksi',
    jabatan: 'Manager Operasional',
    grup: 'Grup Non-Shift (Office)',
    tanggalMasuk: new Date().toISOString().split('T')[0],
    masaKerja: '0 Tahun 0 Bulan',
    tempatLahir: 'Jakarta',
    tanggalLahir: '1985-01-01',
    usia: 41,
    alamatKtp: '',
    desa: '',
    kecamatan: '',
    kabupaten: '',
    namaBank: 'BCA',
    nomorRekening: '',
    statusPekerjaan: 'Staff Manajemen',
    statusKaryawan: 'Aktif',
    isStaffManajemen: true,
    tipeGajiPokok: 'Bulanan',
    gajiPokok: 12000000,
    tunjanganJabatan: 3500000,
    tunjanganKehadiran: 1000000,
    tunjanganPrestasi: 1500000,
    tunjanganSkill: 500000,
    tunjanganLain: 500000,
    bonus: 0,
    bonusKhusus: 0,
    potonganBpjsKetenagakerjaan: 240000,
    potonganBpjsKesehatan: 120000,
    potonganBpjsPensiun: 0,
    potonganKoperasi: 0,
    potonganToko: 0,
    potonganTerlambat: 0,
  };

  const [staffFormData, setStaffFormData] = useState<Omit<Employee, 'id'>>(defaultStaffForm);

  const filteredIndukStaff = useMemo(() => {
    return managementEmployees.filter(emp => {
      const matchesSearch =
        emp.nama.toLowerCase().includes(indukSearch.toLowerCase()) ||
        emp.nik.toLowerCase().includes(indukSearch.toLowerCase());
      const matchesDept = indukDeptFilter === 'ALL' || emp.departemen === indukDeptFilter;
      const matchesJabatan = indukJabatanFilter === 'ALL' || emp.jabatan === indukJabatanFilter;
      const matchesStatus = indukStatusFilter === 'ALL' || emp.statusPekerjaan === indukStatusFilter;
      return matchesSearch && matchesDept && matchesJabatan && matchesStatus;
    });
  }, [managementEmployees, indukSearch, indukDeptFilter, indukJabatanFilter, indukStatusFilter]);

  const handleOpenAddStaff = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    setStaffFormData({
      ...defaultStaffForm,
      nik: `MGT${String(managementEmployees.length + 1).padStart(3, '0')}`,
      tanggalMasuk: todayStr,
      masaKerja: calculateMasaKerja(todayStr),
      isStaffManajemen: true,
    });
    setStaffFormError('');
    setIsAddStaffOpen(true);
  };

  const handleOpenEditStaff = (emp: Employee) => {
    setSelectedStaff(emp);
    setStaffFormData({
      ...emp,
      isStaffManajemen: true,
    });
    setStaffFormError('');
    setIsEditStaffOpen(true);
  };

  const handleOpenDetailStaff = (emp: Employee) => {
    setSelectedStaff(emp);
    setIsDetailStaffOpen(true);
  };

  const handleSaveNewStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffFormData.nik.trim() || !staffFormData.nama.trim() || !staffFormData.jabatan.trim()) {
      setStaffFormError('NIK, Nama Lengkap, dan Jabatan wajib diisi!');
      return;
    }
    const exists = allEmployees.some(emp => emp.nik.toLowerCase() === staffFormData.nik.trim().toLowerCase());
    if (exists) {
      setStaffFormError('NIK tersebut sudah digunakan oleh karyawan lain!');
      return;
    }
    addEmployee({
      ...staffFormData,
      isStaffManajemen: true,
      masaKerja: calculateMasaKerja(staffFormData.tanggalMasuk),
      usia: calculateAge(staffFormData.tanggalLahir),
    });
    setIsAddStaffOpen(false);
    speakText('Data Induk Staff Manajemen baru berhasil ditambahkan');
    showToast(`Staff Manajemen "${staffFormData.nama}" berhasil ditambahkan.`);
  };

  const handleSaveEditStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    if (!staffFormData.nik.trim() || !staffFormData.nama.trim() || !staffFormData.jabatan.trim()) {
      setStaffFormError('NIK, Nama Lengkap, dan Jabatan wajib diisi!');
      return;
    }
    updateEmployee({
      ...staffFormData,
      id: selectedStaff.id,
      isStaffManajemen: true,
      masaKerja: calculateMasaKerja(staffFormData.tanggalMasuk),
      usia: calculateAge(staffFormData.tanggalLahir),
    });
    setIsEditStaffOpen(false);
    speakText('Perubahan Data Induk Staff Manajemen berhasil disimpan');
    showToast(`Data Staff Manajemen "${staffFormData.nama}" berhasil diperbarui.`);
  };

  const handleTransferToManagement = (e: React.FormEvent) => {
    e.preventDefault();
    const target = allEmployees.find(emp => emp.id === selectedTransferEmpId);
    if (!target) return;
    updateEmployee({
      ...target,
      isStaffManajemen: true,
      statusPekerjaan: 'Staff Manajemen',
    });
    setIsTransferModalOpen(false);
    setSelectedTransferEmpId('');
    speakText(`${target.nama} dipindahkan ke kategori Staff Manajemen`);
    showToast(`${target.nama} kini dikelola secara khusus di Payroll Staff Manajemen.`);
  };

  const handleReturnToRegular = (emp: Employee) => {
    updateEmployee({
      ...emp,
      isStaffManajemen: false,
      statusPekerjaan: emp.statusPekerjaan === 'Staff Manajemen' ? 'Tetap' : emp.statusPekerjaan,
      departemen: emp.departemen === 'Manajemen & Direksi' ? (departments[0] || 'Operasional') : emp.departemen,
    });
    setIsDetailStaffOpen(false);
    showToast(`${emp.nama} dikembalikan ke Data Induk Karyawan Umum.`);
  };

  const handleExportIndukExcel = () => {
    if (filteredIndukStaff.length === 0) return;
    const rows = filteredIndukStaff.map((emp, idx) => ({
      'No': idx + 1,
      'NIK': emp.nik,
      'No. KTP': emp.noKtp || '-',
      'Nama Staff Manajemen': emp.nama,
      'Departemen': emp.departemen || 'Manajemen & Direksi',
      'Jabatan': emp.jabatan,
      'Status Pekerjaan': emp.statusPekerjaan || 'Staff Manajemen',
      'Tanggal Masuk': emp.tanggalMasuk,
      'Masa Kerja': calculateMasaKerja(emp.tanggalMasuk),
      'Tempat, Tgl Lahir': `${emp.tempatLahir || '-'}, ${emp.tanggalLahir || '-'}`,
      'Bank': emp.namaBank || 'BCA',
      'No. Rekening': emp.nomorRekening || '-',
      'Gaji Pokok (Rp)': emp.gajiPokok || 0,
      'Tunjangan Jabatan (Rp)': emp.tunjanganJabatan || 0,
      'Tunjangan Kehadiran (Rp)': emp.tunjanganKehadiran || 0,
      'Tunjangan Prestasi (Rp)': emp.tunjanganPrestasi || 0,
      'Tunjangan Skill (Rp)': emp.tunjanganSkill || 0,
      'Tunjangan Lain (Rp)': emp.tunjanganLain || 0,
      'BPJS Ketenagakerjaan (Rp)': emp.potonganBpjsKetenagakerjaan || 0,
      'BPJS Kesehatan (Rp)': emp.potonganBpjsKesehatan || 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Induk Staff Manajemen');
    XLSX.writeFile(wb, `Data_Induk_Staff_Manajemen_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast(`Berhasil export ${rows.length} Data Induk Staff Manajemen ke Excel.`);
  };

  // ============================================================================
  // 3. STATE FOR PEMBAYARAN THR STAFF MANAJEMEN
  // ============================================================================
  const [thrPeriode, setThrPeriode] = useState('THR Idul Fitri 2026 (Staff Manajemen)');
  const [thrCutOffDate, setThrCutOffDate] = useState('2026-03-20');
  const [thrAcuanMode, setThrAcuanMode] = useState<'Gaji Pokok' | 'Gaji Pokok + Tunj. Jabatan'>('Gaji Pokok + Tunj. Jabatan');
  const [thrSearch, setThrSearch] = useState('');
  const [thrStatusFilter, setThrStatusFilter] = useState<'Semua' | 'Full' | 'Prorata' | 'Lunas' | 'Belum'>('Semua');
  const [thrPaymentStatuses, setThrPaymentStatuses] = useState<Record<string, 'Lunas' | 'Diproses' | 'Belum Dibayar'>>({});
  const [thrCustomBonuses, setThrCustomBonuses] = useState<Record<string, number>>({});
  const [thrCustomNotes, setThrCustomNotes] = useState<Record<string, string>>({});
  const [selectedThrSlip, setSelectedThrSlip] = useState<ThrPaymentRecord | null>(null);
  const [editingThrRec, setEditingThrRec] = useState<ThrPaymentRecord | null>(null);
  const [tempThrBonus, setTempThrBonus] = useState(0);
  const [tempThrNote, setTempThrNote] = useState('');

  const calculateMasaKerjaDays = (tanggalMasukStr: string, targetCutOffStr: string) => {
    if (!tanggalMasukStr) return 0;
    const joinDate = new Date(tanggalMasukStr);
    const cutOff = new Date(targetCutOffStr);
    if (isNaN(joinDate.getTime()) || isNaN(cutOff.getTime())) return 0;
    const diffTime = cutOff.getTime() - joinDate.getTime();
    return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
  };

  const formatMasaKerjaText = (totalHari: number) => {
    if (totalHari <= 0) return '0 Hari (Baru Masuk)';
    const years = Math.floor(totalHari / 365);
    const remainingDays = totalHari % 365;
    const months = Math.floor(remainingDays / 30);
    const days = remainingDays % 30;
    const parts: string[] = [];
    if (years > 0) parts.push(`${years} Thn`);
    if (months > 0) parts.push(`${months} Bln`);
    if (years === 0 && months === 0) parts.push(`${days} Hari`);
    return `${totalHari} Hari (${parts.join(' ')})`;
  };

  const thrRecords = useMemo<ThrPaymentRecord[]>(() => {
    return managementEmployees.map(emp => {
      const masaKerjaHari = calculateMasaKerjaDays(emp.tanggalMasuk, thrCutOffDate);
      const isFullOneYear = masaKerjaHari >= 365;
      const masaKerjaFormatted = formatMasaKerjaText(masaKerjaHari);

      const basisGajiNominal =
        thrAcuanMode === 'Gaji Pokok + Tunj. Jabatan'
          ? (emp.gajiPokok || 0) + (emp.tunjanganJabatan || 0)
          : (emp.gajiPokok || 0);

      let nominalThr = 0;
      let rumusDeskripsi = '';

      if (isFullOneYear) {
        nominalThr = basisGajiNominal;
        rumusDeskripsi = `100% Full (${thrAcuanMode})`;
      } else {
        nominalThr = Math.round((masaKerjaHari / 365) * basisGajiNominal);
        rumusDeskripsi = `Prorata (${masaKerjaHari}/365 Hari) × ${formatRupiah(basisGajiNominal)}`;
      }

      const bonusTambahan = thrCustomBonuses[emp.id] || 0;
      const totalDiterima = nominalThr + bonusTambahan;
      const statusPembayaran = thrPaymentStatuses[emp.id] || 'Belum Dibayar';
      const catatan = thrCustomNotes[emp.id] || '';

      return {
        id: emp.id,
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        statusPekerjaan: emp.statusPekerjaan,
        tanggalMasuk: emp.tanggalMasuk,
        masaKerjaHari,
        masaKerjaFormatted,
        isFullOneYear,
        acuanGaji: 'Gaji Pokok',
        basisGajiNominal,
        rumusDeskripsi,
        nominalThr,
        bonusTambahan,
        totalDiterima,
        periodeHariRaya: thrPeriode,
        tanggalPembayaran: thrCutOffDate,
        statusPembayaran,
        catatan
      };
    });
  }, [managementEmployees, thrCutOffDate, thrAcuanMode, thrPeriode, thrPaymentStatuses, thrCustomBonuses, thrCustomNotes]);

  const filteredThrRecords = useMemo(() => {
    return thrRecords.filter(rec => {
      const matchSearch =
        rec.nama.toLowerCase().includes(thrSearch.toLowerCase()) ||
        rec.nik.toLowerCase().includes(thrSearch.toLowerCase()) ||
        rec.jabatan.toLowerCase().includes(thrSearch.toLowerCase());
      if (!matchSearch) return false;
      if (thrStatusFilter === 'Full' && !rec.isFullOneYear) return false;
      if (thrStatusFilter === 'Prorata' && rec.isFullOneYear) return false;
      if (thrStatusFilter === 'Lunas' && rec.statusPembayaran !== 'Lunas') return false;
      if (thrStatusFilter === 'Belum' && rec.statusPembayaran === 'Lunas') return false;
      return true;
    });
  }, [thrRecords, thrSearch, thrStatusFilter]);

  const totalThrAnggaran = useMemo(() => thrRecords.reduce((sum, r) => sum + r.totalDiterima, 0), [thrRecords]);

  const handleMarkAllThrLunas = () => {
    const next: Record<string, 'Lunas' | 'Diproses' | 'Belum Dibayar'> = {};
    managementEmployees.forEach(emp => {
      next[emp.id] = 'Lunas';
    });
    setThrPaymentStatuses(next);
    speakText('Seluruh THR Staff Manajemen ditandai Lunas');
    showToast('Seluruh pembayaran THR Staff Manajemen telah ditandai Lunas.');
  };

  // ============================================================================
  // 4. STATE FOR PENGATURAN GAJI STAFF MANAJEMEN
  // ============================================================================
  const [selectedConfigEmpId, setSelectedConfigEmpId] = useState<string>('');
  const [configSearch, setConfigSearch] = useState('');

  useEffect(() => {
    if (managementEmployees.length > 0 && (!selectedConfigEmpId || !managementEmployees.some(e => e.id === selectedConfigEmpId))) {
      setSelectedConfigEmpId(managementEmployees[0].id);
    }
  }, [managementEmployees, selectedConfigEmpId]);

  const selectedConfigEmployee = useMemo(() => {
    return managementEmployees.find(e => e.id === selectedConfigEmpId) || managementEmployees[0] || null;
  }, [managementEmployees, selectedConfigEmpId]);

  const [salaryConfigForm, setSalaryConfigForm] = useState({
    tipeGajiPokok: 'Bulanan' as 'Bulanan' | 'Harian' | 'Borongan',
    gajiPokok: 0,
    tunjanganJabatan: 0,
    tunjanganKehadiran: 0,
    tunjanganPrestasi: 0,
    tunjanganSkill: 0,
    tunjanganLain: 0,
    uangMakanHarian: 0,
    tunjanganTransportHarian: 0,
    tunjanganKomunikasi: 0,
    tunjanganKesehatan: 0,
    bonus: 0,
    bonusKhusus: 0,
    potonganBpjsKetenagakerjaan: 0,
    potonganBpjsKesehatan: 0,
    potonganBpjsPensiun: 0,
    potonganKoperasi: 0,
    potonganToko: 0,
    potonganTerlambat: 0,
    namaBank: 'BCA',
    nomorRekening: '',
  });

  useEffect(() => {
    if (selectedConfigEmployee) {
      setSalaryConfigForm({
        tipeGajiPokok: selectedConfigEmployee.tipeGajiPokok || 'Bulanan',
        gajiPokok: selectedConfigEmployee.gajiPokok || 0,
        tunjanganJabatan: selectedConfigEmployee.tunjanganJabatan || 0,
        tunjanganKehadiran: selectedConfigEmployee.tunjanganKehadiran || 0,
        tunjanganPrestasi: selectedConfigEmployee.tunjanganPrestasi || 0,
        tunjanganSkill: selectedConfigEmployee.tunjanganSkill || 0,
        tunjanganLain: selectedConfigEmployee.tunjanganLain || 0,
        uangMakanHarian: selectedConfigEmployee.uangMakanHarian || 0,
        tunjanganTransportHarian: selectedConfigEmployee.tunjanganTransportHarian || 0,
        tunjanganKomunikasi: selectedConfigEmployee.tunjanganKomunikasi || 0,
        tunjanganKesehatan: selectedConfigEmployee.tunjanganKesehatan || 0,
        bonus: selectedConfigEmployee.bonus || 0,
        bonusKhusus: selectedConfigEmployee.bonusKhusus || 0,
        potonganBpjsKetenagakerjaan: selectedConfigEmployee.potonganBpjsKetenagakerjaan || 0,
        potonganBpjsKesehatan: selectedConfigEmployee.potonganBpjsKesehatan || 0,
        potonganBpjsPensiun: selectedConfigEmployee.potonganBpjsPensiun || 0,
        potonganKoperasi: selectedConfigEmployee.potonganKoperasi || 0,
        potonganToko: selectedConfigEmployee.potonganToko || 0,
        potonganTerlambat: selectedConfigEmployee.potonganTerlambat || 0,
        namaBank: selectedConfigEmployee.namaBank || 'BCA',
        nomorRekening: selectedConfigEmployee.nomorRekening || '',
      });
    }
  }, [selectedConfigEmployee]);

  const handleAutoCalcBpjsForStaff = () => {
    const gp = salaryConfigForm.gajiPokok || 0;
    const bpjsTk = Math.round(gp * 0.03); // 2% JHT + 1% JP
    const bpjsKes = Math.round(gp * 0.01); // 1% Kes
    setSalaryConfigForm(prev => ({
      ...prev,
      potonganBpjsKetenagakerjaan: bpjsTk,
      potonganBpjsKesehatan: bpjsKes,
    }));
    showToast('Potongan BPJS Ketenagakerjaan & Kesehatan dihitung otomatis dari Gaji Pokok.');
  };

  const handleSaveSalaryConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConfigEmployee) return;
    updateEmployee({
      ...selectedConfigEmployee,
      ...salaryConfigForm,
    });
    speakText(`Pengaturan gaji ${selectedConfigEmployee.nama} berhasil disimpan`);
    showToast(`Pengaturan gaji Staff Manajemen "${selectedConfigEmployee.nama}" berhasil disimpan.`);
  };

  // ============================================================================
  // SHARED HANDLERS (SLIP GAJI & EXPORT CSV)
  // ============================================================================
  const openSlipModal = (summary: PayrollSummary) => {
    setSelectedSummary(summary);
    setIsSlipOpen(true);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadCSV = () => {
    const headers = [
      'NIK', 'Nama Staff Manajemen', 'Jabatan', 'Hadir', 'Terlambat', 'Izin/Sakit', 'Alpha', 'Lembur (Jam)',
      'Gaji Pokok', 'Tunjangan Kehadiran', 'Tunjangan Prestasi', 'Tunjangan Jabatan', 'Tunjangan Lain', 'Tunjangan Skill', 'Bonus', 'Upah Lembur',
      'Potongan Koperasi', 'Potongan Toko', 'Potongan Absensi', 'Potongan Terlambat', 'BPJS Ketenagakerjaan', 'BPJS Kesehatan', 'Total Potongan', 'Gaji Bersih (THP)'
    ];

    const rows = filteredSummaries.map(s => {
      const lemburBiasaJam = s.jumlahJamLembur - (s.jumlahJamLemburLibur || 0);
      const lemburLiburJam = s.jumlahJamLemburLibur || 0;
      const upahLembur = (lemburBiasaJam * (payrollParameters.tarifLembur || 35000)) + (lemburLiburJam * (payrollParameters.tarifLemburHariLibur ?? 50000));
      return [
        s.nik,
        `"${s.nama}"`,
        `"${s.jabatan}"`,
        s.hadir,
        s.terlambatCount,
        s.ijin + s.sakit,
        s.alpha,
        s.jumlahJamLembur,
        s.gajiPokok,
        s.tunjanganKehadiran,
        s.tunjanganPrestasi,
        s.tunjanganJabatan,
        s.tunjanganLain,
        s.tunjanganSkill || 0,
        (s.bonus || 0) + (s.bonusKhusus || 0),
        upahLembur,
        s.potonganKoperasi || 0,
        s.potonganToko || 0,
        0,
        s.potonganTerlambat,
        s.potonganBpjsKetenagakerjaan || 0,
        s.potonganBpjsKesehatan || 0,
        s.totalPotongan,
        s.totalGajiBersih
      ].join(',');
    });

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Rekap_Gaji_Staff_Manajemen_${startDate}_sd_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6" id="rekap-payroll-manajemen-root">
      
      {/* Confidential Banner & Module Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-2xl p-5 border border-indigo-500/30 shadow-lg text-white print:hidden">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                <Lock className="w-3 h-3 text-indigo-400" />
                Modul Rahasia & Terpisah • Khusus Staff Manajemen
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <Shield className="w-3 h-3" />
                {managementEmployees.length} Staff Manajemen Terdaftar
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white uppercase flex items-center gap-2.5">
              <Shield className="w-6 h-6 text-indigo-400 shrink-0" />
              Payroll Staff Manajemen
            </h1>
            <p className="text-xs text-indigo-200/80 font-medium mt-1">
              Pengelolaan terpusat & rahasia untuk Data Induk, Dashboard Eksekutif, Rekap & Slip Gaji, Pembayaran THR, serta Pengaturan Gaji khusus Staff Manajemen.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {manajemenSubTab === 'data_induk' && (
              <>
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(true)}
                  className="inline-flex items-center gap-1.5 bg-indigo-800/80 hover:bg-indigo-700 text-indigo-100 border border-indigo-500/40 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  <ArrowRightLeft className="w-4 h-4 text-indigo-300" />
                  Tarik dari Karyawan Umum
                </button>
                <button
                  type="button"
                  onClick={handleExportIndukExcel}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export Excel ({filteredIndukStaff.length})
                </button>
                <button
                  type="button"
                  onClick={handleOpenAddStaff}
                  className="inline-flex items-center gap-1.5 bg-indigo-500 hover:bg-indigo-600 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Tambah Staff Manajemen
                </button>
              </>
            )}

            {(manajemenSubTab === 'rekap_slip' || manajemenSubTab === 'dashboard') && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadCSV}
                  className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Unduh CSV Rekap
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Cetak Laporan
                </button>
              </>
            )}
          </div>
        </div>

        {/* Sub-Menu Navigation Tabs inside Module */}
        <div className="mt-5 pt-4 border-t border-indigo-500/20 flex flex-wrap items-center gap-2" id="manajemen-submenu-tabs">
          <button
            type="button"
            onClick={() => setManajemenSubTab('data_induk')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
              manajemenSubTab === 'data_induk'
                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/70'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Data Induk Staff Manajemen</span>
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-black/30 font-mono">
              {managementEmployees.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setManajemenSubTab('dashboard')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
              manajemenSubTab === 'dashboard'
                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/70'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => setManajemenSubTab('rekap_slip')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
              manajemenSubTab === 'rekap_slip'
                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/70'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Rekap & Slip Gaji</span>
          </button>

          <button
            type="button"
            onClick={() => setManajemenSubTab('thr')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
              manajemenSubTab === 'thr'
                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/70'
            }`}
          >
            <Gift className="w-4 h-4" />
            <span>Pembayaran THR</span>
          </button>

          <button
            type="button"
            onClick={() => setManajemenSubTab('pengaturan_gaji')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
              manajemenSubTab === 'pengaturan_gaji'
                ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                : 'bg-slate-800/70 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/70'
            }`}
          >
            <DollarSign className="w-4 h-4" />
            <span>Pengaturan Gaji</span>
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between shadow-sm print:hidden">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </div>
          <button type="button" onClick={() => setToastMsg(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ========================================================================== */}
      {/* SUB-MENU 1: DATA INDUK STAFF MANAJEMEN                                     */}
      {/* ========================================================================== */}
      {manajemenSubTab === 'data_induk' && (
        <div className="space-y-4">
          {/* Compact Search (20 chars) & Filters */}
          <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs flex flex-wrap items-center gap-2 justify-between">
            <div className="relative w-full sm:w-auto shrink-0">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                size={20}
                maxLength={20}
                placeholder="Cari NIK / Nama..."
                value={indukSearch}
                onChange={(e) => setIndukSearch(e.target.value)}
                className="w-full sm:w-[21ch] pl-8 pr-6 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white font-medium"
              />
              {indukSearch && (
                <button
                  type="button"
                  onClick={() => setIndukSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
              <div className="flex items-center gap-1.5">
                <FolderTree className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={indukDeptFilter}
                  onChange={(e) => setIndukDeptFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">Semua Departemen</option>
                  {Array.from(new Set([...departments, 'Manajemen & Direksi'])).map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={indukJabatanFilter}
                  onChange={(e) => setIndukJabatanFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">Semua Jabatan Manajemen</option>
                  {uniqueJabatans.map(j => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Table Data Induk Staff Manajemen */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-700/80 flex items-center justify-between bg-slate-50/60 dark:bg-slate-800/60">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                  Daftar Data Induk Staff Manajemen (Rahasia & Terpisah dari Karyawan Umum)
                </h2>
              </div>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                Menampilkan {filteredIndukStaff.length} Staff Manajemen
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/90 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-3">NIK</th>
                    <th className="py-3 px-3">Nama Staff Manajemen</th>
                    <th className="py-3 px-3">Departemen & Jabatan</th>
                    <th className="py-3 px-3">Masa Kerja</th>
                    <th className="py-3 px-3">Bank & Rekening</th>
                    <th className="py-3 px-3 text-right">Gaji Pokok</th>
                    <th className="py-3 px-3 text-right">Tunj. Jabatan & Lain</th>
                    <th className="py-3 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
                  {filteredIndukStaff.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        Belum ada data Staff Manajemen yang sesuai filter. Klik <strong>Tambah Staff Manajemen</strong> untuk menambahkan.
                      </td>
                    </tr>
                  ) : (
                    filteredIndukStaff.map(emp => {
                      const totalTunj =
                        (emp.tunjanganJabatan || 0) +
                        (emp.tunjanganKehadiran || 0) +
                        (emp.tunjanganPrestasi || 0) +
                        (emp.tunjanganSkill || 0) +
                        (emp.tunjanganLain || 0);
                      return (
                        <tr key={emp.id} className="hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 transition-colors">
                          <td className="py-3 px-3 font-mono font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            {emp.nik}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-900 dark:text-white">{emp.nama}</div>
                            <div className="text-[10px] text-slate-400 font-mono">KTP: {emp.noKtp || '-'}</div>
                          </td>
                          <td className="py-3 px-3">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              <Award className="w-3 h-3" />
                              {emp.jabatan}
                            </span>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {emp.departemen || 'Manajemen & Direksi'}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-700 dark:text-slate-300">
                              {calculateMasaKerja(emp.tanggalMasuk)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Masuk: {formatIndonesianDate(emp.tanggalMasuk)}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-slate-700 dark:text-slate-200">{emp.namaBank || 'BCA'}</div>
                            <div className="text-[10px] font-mono text-slate-500">{emp.nomorRekening || '-'}</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {formatRupiah(emp.gajiPokok)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            +{formatRupiah(totalTunj)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenDetailStaff(emp)}
                                className="p-1.5 text-slate-600 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-colors cursor-pointer"
                                title="Lihat Detail Lengkap Staff Manajemen"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEditStaff(emp)}
                                className="p-1.5 text-slate-600 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/30 rounded-lg transition-colors cursor-pointer"
                                title="Edit Data Induk Staff Manajemen"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedConfigEmpId(emp.id);
                                  setManajemenSubTab('pengaturan_gaji');
                                }}
                                className="p-1.5 text-slate-600 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg transition-colors cursor-pointer"
                                title="Atur Komponen Gaji Staff Manajemen"
                              >
                                <DollarSign className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  confirmDelete({
                                    title: 'Hapus Data Staff Manajemen',
                                    itemName: `${emp.nama} (NIK: ${emp.nik})`,
                                    message: `Apakah Anda yakin ingin menghapus data staff manajemen "${emp.nama}"? Data karyawan ini akan dihapus secara permanen dari database.`,
                                    confirmButtonText: 'Hapus Staff Manajemen',
                                    onConfirm: () => {
                                      deleteEmployee(emp.id);
                                      speakText(`Data ${emp.nama} telah dihapus`);
                                      showToast(`Data Staff Manajemen "${emp.nama}" berhasil dihapus.`);
                                    }
                                  });
                                }}
                                className="p-1.5 text-slate-600 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors cursor-pointer"
                                title="Hapus Data Staff Manajemen"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* SUB-MENU 2: DASHBOARD STAFF MANAJEMEN                                      */}
      {/* ========================================================================== */}
      {manajemenSubTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Executive Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Total Staff Manajemen</span>
                <div className="p-2.5 bg-indigo-50 dark:bg-indigo-900/30 rounded-xl text-indigo-600 dark:text-indigo-400">
                  <Shield className="w-5 h-5" />
                </div>
              </div>
              <p className="text-2xl font-black text-slate-900 dark:text-white font-mono">
                {managementEmployees.length} <span className="text-xs font-bold text-slate-400">Pejabat / Staff</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Data rahasia terpisah dari karyawan umum
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Total Gaji Pokok + Tunjangan</span>
                <div className="p-2.5 bg-blue-50 dark:bg-blue-900/30 rounded-xl text-blue-600 dark:text-blue-400">
                  <TrendingUp className="w-5 h-5" />
                </div>
              </div>
              <p className="text-xl font-black text-slate-900 dark:text-white font-mono">
                {formatRupiah(aggregates.totalPokok + aggregates.totalTunjangan)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Gaji Pokok: {formatRupiah(aggregates.totalPokok)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Total THP Bulanan</span>
                <div className="p-2.5 bg-emerald-50 dark:bg-emerald-900/30 rounded-xl text-emerald-600 dark:text-emerald-400">
                  <Wallet className="w-5 h-5" />
                </div>
              </div>
              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
                {formatRupiah(aggregates.totalBersih)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Potongan & BPJS: -{formatRupiah(aggregates.totalPotongan)}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-black text-slate-400 uppercase tracking-wider">Anggaran THR Manajemen</span>
                <div className="p-2.5 bg-amber-50 dark:bg-amber-900/30 rounded-xl text-amber-600 dark:text-amber-400">
                  <Gift className="w-5 h-5" />
                </div>
              </div>
              <p className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono">
                {formatRupiah(totalThrAnggaran)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                {thrRecords.filter(r => r.statusPembayaran === 'Lunas').length} dari {thrRecords.length} Lunas
              </p>
            </div>
          </div>

          {/* Distribusi Kompensasi & Daftar Cepat Staff Manajemen */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <Award className="w-4 h-4 text-indigo-500" />
                    Ringkasan Kompensasi & Kehadiran Staff Manajemen
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Periode Aktif: {formatIndonesianDate(startDate)} — {formatIndonesianDate(endDate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setManajemenSubTab('rekap_slip')}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  Buka Rekap & Slip Gaji →
                </button>
              </div>

              <div className="space-y-3">
                {summaries.map((s, idx) => {
                  const pct = aggregates.totalBersih > 0 ? Math.round((s.totalGajiBersih / aggregates.totalBersih) * 100) : 0;
                  return (
                    <div key={`${s.nik}-${idx}`} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-400">{s.nik}</span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{s.nama}</span>
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                            {s.jabatan}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                          <span>Hadir: <strong>{s.hadir} hr</strong></span>
                          <span>Gaji Pokok: <strong>{formatRupiah(s.gajiPokok)}</strong></span>
                          <span>Tunjangan Jabatan: <strong>{formatRupiah(s.tunjanganJabatan)}</strong></span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-center">
                        <div className="text-right">
                          <div className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400">
                            {formatRupiah(s.totalGajiBersih)}
                          </div>
                          <div className="text-[10px] text-slate-400">{pct}% dari total THP Manajemen</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openSlipModal(s)}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                        >
                          Slip
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Quick Navigation Panel */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-xs space-y-4">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-500" />
                Kendali Privasi & Sub-Modul
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Seluruh karyawan yang masuk dalam kategori <strong>Staff Manajemen</strong> dipisahkan dari modul Data Induk Karyawan umum, Pengaturan Gaji umum, Rekap Gaji umum, dan THR umum agar kerahasiaan kompensasi terjaga.
              </p>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setManajemenSubTab('data_induk')}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 flex items-center justify-between text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <Users className="w-5 h-5 text-indigo-500" />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600">Data Induk Staff Manajemen</div>
                      <div className="text-[10px] text-slate-500">Kelola biodata, kontrak, & rekening</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-indigo-600">{managementEmployees.length}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setManajemenSubTab('rekap_slip')}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 flex items-center justify-between text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600">Rekap & Slip Gaji</div>
                      <div className="text-[10px] text-slate-500">Perhitungan THP & cetak slip eksekutif</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-600">Aktif</span>
                </button>

                <button
                  type="button"
                  onClick={() => setManajemenSubTab('thr')}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 flex items-center justify-between text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <Gift className="w-5 h-5 text-amber-500" />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600">Pembayaran THR Manajemen</div>
                      <div className="text-[10px] text-slate-500">Perhitungan THR & insentif hari raya</div>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-amber-600">THR</span>
                </button>

                <button
                  type="button"
                  onClick={() => setManajemenSubTab('pengaturan_gaji')}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-indigo-500 flex items-center justify-between text-left transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <DollarSign className="w-5 h-5 text-blue-500" />
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-600">Pengaturan Gaji Manajemen</div>
                      <div className="text-[10px] text-slate-500">Atur gaji pokok, tunjangan & BPJS</div>
                    </div>
                  </div>
                  <Sliders className="w-4 h-4 text-slate-400" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* SUB-MENU 3: REKAP & SLIP GAJI STAFF MANAJEMEN                              */}
      {/* ========================================================================== */}
      {manajemenSubTab === 'rekap_slip' && (
        <div className="space-y-5">
          {/* Period Filter & Search Bar */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs space-y-4 print:hidden">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700/60 pb-4">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <CalendarRange className="w-4 h-4 text-indigo-500" />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Mode Periode Rekap Gaji Staff Manajemen:</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPeriodPreset('daily')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      periodMode === 'daily'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    Harian
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPeriodPreset('weekly')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      periodMode === 'weekly'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    Mingguan
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPeriodPreset('monthly')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      periodMode === 'monthly'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    Bulanan (Tgl {cutoffStartDay} - {cutoffEndDay})
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPeriodPreset('custom')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      periodMode === 'custom'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    Kustom Tanggal
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Dari Tanggal</label>
                  <input 
                    type="date" 
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPeriodMode('custom');
                    }}
                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Sampai Tanggal</label>
                  <input 
                    type="date" 
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPeriodMode('custom');
                    }}
                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-auto">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  size={20}
                  maxLength={20}
                  placeholder="Cari NIK / Nama..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full sm:w-[21ch] pl-8 pr-6 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 text-slate-900 dark:text-white font-medium"
                />
              </div>

              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  value={jabatanFilter}
                  onChange={(e) => setJabatanFilter(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  <option value="ALL">Semua Jabatan Staff Manajemen</option>
                  {uniqueJabatans.map(jab => (
                    <option key={jab} value={jab}>{jab}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Payroll Table */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Staff Manajemen</th>
                    <th className="py-3.5 px-4">Jabatan</th>
                    <th className="py-3.5 px-4 text-center">Kehadiran</th>
                    <th className="py-3.5 px-4 text-right">Gaji Pokok</th>
                    <th className="py-3.5 px-4 text-right">Tunj. Jabatan & Lain</th>
                    <th className="py-3.5 px-4 text-right">Insentif / Bonus</th>
                    <th className="py-3.5 px-4 text-right">Potongan & BPJS</th>
                    <th className="py-3.5 px-4 text-right">Gaji Bersih (THP)</th>
                    <th className="py-3.5 px-4 text-center print:hidden">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/60 text-xs">
                  {filteredSummaries.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        Tidak ada data payroll Staff Manajemen yang ditemukan.
                      </td>
                    </tr>
                  ) : (
                    filteredSummaries.map((s, idx) => {
                      const lemburBiasaJam = s.jumlahJamLembur - (s.jumlahJamLemburLibur || 0);
                      const lemburLiburJam = s.jumlahJamLemburLibur || 0;
                      const upahLembur = (lemburBiasaJam * (payrollParameters.tarifLembur || 35000)) + (lemburLiburJam * (payrollParameters.tarifLemburHariLibur ?? 50000));
                      const bonusPrestasi = s.tambahanBonusPrestasi || 0;
                      const totalTunjanganTetap = s.tunjanganKehadiran + s.tunjanganPrestasi + bonusPrestasi + s.tunjanganJabatan + s.tunjanganLain + (s.tunjanganSkill || 0);
                      const totalInsentif = (s.bonus || 0) + (s.bonusKhusus || 0) + upahLembur;
                      const targetEmp = managementEmployees.find(e => e.nik === s.nik);

                      return (
                        <tr key={`${s.nik}-${idx}`} className="hover:bg-indigo-50/30 dark:hover:bg-indigo-900/10 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{s.nama}</div>
                            <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 font-semibold">{s.nik}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60">
                              <Award className="w-3 h-3" />
                              {s.jabatan}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <div className="inline-flex items-center gap-1.5 text-xs font-mono bg-slate-100 dark:bg-slate-900 px-2.5 py-1 rounded-lg">
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold" title="Hadir">{s.hadir}H</span>
                              <span className="text-slate-300 dark:text-slate-700">|</span>
                              <span className="text-amber-600 dark:text-amber-400 font-bold" title="Terlambat">{s.terlambatCount}T</span>
                              <span className="text-slate-300 dark:text-slate-700">|</span>
                              <span className="text-blue-600 dark:text-blue-400 font-bold" title="Izin/Sakit">{s.ijin + s.sakit}I</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {formatRupiah(s.gajiPokok)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                            <div>+{formatRupiah(totalTunjanganTetap)}</div>
                            {bonusPrestasi > 0 && (
                              <div className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1 py-0.2 rounded inline-block">
                                +{formatRupiah(bonusPrestasi)} Prestasi
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-indigo-600 dark:text-indigo-400 font-medium">
                            +{formatRupiah(totalInsentif)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-rose-600 dark:text-rose-400 font-medium">
                            -{formatRupiah(s.totalPotongan)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-black text-slate-900 dark:text-white text-sm bg-indigo-50/40 dark:bg-indigo-950/20">
                            {formatRupiah(s.totalGajiBersih)}
                          </td>
                          <td className="py-3.5 px-4 text-center print:hidden">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openSlipModal(s)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Slip Gaji
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (targetEmp) setSelectedConfigEmpId(targetEmp.id);
                                  setManajemenSubTab('pengaturan_gaji');
                                }}
                                className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                                title="Atur Gaji Staff Ini"
                              >
                                <Sliders className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* SUB-MENU 4: PEMBAYARAN THR STAFF MANAJEMEN                                 */}
      {/* ========================================================================== */}
      {manajemenSubTab === 'thr' && (
        <div className="space-y-5">
          {/* THR Configuration & Summary Header */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400">Total Anggaran THR Manajemen</span>
              <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 font-mono mt-1">
                {formatRupiah(totalThrAnggaran)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">{thrPeriode}</p>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400">THR Full (≥ 1 Tahun)</span>
              <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-1">
                {thrRecords.filter(r => r.isFullOneYear).length} Staff
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">100% Basis Gaji Manajemen</p>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400">THR Prorata (&lt; 1 Tahun)</span>
              <p className="text-xl font-black text-amber-600 dark:text-amber-400 font-mono mt-1">
                {thrRecords.filter(r => !r.isFullOneYear).length} Staff
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Proporsional masa kerja</p>
            </div>
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400">Status Pencairan Lunas</span>
              <p className="text-xl font-black text-slate-900 dark:text-white font-mono mt-1">
                {thrRecords.filter(r => r.statusPembayaran === 'Lunas').length} / {thrRecords.length}
              </p>
              <button
                type="button"
                onClick={handleMarkAllThrLunas}
                className="mt-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                Tandai Semua Lunas →
              </button>
            </div>
          </div>

          {/* THR Filter & Parameter Bar */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nama Periode Hari Raya</label>
                <input
                  type="text"
                  value={thrPeriode}
                  onChange={(e) => setThrPeriode(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tanggal Cut-Off Hari Raya</label>
                <input
                  type="date"
                  value={thrCutOffDate}
                  onChange={(e) => setThrCutOffDate(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Komponen Acuan THR Manajemen</label>
                <select
                  value={thrAcuanMode}
                  onChange={(e) => setThrAcuanMode(e.target.value as 'Gaji Pokok' | 'Gaji Pokok + Tunj. Jabatan')}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
                >
                  <option value="Gaji Pokok + Tunj. Jabatan">Gaji Pokok + Tunjangan Jabatan</option>
                  <option value="Gaji Pokok">Gaji Pokok Saja</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  size={20}
                  maxLength={20}
                  placeholder="Cari Staff..."
                  value={thrSearch}
                  onChange={(e) => setThrSearch(e.target.value)}
                  className="w-[20ch] pl-8 pr-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
              <select
                value={thrStatusFilter}
                onChange={(e) => setThrStatusFilter(e.target.value as any)}
                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <option value="Semua">Semua Status</option>
                <option value="Full">Full (≥ 1 Tahun)</option>
                <option value="Prorata">Prorata (&lt; 1 Tahun)</option>
                <option value="Lunas">Sudah Lunas</option>
                <option value="Belum">Belum Dibayar</option>
              </select>
            </div>
          </div>

          {/* THR Table */}
          <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-4">Staff Manajemen</th>
                    <th className="py-3 px-4">Masa Kerja</th>
                    <th className="py-3 px-4">Rumus & Basis Gaji</th>
                    <th className="py-3 px-4 text-right">Nominal THR</th>
                    <th className="py-3 px-4 text-right">Insentif / Bonus THR</th>
                    <th className="py-3 px-4 text-right">Total THR Diterima</th>
                    <th className="py-3 px-4 text-center">Status Bayar</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
                  {filteredThrRecords.map(rec => (
                    <tr key={rec.id} className="hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{rec.nama}</div>
                        <div className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">{rec.nik} • {rec.jabatan}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">{rec.masaKerjaFormatted}</div>
                        <div className="text-[10px] text-slate-400">Masuk: {formatIndonesianDate(rec.tanggalMasuk)}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          rec.isFullOneYear
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                        }`}>
                          {rec.isFullOneYear ? '100% Full' : 'Prorata'}
                        </span>
                        <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                          Basis: {formatRupiah(rec.basisGajiNominal)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800 dark:text-slate-200">
                        {formatRupiah(rec.nominalThr)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-indigo-600 dark:text-indigo-400 font-semibold">
                        +{formatRupiah(rec.bonusTambahan)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-black text-emerald-600 dark:text-emerald-400 text-sm">
                        {formatRupiah(rec.totalDiterima)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <select
                          value={rec.statusPembayaran}
                          onChange={(e) =>
                            setThrPaymentStatuses(prev => ({
                              ...prev,
                              [rec.id]: e.target.value as 'Lunas' | 'Diproses' | 'Belum Dibayar'
                            }))
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            rec.statusPembayaran === 'Lunas'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : rec.statusPembayaran === 'Diproses'
                              ? 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          <option value="Belum Dibayar">Belum Dibayar</option>
                          <option value="Diproses">Diproses</option>
                          <option value="Lunas">Lunas</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingThrRec(rec);
                              setTempThrBonus(rec.bonusTambahan || 0);
                              setTempThrNote(rec.catatan || '');
                            }}
                            className="p-1.5 text-slate-600 hover:text-indigo-600 dark:text-slate-400 hover:bg-indigo-50 rounded-lg cursor-pointer"
                            title=" Tambah Bonus / Insentif THR"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedThrSlip(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 rounded-lg text-xs font-bold cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            Slip THR
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* SUB-MENU 5: PENGATURAN GAJI STAFF MANAJEMEN                                */}
      {/* ========================================================================== */}
      {manajemenSubTab === 'pengaturan_gaji' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Panel: List of Staff Manajemen */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/80 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-500" />
                  Pilih Staff Manajemen
                </h3>
                <span className="text-[11px] font-mono font-bold text-indigo-600 dark:text-indigo-400">
                  {managementEmployees.length} Staff
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  size={20}
                  maxLength={20}
                  placeholder="Cari nama / NIK..."
                  value={configSearch}
                  onChange={(e) => setConfigSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-700/60 max-h-[600px] overflow-y-auto">
              {managementEmployees
                .filter(emp =>
                  emp.nama.toLowerCase().includes(configSearch.toLowerCase()) ||
                  emp.nik.toLowerCase().includes(configSearch.toLowerCase())
                )
                .map(emp => {
                  const isSelected = selectedConfigEmployee?.id === emp.id;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => setSelectedConfigEmpId(emp.id)}
                      className={`w-full p-3.5 text-left transition-all flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/40 border-l-4 border-indigo-600'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-700/40'
                      }`}
                    >
                      <div className="overflow-hidden pr-2">
                        <div className="font-bold text-xs text-slate-900 dark:text-white truncate">{emp.nama}</div>
                        <div className="text-[10px] text-slate-500 truncate">{emp.nik} • {emp.jabatan}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono font-black text-indigo-600 dark:text-indigo-400">
                          {formatRupiah(emp.gajiPokok)}
                        </div>
                        <div className="text-[10px] text-slate-400">Gaji Pokok</div>
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Right Panel: Detailed Salary Form for Selected Staff Manajemen */}
          <div className="lg:col-span-8">
            {selectedConfigEmployee ? (
              <form onSubmit={handleSaveSalaryConfig} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
                <div className="p-5 border-b border-slate-200 dark:border-slate-700 bg-gradient-to-r from-indigo-950 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-indigo-300">
                      Konfigurasi Kompensasi Rahasia Staff Manajemen
                    </span>
                    <h3 className="text-lg font-black mt-0.5">{selectedConfigEmployee.nama}</h3>
                    <p className="text-xs text-indigo-200 font-mono">
                      NIK: {selectedConfigEmployee.nik} • Jabatan: {selectedConfigEmployee.jabatan}
                    </p>
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 bg-indigo-500 hover:bg-indigo-600 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer shrink-0"
                  >
                    <Save className="w-4 h-4" />
                    Simpan Pengaturan Gaji
                  </button>
                </div>

                <div className="p-6 space-y-6">
                  {/* Section 1: Gaji Pokok & Tunjangan Tetap Manajemen */}
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-3 flex items-center gap-2">
                      <DollarSign className="w-4 h-4" />
                      1. Gaji Pokok & Tunjangan Tetap Eksekutif / Manajemen
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Gaji Pokok (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.gajiPokok}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, gajiPokok: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunjangan Jabatan (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.tunjanganJabatan}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, tunjanganJabatan: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunjangan Kehadiran (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.tunjanganKehadiran}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, tunjanganKehadiran: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunjangan Prestasi / Kinerja (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.tunjanganPrestasi}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, tunjanganPrestasi: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunjangan Keahlian / Skill (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.tunjanganSkill}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, tunjanganSkill: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunjangan Lain-Lain (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.tunjanganLain}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, tunjanganLain: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Insentif, Bonus & Fasilitas Manajemen */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-700">
                    <h4 className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-3 flex items-center gap-2">
                      <Sparkles className="w-4 h-4" />
                      2. Insentif, Bonus & Tunjangan Operasional Manajemen
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Bonus Reguler (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.bonus}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, bonus: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Insentif Khusus Direksi/Mgt (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.bonusKhusus}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, bonusKhusus: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunj. Komunikasi (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.tunjanganKomunikasi}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, tunjanganKomunikasi: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunj. Kesehatan Eksekutif (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.tunjanganKesehatan}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, tunjanganKesehatan: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 3: Potongan & BPJS */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-700">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-xs font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-2">
                        <Calculator className="w-4 h-4" />
                        3. Komponen Potongan Tetap & BPJS Staff Manajemen
                      </h4>
                      <button
                        type="button"
                        onClick={handleAutoCalcBpjsForStaff}
                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        Hitung Otomatis BPJS dari Gaji Pokok
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">BPJS Ketenagakerjaan (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.potonganBpjsKetenagakerjaan}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, potonganBpjsKetenagakerjaan: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">BPJS Kesehatan (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.potonganBpjsKesehatan}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, potonganBpjsKesehatan: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Potongan Koperasi (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.potonganKoperasi}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, potonganKoperasi: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Potongan Kasbon / Lain (Rp)</label>
                        <CurrencyInput
                          value={salaryConfigForm.potonganToko}
                          onChange={(val) => setSalaryConfigForm(prev => ({ ...prev, potonganToko: val }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 4: Rekening Bank & Estimasi THP */}
                  <div className="pt-4 border-t border-slate-100 dark:border-slate-700 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Bank Pencairan</label>
                        <input
                          type="text"
                          value={salaryConfigForm.namaBank}
                          onChange={(e) => setSalaryConfigForm(prev => ({ ...prev, namaBank: e.target.value }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Nomor Rekening</label>
                        <input
                          type="text"
                          value={salaryConfigForm.nomorRekening}
                          onChange={(e) => setSalaryConfigForm(prev => ({ ...prev, nomorRekening: e.target.value }))}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                          Simulasi Take Home Pay (THP)
                        </span>
                        <p className="text-lg font-black font-mono text-slate-900 dark:text-white">
                          {formatRupiah(
                            (salaryConfigForm.gajiPokok || 0) +
                            (salaryConfigForm.tunjanganJabatan || 0) +
                            (salaryConfigForm.tunjanganKehadiran || 0) +
                            (salaryConfigForm.tunjanganPrestasi || 0) +
                            (salaryConfigForm.tunjanganSkill || 0) +
                            (salaryConfigForm.tunjanganLain || 0) +
                            (salaryConfigForm.bonus || 0) +
                            (salaryConfigForm.bonusKhusus || 0) +
                            (salaryConfigForm.tunjanganKomunikasi || 0) +
                            (salaryConfigForm.tunjanganKesehatan || 0) -
                            (salaryConfigForm.potonganBpjsKetenagakerjaan || 0) -
                            (salaryConfigForm.potonganBpjsKesehatan || 0) -
                            (salaryConfigForm.potonganKoperasi || 0) -
                            (salaryConfigForm.potonganToko || 0)
                          )}
                        </p>
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* MODAL: TAMBAH / EDIT DATA INDUK STAFF MANAJEMEN                            */}
      {/* ========================================================================== */}
      {(isAddStaffOpen || isEditStaffOpen) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-8">
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Shield className="w-5 h-5 text-indigo-400" />
                <h3 className="text-sm font-black uppercase tracking-wider">
                  {isAddStaffOpen ? 'Tambah Data Induk Staff Manajemen Baru' : 'Edit Data Induk Staff Manajemen'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAddStaffOpen(false);
                  setIsEditStaffOpen(false);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={isAddStaffOpen ? handleSaveNewStaff : handleSaveEditStaff} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {staffFormError && (
                <div className="p-3 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                  {staffFormError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">NIK Staff Manajemen *</label>
                  <input
                    type="text"
                    required
                    value={staffFormData.nik}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, nik: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Nomor KTP (NIK KTP)</label>
                  <input
                    type="text"
                    value={staffFormData.noKtp}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, noKtp: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Nama Lengkap & Gelar *</label>
                  <input
                    type="text"
                    required
                    value={staffFormData.nama}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, nama: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Departemen</label>
                  <input
                    type="text"
                    value={staffFormData.departemen}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, departemen: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Jabatan Manajemen *</label>
                  <input
                    type="text"
                    required
                    value={staffFormData.jabatan}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, jabatan: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tanggal Masuk</label>
                  <input
                    type="date"
                    value={staffFormData.tanggalMasuk}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, tanggalMasuk: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tempat & Tanggal Lahir</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Tempat Lahir"
                      value={staffFormData.tempatLahir}
                      onChange={(e) => setStaffFormData(prev => ({ ...prev, tempatLahir: e.target.value }))}
                      className="px-2.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    />
                    <input
                      type="date"
                      value={staffFormData.tanggalLahir}
                      onChange={(e) => setStaffFormData(prev => ({ ...prev, tanggalLahir: e.target.value }))}
                      className="px-2.5 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Nama Bank</label>
                  <input
                    type="text"
                    value={staffFormData.namaBank}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, namaBank: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Nomor Rekening</label>
                  <input
                    type="text"
                    value={staffFormData.nomorRekening}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, nomorRekening: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Gaji Pokok (Rp)</label>
                  <CurrencyInput
                    value={staffFormData.gajiPokok}
                    onChange={(val) => setStaffFormData(prev => ({ ...prev, gajiPokok: val }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tunjangan Jabatan (Rp)</label>
                  <CurrencyInput
                    value={staffFormData.tunjanganJabatan}
                    onChange={(val) => setStaffFormData(prev => ({ ...prev, tunjanganJabatan: val }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Alamat Lengkap</label>
                  <input
                    type="text"
                    value={staffFormData.alamatKtp}
                    onChange={(e) => setStaffFormData(prev => ({ ...prev, alamatKtp: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddStaffOpen(false);
                    setIsEditStaffOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-black uppercase text-white cursor-pointer"
                >
                  Simpan Data Staff Manajemen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* MODAL: TARIK KARYAWAN KE KATEGORI STAFF MANAJEMEN                          */}
      {/* ========================================================================== */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-700 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-indigo-400" />
                Masukkan Karyawan ke Kategori Staff Manajemen
              </h3>
              <button type="button" onClick={() => setIsTransferModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleTransferToManagement} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Karyawan yang dipilih akan dipindahkan ke <strong>Data Induk Staff Manajemen</strong> dan disembunyikan dari daftar karyawan/gaji umum.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Pilih Karyawan</label>
                <select
                  required
                  value={selectedTransferEmpId}
                  onChange={(e) => setSelectedTransferEmpId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
                >
                  <option value="">-- Pilih Karyawan --</option>
                  {regularEmployees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nik} - {emp.nama} ({emp.jabatan})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                >
                  Pindahkan ke Staff Manajemen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* MODAL: DETAIL LENGKAP STAFF MANAJEMEN                                      */}
      {/* ========================================================================== */}
      {isDetailStaffOpen && selectedStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden my-8">
            <div className="p-5 bg-gradient-to-r from-slate-900 to-indigo-950 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-300">
                  Detail Rahasia Staff Manajemen
                </span>
                <h3 className="text-lg font-black">{selectedStaff.nama}</h3>
                <p className="text-xs text-indigo-200 font-mono">{selectedStaff.nik} • {selectedStaff.jabatan}</p>
              </div>
              <button type="button" onClick={() => setIsDetailStaffOpen(false)} className="text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Departemen</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{selectedStaff.departemen || 'Manajemen & Direksi'}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Tanggal Masuk</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{formatIndonesianDate(selectedStaff.tanggalMasuk)}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Masa Kerja</span>
                  <p className="font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">{calculateMasaKerja(selectedStaff.tanggalMasuk)}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">No. KTP</span>
                  <p className="font-mono font-bold text-slate-800 dark:text-white mt-0.5">{selectedStaff.noKtp || '-'}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Tempat, Tgl Lahir</span>
                  <p className="font-bold text-slate-800 dark:text-white mt-0.5">{selectedStaff.tempatLahir || '-'}, {selectedStaff.tanggalLahir}</p>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400">Bank & No. Rekening</span>
                  <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">{selectedStaff.namaBank || 'BCA'} - {selectedStaff.nomorRekening || '-'}</p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Gaji Pokok</span>
                  <p className="font-mono font-black text-slate-900 dark:text-white">{formatRupiah(selectedStaff.gajiPokok)}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Tunjangan Jabatan</span>
                  <p className="font-mono font-bold text-emerald-600">{formatRupiah(selectedStaff.tunjanganJabatan)}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Tunjangan Kehadiran & Prestasi</span>
                  <p className="font-mono font-bold text-emerald-600">{formatRupiah((selectedStaff.tunjanganKehadiran || 0) + (selectedStaff.tunjanganPrestasi || 0))}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => handleReturnToRegular(selectedStaff)}
                  className="px-3 py-2 rounded-xl border border-amber-300 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-50 cursor-pointer"
                >
                  Kembalikan ke Karyawan Umum
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDetailStaffOpen(false);
                      handleOpenEditStaff(selectedStaff);
                    }}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Edit Biodata
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDetailStaffOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* ========================================================================== */}
      {/* MODAL: EDIT BONUS THR STAFF MANAJEMEN                                      */}
      {/* ========================================================================== */}
      {editingThrRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-5 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                Insentif / Bonus THR — {editingThrRec.nama}
              </h3>
              <button type="button" onClick={() => setEditingThrRec(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Bonus / Apresiasi Hari Raya (Rp)</label>
              <CurrencyInput
                value={tempThrBonus}
                onChange={(val) => setTempThrBonus(val)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Catatan</label>
              <input
                type="text"
                value={tempThrNote}
                onChange={(e) => setTempThrNote(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingThrRec(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setThrCustomBonuses(prev => ({ ...prev, [editingThrRec.id]: tempThrBonus }));
                  setThrCustomNotes(prev => ({ ...prev, [editingThrRec.id]: tempThrNote }));
                  setEditingThrRec(null);
                  showToast('Insentif THR berhasil diperbarui.');
                }}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* MODAL: SLIP THR STAFF MANAJEMEN                                            */}
      {/* ========================================================================== */}
      {selectedThrSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <span className="text-[10px] font-black uppercase text-indigo-600">SLIP THR EKSEKUTIF • STAFF MANAJEMEN</span>
                <h3 className="text-base font-black text-slate-900 dark:text-white">{companyProfile.namaPerusahaan}</h3>
              </div>
              <button type="button" onClick={() => setSelectedThrSlip(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Nama Staff Manajemen:</span><span className="font-bold">{selectedThrSlip.nama}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">NIK / Jabatan:</span><span className="font-mono font-bold">{selectedThrSlip.nik} • {selectedThrSlip.jabatan}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Masa Kerja:</span><span>{selectedThrSlip.masaKerjaFormatted}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Rumus THR:</span><span>{selectedThrSlip.rumusDeskripsi}</span></div>
              <div className="border-t pt-2 flex justify-between"><span className="text-slate-500">Nominal THR Pokok:</span><span className="font-mono font-bold">{formatRupiah(selectedThrSlip.nominalThr)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Insentif / Bonus THR:</span><span className="font-mono font-bold text-indigo-600">+{formatRupiah(selectedThrSlip.bonusTambahan)}</span></div>
              <div className="border-t pt-2 flex justify-between text-sm font-black"><span className="text-slate-800 dark:text-white">TOTAL THR DITERIMA:</span><span className="font-mono text-emerald-600">{formatRupiah(selectedThrSlip.totalDiterima)}</span></div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t">
              <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <Printer className="w-4 h-4" /> Cetak Slip THR
              </button>
              <button type="button" onClick={() => setSelectedThrSlip(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-xs font-bold">
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================== */}
      {/* MODAL: SLIP GAJI EKSEKUTIF STAFF MANAJEMEN                                 */}
      {/* ========================================================================== */}
      {isSlipOpen && selectedSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-2xl relative my-8">
            <div className="flex items-center justify-between pb-4 mb-6 border-b border-slate-200 dark:border-slate-800 print:hidden">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">Slip Gaji Resmi Staff Manajemen (Confidential)</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold shadow-sm transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Slip
                </button>
                <button 
                  onClick={() => setIsSlipOpen(false)} 
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="space-y-6 text-slate-800 dark:text-slate-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-indigo-900 dark:border-indigo-700 pb-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center font-black text-xl text-white shrink-0">
                    {companyProfile.namaPerusahaan.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h2 className="text-lg font-black tracking-tight text-slate-900 dark:text-white uppercase">
                      {companyProfile.namaPerusahaan}
                    </h2>
                    <p className="text-xs text-slate-500">{companyProfile.alamat}</p>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <span className="inline-block px-3 py-1 bg-indigo-900 text-white text-[10px] font-black uppercase tracking-widest rounded-md">
                    EXECUTIVE PAYSLIP • STAFF MANAJEMEN
                  </span>
                  <p className="text-[11px] font-mono text-slate-500 mt-1">
                    Periode: {formatIndonesianDate(startDate)} - {formatIndonesianDate(endDate)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 rounded-xl border border-indigo-100 dark:border-indigo-900/40 text-xs">
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">NIK:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{selectedSummary.nik}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Nama:</span>
                    <span className="font-bold text-slate-900 dark:text-white">{selectedSummary.nama}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Jabatan:</span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">{selectedSummary.jabatan}</span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Total Kehadiran:</span>
                    <span className="font-semibold">{selectedSummary.hadir} Hari</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Bank & Rekening:</span>
                    <span className="font-mono font-bold">
                      {(() => {
                        const emp = managementEmployees.find(e => e.nik === selectedSummary.nik);
                        return `${emp?.namaBank || 'BCA'} - ${emp?.nomorRekening || '-'}`;
                      })()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-emerald-600 border-b pb-1.5">
                    I. Penerimaan (Pendapatan)
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between"><span>Gaji Pokok</span><span className="font-mono font-medium">{formatRupiah(selectedSummary.gajiPokok)}</span></div>
                    <div className="flex justify-between"><span>Tunjangan Jabatan</span><span className="font-mono font-medium">{formatRupiah(selectedSummary.tunjanganJabatan)}</span></div>
                    <div className="flex justify-between"><span>Tunjangan Prestasi Dasar</span><span className="font-mono font-medium">{formatRupiah(selectedSummary.tunjanganPrestasi)}</span></div>
                    {(selectedSummary.tambahanBonusPrestasi || 0) > 0 && (
                      <div className="flex justify-between items-start text-slate-700 dark:text-slate-300 bg-amber-50/70 dark:bg-amber-950/30 p-2 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
                        <div>
                          <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 text-xs">
                            <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            Bonus Hadiah Prestasi ({selectedSummary.hadir} Hari Kerja)
                          </span>
                        </div>
                        <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-xs shrink-0">
                          +{formatRupiah(selectedSummary.tambahanBonusPrestasi)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between"><span>Tunjangan Keahlian & Lain</span><span className="font-mono font-medium">{formatRupiah((selectedSummary.tunjanganSkill || 0) + selectedSummary.tunjanganLain)}</span></div>
                    <div className="flex justify-between"><span>Insentif / Bonus</span><span className="font-mono font-medium">{formatRupiah((selectedSummary.bonus || 0) + (selectedSummary.bonusKhusus || 0))}</span></div>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-black uppercase tracking-wider text-rose-600 border-b pb-1.5">
                    II. Potongan
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between"><span>BPJS Ketenagakerjaan</span><span className="font-mono">{formatRupiah(selectedSummary.potonganBpjsKetenagakerjaan || 0)}</span></div>
                    <div className="flex justify-between"><span>BPJS Kesehatan</span><span className="font-mono">{formatRupiah(selectedSummary.potonganBpjsKesehatan || 0)}</span></div>
                    <div className="flex justify-between"><span>Potongan Koperasi / Kasbon</span><span className="font-mono">{formatRupiah((selectedSummary.potonganKoperasi || 0) + (selectedSummary.potonganToko || 0))}</span></div>
                    <div className="flex justify-between"><span>Potongan Terlambat</span><span className="font-mono">{formatRupiah(selectedSummary.potonganTerlambat || 0)}</span></div>
                    <div className="flex justify-between pt-2 border-t font-bold text-rose-600">
                      <span>Total Potongan</span>
                      <span className="font-mono">-{formatRupiah(selectedSummary.totalPotongan)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white p-4 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-indigo-300 block">Take Home Pay (Gaji Bersih Diterima)</span>
                  <span className="text-xs text-slate-300">
                    {(() => {
                      const emp = managementEmployees.find(e => e.nik === selectedSummary.nik);
                      return `Ditransfer ke ${emp?.namaBank || 'BCA'} (${emp?.nomorRekening || '-'})`;
                    })()}
                  </span>
                </div>
                <div className="text-xl md:text-2xl font-black font-mono text-amber-400">
                  {formatRupiah(selectedSummary.totalGajiBersih)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
