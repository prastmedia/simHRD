import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from './AppContext';
import { PrestasiRecord, KategoriPrestasi, BentukReward, Employee } from '../types';
import { formatIndonesianDate, formatRupiah, isManagementEmployee } from '../utils';
import { 
  Award, 
  Trophy, 
  Search, 
  Plus, 
  Filter, 
  Download, 
  Printer, 
  Trash2, 
  Edit, 
  Eye, 
  X, 
  Sparkles, 
  Star, 
  CheckCircle2, 
  Building2, 
  Briefcase, 
  Users, 
  ArrowRightLeft, 
  Calendar, 
  DollarSign, 
  FileText,
  AlertTriangle,
  Medal,
  ChevronRight
} from 'lucide-react';

interface ManajemenPrestasiViewProps {
  isManagementMode?: boolean;
}

export default function ManajemenPrestasiView({ isManagementMode = false }: ManajemenPrestasiViewProps) {
  const { 
    prestasiRecords, 
    addPrestasiRecord, 
    updatePrestasiRecord, 
    deletePrestasiRecord, 
    employees, 
    attendance,
    confirmDelete,
    currentUser, 
    companyProfile, 
    departments,
    setTab
  } = useApp();

  // Helper to count employee workdays (Hadir / Terlambat) from attendance records
  const calculateAttendanceWorkDays = (nik: string, targetDateStr?: string): number => {
    const empLogs = attendance.filter(a => a.nik === nik);
    if (!targetDateStr) {
      const cnt = empLogs.filter(a => a.status === 'Hadir' || a.status === 'Terlambat').length;
      return cnt > 0 ? cnt : 25;
    }
    const monthKey = targetDateStr.substring(0, 7);
    const inMonthLogs = empLogs.filter(a => a.tanggal.startsWith(monthKey) && (a.status === 'Hadir' || a.status === 'Terlambat'));
    if (inMonthLogs.length > 0) return inMonthLogs.length;
    const allPresent = empLogs.filter(a => a.status === 'Hadir' || a.status === 'Terlambat').length;
    return allPresent > 0 ? allPresent : 25;
  };

  // Filter according to management mode isolation
  const relevantEmployees = useMemo(() => {
    return employees.filter(e => isManagementMode ? isManagementEmployee(e) : !isManagementEmployee(e));
  }, [employees, isManagementMode]);

  const relevantRecords = useMemo(() => {
    return prestasiRecords.filter(r => {
      const emp = employees.find(e => e.nik === r.nik || e.id === r.employeeId);
      return isManagementMode ? isManagementEmployee(emp) : !isManagementEmployee(emp);
    });
  }, [prestasiRecords, employees, isManagementMode]);

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [kategoriFilter, setKategoriFilter] = useState<string>('ALL');
  const [departemenFilter, setDepartemenFilter] = useState<string>('ALL');
  const [bentukRewardFilter, setBentukRewardFilter] = useState<string>('ALL');

  // Modals state
  const [isModalAddOpen, setIsModalAddOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PrestasiRecord | null>(null);
  const [previewPiagam, setPreviewPiagam] = useState<PrestasiRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [judulPrestasi, setJudulPrestasi] = useState('');
  const [kategori, setKategori] = useState<KategoriPrestasi>('Karyawan Teladan (Employee of the Month/Year)');
  const [tanggalPenghargaan, setTanggalPenghargaan] = useState(new Date().toISOString().split('T')[0]);
  const [pemberiPenghargaan, setPemberiPenghargaan] = useState('Direksi & Manajemen HRD');
  const [bentukReward, setBentukReward] = useState<BentukReward>('Uang Tunai / Bonus');
  const [nominalBonus, setNominalBonus] = useState<number>(1250000);
  const [nominalPerHari, setNominalPerHari] = useState<number>(50000);
  const [jumlahHariKerja, setJumlahHariKerja] = useState<number>(25);
  const [isPerHariMode, setIsPerHariMode] = useState<boolean>(true);
  const [nomorPiagam, setNomorPiagam] = useState('');
  const [deskripsi, setDeskripsi] = useState('');
  const [dampakPositif, setDampakPositif] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Open modal add
  const handleOpenAddModal = (prefillEmpId?: string) => {
    setEditingRecord(null);
    const targetEmpId = prefillEmpId || (relevantEmployees[0]?.id || employees[0]?.id || '');
    setSelectedEmpId(targetEmpId);
    setJudulPrestasi('Karyawan Teladan Terbaik Bulan Ini');
    setKategori('Karyawan Teladan (Employee of the Month/Year)');
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;
    setTanggalPenghargaan(today);
    setPemberiPenghargaan(companyProfile.namaPerusahaan ? `Direksi ${companyProfile.namaPerusahaan}` : 'Direksi & Manajemen HRD');
    setBentukReward('Uang Tunai / Bonus');
    
    // Auto-calculate workdays from attendance
    const emp = employees.find(e => e.id === targetEmpId);
    const workDays = emp ? calculateAttendanceWorkDays(emp.nik, today) : 25;
    const defaultPerHari = 50000;
    setNominalPerHari(defaultPerHari);
    setJumlahHariKerja(workDays);
    setNominalBonus(defaultPerHari * workDays);
    setIsPerHariMode(true);

    const year = new Date().getFullYear();
    const month = pad(new Date().getMonth() + 1);
    const rand = Math.floor(100 + Math.random() * 900);
    setNomorPiagam(`PIAGAM/HRD/${year}/${month}/${rand}`);
    setDeskripsi('Menunjukkan kinerja luar biasa, dedikasi tinggi, dan ketelitian kerja prima melampaui target yang ditetapkan.');
    setDampakPositif('Meningkatkan produktivitas kerja tim dan memberikan teladan positif bagi seluruh karyawan perusahaan.');
    setIsModalAddOpen(true);
  };

  // Open modal edit
  const handleOpenEditModal = (rec: PrestasiRecord) => {
    setEditingRecord(rec);
    setSelectedEmpId(rec.employeeId);
    setJudulPrestasi(rec.judulPrestasi);
    setKategori(rec.kategori);
    setTanggalPenghargaan(rec.tanggalPenghargaan);
    setPemberiPenghargaan(rec.pemberiPenghargaan);
    setBentukReward(rec.bentukReward);
    
    const emp = employees.find(e => e.id === rec.employeeId);
    const fallbackDays = emp ? calculateAttendanceWorkDays(emp.nik, rec.tanggalPenghargaan) : 25;
    const workDays = rec.jumlahHariKerja || fallbackDays;
    const perHari = rec.nominalPerHari || (rec.nominalBonus && workDays ? Math.round(rec.nominalBonus / workDays) : 50000);
    const totalBonus = rec.totalBonusPrestasi || rec.nominalBonus || (perHari * workDays);

    setNominalPerHari(perHari);
    setJumlahHariKerja(workDays);
    setNominalBonus(totalBonus);
    setIsPerHariMode(true);

    setNomorPiagam(rec.nomorPiagam || '');
    setDeskripsi(rec.deskripsi || '');
    setDampakPositif(rec.dampakPositif || '');
    setIsModalAddOpen(true);
  };

  // When selected employee or date changes in form, auto-update attendance workdays
  const handleEmployeeSelectionChange = (newEmpId: string) => {
    setSelectedEmpId(newEmpId);
    const emp = employees.find(e => e.id === newEmpId);
    if (emp) {
      const days = calculateAttendanceWorkDays(emp.nik, tanggalPenghargaan);
      setJumlahHariKerja(days);
      if (isPerHariMode) {
        setNominalBonus(nominalPerHari * days);
      }
    }
  };

  const handleDateChange = (newDate: string) => {
    setTanggalPenghargaan(newDate);
    const emp = employees.find(e => e.id === selectedEmpId);
    if (emp) {
      const days = calculateAttendanceWorkDays(emp.nik, newDate);
      setJumlahHariKerja(days);
      if (isPerHariMode) {
        setNominalBonus(nominalPerHari * days);
      }
    }
  };

  // Submit add or edit
  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find(e => e.id === selectedEmpId);
    if (!emp) {
      alert('Pilih karyawan terlebih dahulu!');
      return;
    }
    if (!judulPrestasi.trim()) {
      alert('Judul prestasi / penghargaan wajib diisi!');
      return;
    }

    const effectiveDays = Number(jumlahHariKerja) || 0;
    const effectivePerHari = Number(nominalPerHari) || 0;
    const effectiveTotalBonus = (bentukReward === 'Uang Tunai / Bonus')
      ? (isPerHariMode ? (effectivePerHari * effectiveDays) : (Number(nominalBonus) || 0))
      : 0;

    if (editingRecord) {
      updatePrestasiRecord({
        ...editingRecord,
        employeeId: emp.id,
        nik: emp.nik,
        nama: emp.nama,
        departemen: emp.departemen,
        jabatan: emp.jabatan,
        judulPrestasi: judulPrestasi.trim(),
        kategori,
        tanggalPenghargaan,
        pemberiPenghargaan: pemberiPenghargaan.trim(),
        bentukReward,
        nominalBonus: effectiveTotalBonus,
        nominalReward: effectiveTotalBonus,
        jumlahHariKerja: effectiveDays,
        nominalPerHari: effectivePerHari,
        totalBonusPrestasi: effectiveTotalBonus,
        nomorPiagam: nomorPiagam.trim(),
        deskripsi: deskripsi.trim(),
        dampakPositif: dampakPositif.trim()
      });
      showToast(`Prestasi untuk ${emp.nama} berhasil diperbarui! (Total Bonus: ${formatRupiah(effectiveTotalBonus)})`);
    } else {
      addPrestasiRecord({
        employeeId: emp.id,
        nik: emp.nik,
        nama: emp.nama,
        departemen: emp.departemen,
        jabatan: emp.jabatan,
        judulPrestasi: judulPrestasi.trim(),
        kategori,
        tanggalPenghargaan,
        pemberiPenghargaan: pemberiPenghargaan.trim(),
        bentukReward,
        nominalBonus: effectiveTotalBonus,
        nominalReward: effectiveTotalBonus,
        jumlahHariKerja: effectiveDays,
        nominalPerHari: effectivePerHari,
        totalBonusPrestasi: effectiveTotalBonus,
        nomorPiagam: nomorPiagam.trim(),
        deskripsi: deskripsi.trim(),
        dampakPositif: dampakPositif.trim(),
        createdBy: currentUser?.nama || 'Admin HRD'
      });
      showToast(`Prestasi baru untuk ${emp.nama} dicatat! Bonus Hadiah (${effectivePerHari} x ${effectiveDays} Hari = ${formatRupiah(effectiveTotalBonus)}) otomatis masuk ke Payroll.`);
    }

    setIsModalAddOpen(false);
  };

  // Delete record with confirmation code 'hapus'
  const handleDelete = (id: string, nama: string, judul?: string) => {
    confirmDelete({
      title: 'Hapus Prestasi & Penghargaan',
      itemName: `${judul || 'Catatan Prestasi'} - ${nama}`,
      message: `Apakah Anda yakin ingin menghapus data prestasi & bonus penghargaan untuk ${nama}?`,
      confirmButtonText: 'Hapus Prestasi',
      dangerDetails: [
        `Karyawan: ${nama}`,
        `Judul: ${judul || '-'}`,
        'Tunjangan bonus prestasi ini akan dihapus dari perhitungan rekap gaji dan slip gaji.'
      ],
      onConfirm: () => {
        deletePrestasiRecord(id);
        showToast(`Catatan prestasi untuk ${nama} telah dihapus.`);
      }
    });
  };

  // Filter records
  const filteredRecords = useMemo(() => {
    return relevantRecords.filter(rec => {
      const q = searchTerm.toLowerCase();
      const matchSearch = !searchTerm || 
        rec.nama.toLowerCase().includes(q) || 
        rec.nik.toLowerCase().includes(q) || 
        rec.judulPrestasi.toLowerCase().includes(q) ||
        (rec.nomorPiagam && rec.nomorPiagam.toLowerCase().includes(q));

      const matchKategori = kategoriFilter === 'ALL' || rec.kategori === kategoriFilter;
      const matchDept = departemenFilter === 'ALL' || rec.departemen === departemenFilter;
      const matchReward = bentukRewardFilter === 'ALL' || rec.bentukReward === bentukRewardFilter;

      return matchSearch && matchKategori && matchDept && matchReward;
    });
  }, [relevantRecords, searchTerm, kategoriFilter, departemenFilter, bentukRewardFilter]);

  // Statistics
  const stats = useMemo(() => {
    const totalRecords = relevantRecords.length;
    const totalBonus = relevantRecords.reduce((acc, curr) => acc + (curr.nominalBonus || 0), 0);
    const employeeTeladanCount = relevantRecords.filter(r => r.kategori.includes('Teladan')).length;
    const inovasiCount = relevantRecords.filter(r => r.kategori.includes('Inovasi')).length;
    const sertifikasiCount = relevantRecords.filter(r => r.kategori.includes('Sertifikasi')).length;

    return {
      totalRecords,
      totalBonus,
      employeeTeladanCount,
      inovasiCount,
      sertifikasiCount
    };
  }, [relevantRecords]);

  // Export to Excel
  const handleExportExcel = () => {
    const dataToExport = filteredRecords.map((r, idx) => {
      const days = r.jumlahHariKerja ?? calculateAttendanceWorkDays(r.nik, r.tanggalPenghargaan);
      const perHari = r.nominalPerHari || (r.nominalBonus && days ? Math.round(r.nominalBonus / days) : 0);
      const totalBonus = r.totalBonusPrestasi ?? (perHari > 0 ? perHari * days : (r.nominalBonus || 0));

      return {
        'No': idx + 1,
        'NIK': r.nik,
        'Nama Karyawan': r.nama,
        'Departemen': r.departemen,
        'Jabatan': r.jabatan,
        'Judul Prestasi': r.judulPrestasi,
        'Kategori': r.kategori,
        'Tanggal Penghargaan': formatIndonesianDate(r.tanggalPenghargaan),
        'Pemberi Penghargaan': r.pemberiPenghargaan,
        'Bentuk Reward': r.bentukReward,
        'Hari Kerja Absensi': r.bentukReward === 'Uang Tunai / Bonus' ? days : '-',
        'Nominal per Hari (Rp)': r.bentukReward === 'Uang Tunai / Bonus' ? perHari : 0,
        'Total Bonus Prestasi (Rp)': r.bentukReward === 'Uang Tunai / Bonus' ? totalBonus : 0,
        'Nomor Piagam': r.nomorPiagam || '-',
        'Deskripsi Pencapaian': r.deskripsi || '-',
        'Dampak Positif': r.dampakPositif || '-',
        'Dicatat Oleh': r.createdBy || '-'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 25 },
      { wch: 22 },
      { wch: 22 },
      { wch: 30 },
      { wch: 28 },
      { wch: 20 },
      { wch: 25 },
      { wch: 22 },
      { wch: 18 },
      { wch: 20 },
      { wch: 22 },
      { wch: 24 },
      { wch: 35 },
      { wch: 35 },
      { wch: 18 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Daftar Prestasi Karyawan');
    const dateStamp = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `Rekap_Prestasi_Penghargaan_${dateStamp}.xlsx`);
    showToast(`Berhasil mengekspor ${dataToExport.length} data prestasi ke Excel.`);
  };

  const getKategoriBadgeColor = (kat: string) => {
    if (kat.includes('Teladan')) return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-300 dark:border-amber-700';
    if (kat.includes('Inovasi')) return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700';
    if (kat.includes('Target')) return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 border-blue-300 dark:border-blue-700';
    if (kat.includes('Sertifikasi')) return 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 border-purple-300 dark:border-purple-700';
    if (kat.includes('Layanan')) return 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300 border-sky-300 dark:border-sky-700';
    return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700';
  };

  return (
    <div className="space-y-6" id="manajemen-prestasi-view-root">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white dark:bg-slate-800 dark:text-white px-5 py-3 rounded-2xl shadow-xl border border-slate-800 dark:border-slate-700 flex items-center gap-3 transition-all animate-fade-in text-xs font-bold">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
              <Trophy className="w-6 h-6" />
            </span>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase" id="prestasi-view-title">
              {isManagementMode ? 'Prestasi & Penghargaan Manajemen' : 'Manajemen Prestasi & Penghargaan Karyawan'}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1">
            {isManagementMode 
              ? 'Pencatatan prestasi, penghargaan kepemimpinan, sertifikasi eksekutif, dan bonus performa khusus level manajemen.'
              : 'Pencatatan prestasi kerja, penghargaan karyawan teladan, sertifikasi kompetensi, inovasi, dan pemberian reward.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
            id="export-excel-prestasi-btn"
          >
            <Download className="w-4 h-4" />
            Export Excel ({filteredRecords.length})
          </button>

          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
            <button
              onClick={() => handleOpenAddModal()}
              className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
              id="btn-tambah-prestasi"
            >
              <Plus className="w-4 h-4" />
              Catat Prestasi Baru
            </button>
          )}
        </div>
      </div>

      {/* Sub Menu Database Karyawan Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-slate-800/60 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80" id="prestasi-submenu-nav">
        <button
          type="button"
          onClick={() => setTab('karyawan')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Kembali ke Data Induk Karyawan"
          id="btn-goto-data-induk-karyawan"
        >
          <Users className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <span>Data Induk Karyawan</span>
          <span className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-mono px-2 py-0.5 rounded-full">
            {employees.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('karyawan_mutasi')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Manajemen Mutasi Karyawan"
          id="btn-goto-mutasi-karyawan"
        >
          <ArrowRightLeft className="w-4 h-4 text-amber-500" />
          <span>Manajemen Mutasi Karyawan (Kontrak & Resign)</span>
        </button>

        <button
          type="button"
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm border border-slate-200 dark:border-slate-700 cursor-default"
          id="btn-active-prestasi-karyawan"
        >
          <Award className="w-4 h-4 text-amber-500" />
          <span>Prestasi & Penghargaan Karyawan</span>
          <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-mono px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
            {prestasiRecords.length} Prestasi
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('karyawan_sp')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Manajemen Surat Peringatan & Pelanggaran"
          id="btn-goto-sp-karyawan"
        >
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <span>Pelanggaran & Manajemen SP (SP1, SP2, SP3)</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5" id="prestasi-kpi-cards">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Prestasi</span>
            <span className="p-1.5 bg-amber-50 dark:bg-amber-900/30 text-amber-600 rounded-lg"><Trophy className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{stats.totalRecords}</span>
            <span className="text-[10px] font-bold text-slate-400">Penghargaan</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Total Bonus Diberikan</span>
            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-lg"><DollarSign className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(stats.totalBonus)}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 uppercase tracking-wider">Karyawan Teladan</span>
            <span className="p-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 rounded-lg"><Star className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-blue-600 dark:text-blue-400">{stats.employeeTeladanCount}</span>
            <span className="text-[10px] font-bold text-slate-400">Penerima</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Inovasi & Sertifikasi</span>
            <span className="p-1.5 bg-purple-50 dark:bg-purple-900/30 text-purple-600 rounded-lg"><Sparkles className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-purple-600 dark:text-purple-400">{stats.inovasiCount + stats.sertifikasiCount}</span>
            <span className="text-[10px] font-bold text-slate-400">Pencapaian</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {/* Search input */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari NIK, Nama, Judul Prestasi, Piagam..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
            />
          </div>

          {/* Kategori Filter */}
          <div>
            <select
              value={kategoriFilter}
              onChange={(e) => setKategoriFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
            >
              <option value="ALL">Semua Kategori Prestasi</option>
              <option value="Karyawan Teladan (Employee of the Month/Year)">Karyawan Teladan (EoM / EoY)</option>
              <option value="Pencapaian Target / Produktivitas Tertinggi">Pencapaian Target Tertinggi</option>
              <option value="Inovasi & Efisiensi Operasional">Inovasi & Efisiensi Operasional</option>
              <option value="Disiplin & Loyalitas Kerja (Zero Absen/Terlambat)">Disiplin & Loyalitas Kerja</option>
              <option value="Pelayanan Pelanggan / Kepuasan Klien Terbaik">Pelayanan Pelanggan Terbaik</option>
              <option value="Sertifikasi & Peningkatan Keahlian">Sertifikasi & Peningkatan Keahlian</option>
              <option value="Lainnya">Kategori Lainnya</option>
            </select>
          </div>

          {/* Departemen Filter */}
          <div>
            <select
              value={departemenFilter}
              onChange={(e) => setDepartemenFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
            >
              <option value="ALL">Semua Departemen</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Bentuk Reward Filter */}
          <div>
            <select
              value={bentukRewardFilter}
              onChange={(e) => setBentukRewardFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none"
            >
              <option value="ALL">Semua Bentuk Reward</option>
              <option value="Uang Tunai / Bonus">Uang Tunai / Bonus</option>
              <option value="Piagam & Plakat Penghargaan">Piagam & Plakat</option>
              <option value="Promosi Jabatan / Kenaikan Golongan">Promosi Jabatan</option>
              <option value="Voucher / Hadiah Barang">Voucher / Hadiah Barang</option>
              <option value="Lainnya">Lainnya</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-500" />
            <h2 className="text-sm font-black uppercase text-slate-800 dark:text-white tracking-wide">
              Daftar Prestasi & Penghargaan Karyawan ({filteredRecords.length})
            </h2>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-12 text-center">
            <Trophy className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-3" />
            <p className="text-sm font-bold text-slate-600 dark:text-slate-400">Belum ada catatan prestasi atau penghargaan yang sesuai dengan filter.</p>
            <p className="text-xs text-slate-400 mt-1">Gunakan tombol "Catat Prestasi Baru" di atas untuk menambahkan penghargaan karyawan.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-3.5">Karyawan</th>
                  <th className="py-3 px-3.5">Prestasi & Kategori</th>
                  <th className="py-3 px-3.5">Tanggal & Pemberi</th>
                  <th className="py-3 px-3.5">Bentuk Reward</th>
                  <th className="py-3 px-3.5 text-center min-w-[120px]">Jumlah Hari Kerja<br/><span className="text-[9px] text-brand-600 dark:text-brand-400 font-medium lowercase">(rekap absensi)</span></th>
                  <th className="py-3 px-3.5 text-right min-w-[170px]">Perhitungan Bonus<br/><span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-medium lowercase">(nominal × hari kerja)</span></th>
                  <th className="py-3 px-3.5">No. Piagam</th>
                  <th className="py-3 px-3.5 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map((rec) => {
                  const emp = employees.find(e => e.id === rec.employeeId);
                  const effectiveWorkDays = rec.jumlahHariKerja ?? calculateAttendanceWorkDays(rec.nik, rec.tanggalPenghargaan);
                  const effectivePerHari = rec.nominalPerHari || (rec.nominalBonus && effectiveWorkDays ? Math.round(rec.nominalBonus / effectiveWorkDays) : 0);
                  const totalBonusCalculated = rec.totalBonusPrestasi ?? (effectivePerHari > 0 ? effectivePerHari * effectiveWorkDays : (rec.nominalBonus || 0));

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
                      {/* Karyawan info */}
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-700 dark:text-amber-300 font-bold flex items-center justify-center shrink-0 overflow-hidden text-xs">
                            {emp?.facePhoto ? (
                              <img src={emp.facePhoto} alt={rec.nama} className="w-full h-full object-cover" />
                            ) : (
                              rec.nama.substring(0, 2).toUpperCase()
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white text-xs">{rec.nama}</div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5 font-mono">
                              <span>{rec.nik}</span>
                              <span>•</span>
                              <span>{rec.departemen}</span>
                            </div>
                            <div className="text-[10px] text-slate-400">{rec.jabatan}</div>
                          </div>
                        </div>
                      </td>

                      {/* Prestasi & Kategori */}
                      <td className="py-3 px-3.5 max-w-xs">
                        <div className="font-bold text-slate-900 dark:text-white text-xs">{rec.judulPrestasi}</div>
                        <div className="mt-1">
                          <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${getKategoriBadgeColor(rec.kategori)}`}>
                            {rec.kategori}
                          </span>
                        </div>
                        {rec.deskripsi && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 italic">
                            "{rec.deskripsi}"
                          </p>
                        )}
                      </td>

                      {/* Tanggal & Pemberi */}
                      <td className="py-3 px-3.5">
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          {formatIndonesianDate(rec.tanggalPenghargaan)}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          <span>{rec.pemberiPenghargaan}</span>
                        </div>
                      </td>

                      {/* Bentuk Reward */}
                      <td className="py-3 px-3.5">
                        <span className="font-bold text-slate-800 dark:text-slate-200 block">
                          {rec.bentukReward}
                        </span>
                        {rec.bentukReward !== 'Uang Tunai / Bonus' && (
                          <span className="text-[10px] text-slate-400">Non-moneter / Apresiasi</span>
                        )}
                      </td>

                      {/* Jumlah Hari Kerja (Rekap Absensi) */}
                      <td className="py-3 px-3.5 text-center">
                        {rec.bentukReward === 'Uang Tunai / Bonus' ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="font-mono font-black text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/60 px-2.5 py-1 rounded-lg border border-brand-200 dark:border-brand-800">
                              {effectiveWorkDays} Hari
                            </span>
                            <span className="text-[9px] font-bold text-slate-400 mt-0.5">Rekap Absensi</span>
                          </div>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>

                      {/* Perhitungan Bonus: Nominal x Hari Kerja */}
                      <td className="py-3 px-3.5 text-right">
                        {rec.bentukReward === 'Uang Tunai / Bonus' ? (
                          <div className="space-y-0.5">
                            <div className="font-extrabold text-emerald-600 dark:text-emerald-400 font-mono text-xs">
                              {formatRupiah(totalBonusCalculated)}
                            </div>
                            {effectivePerHari > 0 && (
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {formatRupiah(effectivePerHari)} × {effectiveWorkDays} hari
                              </div>
                            )}
                            <span className="text-[9px] text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded font-bold uppercase">
                              Masuk Slip Gaji
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-300 font-mono">-</span>
                        )}
                      </td>

                      {/* No. Piagam */}
                      <td className="py-3 px-3.5">
                        <span className="font-mono text-[11px] bg-slate-100 dark:bg-slate-900/60 px-2 py-1 rounded text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          {rec.nomorPiagam || '-'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setPreviewPiagam(rec)}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/40 rounded-lg transition-colors cursor-pointer"
                            title="Lihat & Cetak Piagam Penghargaan Resmi"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                            <>
                              <button
                                onClick={() => handleOpenEditModal(rec)}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/40 rounded-lg transition-colors cursor-pointer"
                                title="Edit Data Prestasi"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(rec.id, rec.nama, rec.judulPrestasi)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/40 rounded-lg transition-colors cursor-pointer"
                                title="Hapus Data Prestasi (Memerlukan kode konfirmasi)"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Prestasi */}
      {isModalAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-amber-500/10">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h3 className="font-black text-base text-slate-900 dark:text-white uppercase">
                  {editingRecord ? 'Edit Catatan Prestasi Karyawan' : 'Catat Prestasi & Penghargaan Baru'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalAddOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Employee Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Pilih Karyawan Penerima Penghargaan *
                </label>
                <select
                  value={selectedEmpId}
                  onChange={(e) => handleEmployeeSelectionChange(e.target.value)}
                  disabled={!!editingRecord}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  required
                >
                  {relevantEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nama} ({emp.nik}) - {emp.jabatan} [{emp.departemen}]
                    </option>
                  ))}
                </select>
              </div>

              {/* Judul Prestasi */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Nama / Judul Prestasi / Pencapaian *
                </label>
                <input
                  type="text"
                  value={judulPrestasi}
                  onChange={(e) => setJudulPrestasi(e.target.value)}
                  placeholder="Contoh: Karyawan Teladan Terbaik Periode Q3 2026"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none font-semibold"
                  required
                />
              </div>

              {/* Kategori & Bentuk Reward */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Kategori Prestasi *
                  </label>
                  <select
                    value={kategori}
                    onChange={(e) => setKategori(e.target.value as KategoriPrestasi)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="Karyawan Teladan (Employee of the Month/Year)">Karyawan Teladan (EoM / EoY)</option>
                    <option value="Pencapaian Target / Produktivitas Tertinggi">Pencapaian Target / Produktivitas Tertinggi</option>
                    <option value="Inovasi & Efisiensi Operasional">Inovasi & Efisiensi Operasional</option>
                    <option value="Disiplin & Loyalitas Kerja (Zero Absen/Terlambat)">Disiplin & Loyalitas Kerja (Zero Absen)</option>
                    <option value="Pelayanan Pelanggan / Kepuasan Klien Terbaik">Pelayanan Pelanggan Terbaik</option>
                    <option value="Sertifikasi & Peningkatan Keahlian">Sertifikasi & Peningkatan Keahlian</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Bentuk Reward / Penghargaan *
                  </label>
                  <select
                    value={bentukReward}
                    onChange={(e) => setBentukReward(e.target.value as BentukReward)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="Uang Tunai / Bonus">Uang Tunai / Bonus</option>
                    <option value="Piagam & Plakat Penghargaan">Piagam & Plakat Penghargaan</option>
                    <option value="Promosi Jabatan / Kenaikan Golongan">Promosi Jabatan / Kenaikan Golongan</option>
                    <option value="Voucher / Hadiah Barang">Voucher / Hadiah Barang</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              {/* Tanggal Penghargaan */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Tanggal Penghargaan *
                </label>
                <input
                  type="date"
                  value={tanggalPenghargaan}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  required
                />
              </div>

              {/* Perhitungan Hadiah / Bonus: Dikalikan Hari Kerja Sesuai Rekap Absensi */}
              {bentukReward === 'Uang Tunai / Bonus' && (
                <div className="p-4 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-emerald-600" />
                      Rumus Perhitungan Bonus Prestasi (Dikalikan Hari Kerja Absensi)
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isPerHariMode}
                          onChange={(e) => setIsPerHariMode(e.target.checked)}
                          className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                        />
                        <span>Multiplikasi Hari Kerja</span>
                      </label>
                    </div>
                  </div>

                  {isPerHariMode ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Nominal Hadiah / Bonus per Hari Kerja (Rp) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="5000"
                          value={nominalPerHari}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setNominalPerHari(val);
                            setNominalBonus(val * jumlahHariKerja);
                          }}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                          placeholder="50000"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Jumlah Hari Kerja (Sesuai Rekap Absensi) *
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="1"
                            max="31"
                            value={jumlahHariKerja}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setJumlahHariKerja(val);
                              setNominalBonus(nominalPerHari * val);
                            }}
                            className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                            required
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                            Hari
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Nominal Bonus Tetap (Rp)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="50000"
                        value={nominalBonus}
                        onChange={(e) => setNominalBonus(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Summary calculation box */}
                  <div className="p-3 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">Hasil Perhitungan Tambahan Bonus Prestasi:</span>
                      <div className="font-mono text-slate-600 dark:text-slate-400 font-medium">
                        {isPerHariMode ? `${formatRupiah(nominalPerHari)} × ${jumlahHariKerja} Hari Kerja` : 'Nominal Tetap'}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">
                        {formatRupiah(isPerHariMode ? (nominalPerHari * jumlahHariKerja) : nominalBonus)}
                      </span>
                      <span className="block text-[9px] font-bold text-emerald-700 dark:text-emerald-400">
                        Masuk Rekap & Slip Gaji
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Pemberi Penghargaan & Nomor Piagam */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Pihak Pemberi Penghargaan
                  </label>
                  <input
                    type="text"
                    value={pemberiPenghargaan}
                    onChange={(e) => setPemberiPenghargaan(e.target.value)}
                    placeholder="Contoh: Direksi PT. Global Industri"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Nomor Piagam / Sertifikat
                  </label>
                  <input
                    type="text"
                    value={nomorPiagam}
                    onChange={(e) => setNomorPiagam(e.target.value)}
                    placeholder="Contoh: PIAGAM/HRD/2026/08/105"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Deskripsi & Dampak Positif */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Uraian Prestasi & Alasan Pemberian Penghargaan
                </label>
                <textarea
                  rows={2}
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  placeholder="Jelaskan alasan dan pencapaian detail dari karyawan..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Dampak Positif bagi Perusahaan
                </label>
                <textarea
                  rows={2}
                  value={dampakPositif}
                  onChange={(e) => setDampakPositif(e.target.value)}
                  placeholder="Contoh: Mempercepat alur proses pengepakan hingga 20% tanpa cacat mutu..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalAddOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-black uppercase tracking-wider bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
                >
                  {editingRecord ? 'Simpan Perubahan' : 'Simpan & Terbitkan Penghargaan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Piagam Penghargaan Resmi (Print-Ready) */}
      {previewPiagam && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden my-8 border-4 border-amber-400 relative">
            
            {/* Top action toolbar (hidden on print) */}
            <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <span className="text-xs font-black uppercase tracking-wider">Preview Piagam Penghargaan Resmi</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Cetak Piagam
                </button>
                <button
                  onClick={() => setPreviewPiagam(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Piagam Body (A4 Landscape / Printable ratio) */}
            <div className="p-10 md:p-14 bg-gradient-to-b from-amber-50/50 via-white to-amber-50/30 text-center relative border-8 border-double border-amber-300 m-3 rounded-xl">
              {/* Corner Ornaments */}
              <div className="absolute top-3 left-3 text-amber-500"><Medal className="w-8 h-8" /></div>
              <div className="absolute top-3 right-3 text-amber-500"><Medal className="w-8 h-8" /></div>
              <div className="absolute bottom-3 left-3 text-amber-500"><Star className="w-8 h-8" /></div>
              <div className="absolute bottom-3 right-3 text-amber-500"><Star className="w-8 h-8" /></div>

              {/* Company Header */}
              <div className="mb-6">
                <h4 className="text-sm font-black text-amber-800 uppercase tracking-widest">
                  {companyProfile.namaPerusahaan || 'PT. GLOBAL INDUSTRI SEJAHTERA'}
                </h4>
                <p className="text-[11px] text-slate-500 tracking-wide font-medium">
                  {companyProfile.alamat || 'Kawasan Industri Modern, Jakarta - Indonesia'}
                </p>
                <div className="w-24 h-0.5 bg-amber-500 mx-auto my-3" />
              </div>

              {/* Piagam Title */}
              <div className="mb-6">
                <h2 className="text-3xl md:text-4xl font-serif font-black tracking-wider text-slate-900 uppercase">
                  Piagam Penghargaan
                </h2>
                <p className="text-xs font-mono font-bold text-amber-700 tracking-widest mt-1">
                  NO: {previewPiagam.nomorPiagam || 'PIAGAM/HRD/2026/01'}
                </p>
              </div>

              <p className="text-xs text-slate-600 italic mb-3 font-serif">
                Dengan bangga dan penuh apresiasi, Manajemen Perusahaan menganugerahkan penghargaan kepada:
              </p>

              {/* Recipient Box */}
              <div className="my-5 py-3 border-y-2 border-amber-300 max-w-lg mx-auto">
                <h3 className="text-2xl md:text-3xl font-black text-slate-900 tracking-wide">
                  {previewPiagam.nama}
                </h3>
                <p className="text-xs font-bold text-slate-600 tracking-wider uppercase mt-1">
                  NIK: {previewPiagam.nik} • {previewPiagam.jabatan} - {previewPiagam.departemen}
                </p>
              </div>

              <p className="text-sm font-serif text-slate-700 max-w-xl mx-auto leading-relaxed mt-4">
                Atas dedikasi prima, integritas kerja, dan prestasi luar biasa dalam kategori:
              </p>

              <div className="my-3">
                <span className="inline-block bg-amber-100 text-amber-900 px-4 py-1.5 rounded-full text-sm font-black tracking-wide border border-amber-300">
                  ★ {previewPiagam.judulPrestasi} ★
                </span>
              </div>

              {previewPiagam.deskripsi && (
                <p className="text-xs text-slate-600 max-w-lg mx-auto italic mb-4">
                  "{previewPiagam.deskripsi}"
                </p>
              )}

              {previewPiagam.nominalBonus && previewPiagam.nominalBonus > 0 && (
                <p className="text-xs font-bold text-emerald-700 mb-6">
                  Disertai Apresiasi Reward: {previewPiagam.bentukReward} senilai {formatRupiah(previewPiagam.nominalBonus)}
                </p>
              )}

              {/* Signatures */}
              <div className="mt-10 pt-6 grid grid-cols-2 gap-8 max-w-xl mx-auto text-center">
                <div>
                  <p className="text-[11px] text-slate-500">Diberikan pada tanggal,</p>
                  <p className="text-xs font-bold text-slate-800">{formatIndonesianDate(previewPiagam.tanggalPenghargaan)}</p>
                  <div className="h-16 flex items-end justify-center">
                    <span className="text-[11px] text-slate-400 italic">( Tanda Tangan )</span>
                  </div>
                  <div className="w-36 h-px bg-slate-800 mx-auto mt-1" />
                  <p className="text-xs font-black text-slate-900 uppercase mt-1">Manajer HRD & GA</p>
                </div>

                <div>
                  <p className="text-[11px] text-slate-500">Mengetahui & Mengesahkan,</p>
                  <p className="text-xs font-bold text-slate-800">{previewPiagam.pemberiPenghargaan}</p>
                  <div className="h-16 flex items-end justify-center">
                    <span className="text-[11px] text-slate-400 italic">( Tanda Tangan & Cap )</span>
                  </div>
                  <div className="w-36 h-px bg-slate-800 mx-auto mt-1" />
                  <p className="text-xs font-black text-slate-900 uppercase mt-1">Direktur Utama</p>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
