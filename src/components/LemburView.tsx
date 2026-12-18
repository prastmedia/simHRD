import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from './AppContext';
import { OvertimeRecord, OvertimeCategory } from '../types';
import { formatIndonesianDate, formatRupiah } from '../utils';
import { CurrencyInput } from './CurrencyInput';
import { 
  Zap, 
  Plus, 
  Search, 
  Calendar, 
  Clock, 
  DollarSign, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Edit, 
  Trash2, 
  FileSpreadsheet, 
  UserCheck, 
  X,
  Sliders,
  Users,
  Settings,
  Layers,
  Info,
  Check,
  Shield,
  Briefcase
} from 'lucide-react';

export default function LemburView() {
  const { 
    overtimeRecords, 
    addOvertimeRecord, 
    updateOvertimeRecord, 
    deleteOvertimeRecord, 
    employees, 
    currentUser, 
    payrollParameters,
    updatePayrollParameters,
    workSchedule,
    confirmDelete
  } = useApp();

  const isKaryawan = currentUser.role === 'Karyawan';

  // Primary Tab Navigation: 'daftar_karyawan' | 'parameter_gaji'
  const [activeTab, setActiveTab] = useState<'daftar_karyawan' | 'parameter_gaji'>('daftar_karyawan');

  // ==========================================
  // TAB 1: DAFTAR KARYAWAN LEMBUR STATE
  // ==========================================
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [jenisFilter, setJenisFilter] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    new Date().toISOString().substring(0, 7) // YYYY-MM
  );

  // Modal State for Overtime Records
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<OvertimeRecord | null>(null);

  // Categories list from system parameters
  const overtimeCategories = useMemo(() => {
    if (payrollParameters.overtimeCategories && payrollParameters.overtimeCategories.length > 0) {
      return payrollParameters.overtimeCategories;
    }
    // Fallback standard 4 categories
    return [
      {
        id: 'cat_perintah_lembur',
        kode: 'LMB-PRT',
        nama: 'Kategori Perintah Lembur',
        tipe: 'Perintah Lembur' as const,
        tarifPerJam: payrollParameters.tarifLembur || 20000,
        keterangan: 'Lembur berdasarkan surat perintah kerja / atasan pada hari kerja biasa',
        isSystemDefault: true
      },
      {
        id: 'cat_lembur_libur',
        kode: 'LMB-LBR',
        nama: 'Lembur Hari Libur',
        tipe: 'Hari Libur' as const,
        tarifPerJam: payrollParameters.tarifLemburHariLibur || 50000,
        keterangan: 'Lembur pada hari libur nasional atau akhir pekan (Sabtu/Minggu)',
        isSystemDefault: true
      },
      {
        id: 'cat_lembur_istirahat',
        kode: 'LMB-IST',
        nama: 'Lembur Jam Istirahat',
        tipe: 'Istirahat' as const,
        tarifPerJam: 25000,
        keterangan: 'Pekerjaan yang dilakukan saat periode sela jam istirahat kerja (Minimal 30 Menit)',
        isSystemDefault: true,
        minimalDurasiMenit: workSchedule?.regulasiKhusus?.minimalDurasiLemburIstirahatMenit || 30
      },
      {
        id: 'cat_lembur_lainnya',
        kode: 'LMB-LNN',
        nama: 'Lembur Lainnya',
        tipe: 'Lainnya' as const,
        tarifPerJam: 30000,
        keterangan: 'Penugasan lembur mendadak / proyek khusus di luar jam standar',
        isSystemDefault: true
      }
    ];
  }, [payrollParameters]);

  // Form State for Adding / Editing Overtime Record
  const [formData, setFormData] = useState({
    nik: '',
    tanggal: new Date().toISOString().split('T')[0],
    jamMulai: '17:00',
    jamSelesai: '20:00',
    kategoriId: overtimeCategories[0]?.id || 'cat_perintah_lembur',
    jenisLembur: overtimeCategories[0]?.nama || 'Kategori Perintah Lembur',
    tarifPerJam: overtimeCategories[0]?.tarifPerJam || 20000,
    keterangan: '',
    status: 'Disetujui' as 'Disetujui' | 'Pending' | 'Ditolak',
  });

  // Calculate hours difference helper
  const calculateTotalHours = (start: string, end: string): number => {
    if (!start || !end) return 0;
    const [sH, sM] = start.split(':').map(Number);
    const [eH, eM] = end.split(':').map(Number);
    let startMin = sH * 60 + sM;
    let endMin = eH * 60 + eM;
    if (endMin < startMin) {
      endMin += 24 * 60; // Cross midnight
    }
    const diff = (endMin - startMin) / 60;
    return Number(Math.max(0, diff).toFixed(1));
  };

  const calculatedTotalJam = useMemo(() => {
    return calculateTotalHours(formData.jamMulai, formData.jamSelesai);
  }, [formData.jamMulai, formData.jamSelesai]);

  const calculatedTotalBiaya = useMemo(() => {
    return Math.round(calculatedTotalJam * formData.tarifPerJam);
  }, [calculatedTotalJam, formData.tarifPerJam]);

  // Open Modal Add Record
  const handleOpenAddModal = () => {
    setSelectedRecord(null);
    const defaultEmp = isKaryawan 
      ? employees.find(e => e.nik === currentUser.nik) || employees[0]
      : employees[0];

    const todayStr = new Date().toISOString().split('T')[0];
    const initialCat = overtimeCategories[0] || {
      id: 'cat_perintah_lembur',
      nama: 'Kategori Perintah Lembur',
      tarifPerJam: 20000
    };

    setFormData({
      nik: defaultEmp ? defaultEmp.nik : '',
      tanggal: todayStr,
      jamMulai: '17:00',
      jamSelesai: '20:00',
      kategoriId: initialCat.id,
      jenisLembur: initialCat.nama,
      tarifPerJam: initialCat.tarifPerJam,
      keterangan: '',
      status: isKaryawan ? 'Pending' : 'Disetujui',
    });
    setIsModalOpen(true);
  };

  // Open Modal Edit Record
  const handleOpenEditModal = (record: OvertimeRecord) => {
    setSelectedRecord(record);
    const matchedCat = overtimeCategories.find(c => c.id === record.kategoriLemburId || c.nama === record.jenisLembur);

    setFormData({
      nik: record.nik,
      tanggal: record.tanggal,
      jamMulai: record.jamMulai,
      jamSelesai: record.jamSelesai,
      kategoriId: matchedCat ? matchedCat.id : (overtimeCategories[0]?.id || ''),
      jenisLembur: record.jenisLembur,
      tarifPerJam: record.tarifPerJam,
      keterangan: record.keterangan,
      status: record.status,
    });
    setIsModalOpen(true);
  };

  // Submit Overtime Record Modal
  const handleSubmitRecord = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find(e => e.nik === formData.nik);
    if (!emp) {
      alert('Karyawan tidak ditemukan!');
      return;
    }

    const totalJam = calculatedTotalJam;
    if (totalJam <= 0) {
      alert('Jam lembur harus lebih besar dari 0!');
      return;
    }

    const totalBiaya = calculatedTotalBiaya;

    if (selectedRecord) {
      updateOvertimeRecord({
        ...selectedRecord,
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        tanggal: formData.tanggal,
        jamMulai: formData.jamMulai,
        jamSelesai: formData.jamSelesai,
        totalJam,
        jenisLembur: formData.jenisLembur,
        kategoriLemburId: formData.kategoriId,
        tarifPerJam: Number(formData.tarifPerJam),
        totalBiaya,
        keterangan: formData.keterangan,
        status: formData.status,
        disetujuiOleh: formData.status === 'Disetujui' ? (currentUser.nama || 'Admin') : undefined,
      });
    } else {
      addOvertimeRecord({
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        tanggal: formData.tanggal,
        jamMulai: formData.jamMulai,
        jamSelesai: formData.jamSelesai,
        totalJam,
        jenisLembur: formData.jenisLembur,
        kategoriLemburId: formData.kategoriId,
        tarifPerJam: Number(formData.tarifPerJam),
        totalBiaya,
        keterangan: formData.keterangan,
        status: formData.status,
        disetujuiOleh: formData.status === 'Disetujui' ? (currentUser.nama || 'Admin') : undefined,
        createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
      });
    }

    setIsModalOpen(false);
  };

  // Quick Status Change Approval
  const handleQuickStatusChange = (record: OvertimeRecord, newStatus: 'Disetujui' | 'Ditolak') => {
    updateOvertimeRecord({
      ...record,
      status: newStatus,
      disetujuiOleh: newStatus === 'Disetujui' ? currentUser.nama : undefined
    });
  };

  // Filtered Records
  const filteredRecords = useMemo(() => {
    return overtimeRecords.filter(rec => {
      if (isKaryawan && currentUser.nik && rec.nik !== currentUser.nik) {
        return false;
      }

      const matchSearch = 
        rec.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.nik.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.jabatan.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.keterangan.toLowerCase().includes(searchTerm.toLowerCase());

      const matchMonth = selectedMonth ? rec.tanggal.startsWith(selectedMonth) : true;
      const matchStatus = statusFilter === 'ALL' ? true : rec.status === statusFilter;
      const matchJenis = jenisFilter === 'ALL' ? true : (rec.jenisLembur === jenisFilter || rec.kategoriLemburId === jenisFilter);

      return matchSearch && matchMonth && matchStatus && matchJenis;
    }).sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime());
  }, [overtimeRecords, searchTerm, selectedMonth, statusFilter, jenisFilter, isKaryawan, currentUser]);

  // Metrics Summary
  const metrics = useMemo(() => {
    const recordsInMonth = overtimeRecords.filter(r => {
      if (isKaryawan && currentUser.nik && r.nik !== currentUser.nik) return false;
      return selectedMonth ? r.tanggal.startsWith(selectedMonth) : true;
    });

    const approvedInMonth = recordsInMonth.filter(r => r.status === 'Disetujui');
    const totalJam = approvedInMonth.reduce((acc, r) => acc + r.totalJam, 0);
    const totalBiaya = approvedInMonth.reduce((acc, r) => acc + r.totalBiaya, 0);
    const pendingCount = recordsInMonth.filter(r => r.status === 'Pending').length;
    const totalKaryawanLembur = new Set(approvedInMonth.map(r => r.nik)).size;

    return {
      totalJam,
      totalBiaya,
      pendingCount,
      totalKaryawanLembur
    };
  }, [overtimeRecords, selectedMonth, isKaryawan, currentUser]);

  // Export CSV
  const handleExportCSV = () => {
    if (filteredRecords.length === 0) {
      alert('Tidak ada data untuk diekspor!');
      return;
    }

    const headers = ['No', 'NIK', 'Nama Karyawan', 'Jabatan', 'Tanggal', 'Jam Mulai', 'Jam Selesai', 'Total Jam', 'Kategori / Jenis Lembur', 'Tarif/Jam (Rp)', 'Total Biaya (Rp)', 'Status', 'Disetujui Oleh', 'Keterangan'];
    const rows = filteredRecords.map((r, i) => [
      i + 1,
      `"${r.nik}"`,
      `"${r.nama}"`,
      `"${r.jabatan}"`,
      r.tanggal,
      r.jamMulai,
      r.jamSelesai,
      r.totalJam,
      `"${r.jenisLembur}"`,
      r.tarifPerJam,
      r.totalBiaya,
      r.status,
      `"${r.disetujuiOleh || '-'}"`,
      `"${r.keterangan.replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Daftar_Karyawan_Lembur_${selectedMonth || 'Semua'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // =========================================================================
  // TAB 2: PENGATURAN PARAMETER GAJI LEMBUR STATE (DYNAMICAL ADD / DELETE)
  // =========================================================================
  const [editableCategories, setEditableCategories] = useState<OvertimeCategory[]>([]);
  const [categorySuccessMsg, setCategorySuccessMsg] = useState('');

  // Form for Adding / Editing Category Modal
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<OvertimeCategory | null>(null);

  const [catFormData, setCatFormData] = useState({
    kode: '',
    nama: '',
    tipe: 'Perintah Lembur' as 'Perintah Lembur' | 'Hari Libur' | 'Istirahat' | 'Lainnya',
    tarifPerJam: 20000,
    keterangan: '',
    minimalDurasiMenit: 30
  });

  // Sync editable categories from payrollParameters on tab load / parameter update
  useEffect(() => {
    setEditableCategories(overtimeCategories);
  }, [overtimeCategories]);

  // Open Add New Category Form
  const handleOpenAddCategoryModal = () => {
    setEditingCategory(null);
    const nextNum = editableCategories.length + 1;
    setCatFormData({
      kode: `LMB-${nextNum < 10 ? '0' + nextNum : nextNum}`,
      nama: '',
      tipe: 'Perintah Lembur',
      tarifPerJam: 25000,
      keterangan: '',
      minimalDurasiMenit: 30
    });
    setIsCategoryModalOpen(true);
  };

  // Open Edit Category Modal
  const handleOpenEditCategoryModal = (cat: OvertimeCategory) => {
    setEditingCategory(cat);
    setCatFormData({
      kode: cat.kode,
      nama: cat.nama,
      tipe: cat.tipe,
      tarifPerJam: cat.tarifPerJam,
      keterangan: cat.keterangan,
      minimalDurasiMenit: cat.minimalDurasiMenit || (cat.tipe === 'Istirahat' ? 30 : 0)
    });
    setIsCategoryModalOpen(true);
  };

  // Save Category (Add or Update)
  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catFormData.nama.trim()) {
      alert('Nama kategori lembur wajib diisi!');
      return;
    }

    let updatedList: OvertimeCategory[];

    if (editingCategory) {
      updatedList = editableCategories.map(c => 
        c.id === editingCategory.id
          ? {
              ...c,
              kode: catFormData.kode.trim().toUpperCase(),
              nama: catFormData.nama.trim(),
              tipe: catFormData.tipe,
              tarifPerJam: Number(catFormData.tarifPerJam),
              keterangan: catFormData.keterangan.trim(),
              minimalDurasiMenit: Number(catFormData.minimalDurasiMenit) || 30
            }
          : c
      );
    } else {
      const newCategory: OvertimeCategory = {
        id: `cat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        kode: catFormData.kode.trim().toUpperCase() || `LMB-CUSTOM`,
        nama: catFormData.nama.trim(),
        tipe: catFormData.tipe,
        tarifPerJam: Number(catFormData.tarifPerJam),
        keterangan: catFormData.keterangan.trim(),
        isSystemDefault: false,
        minimalDurasiMenit: Number(catFormData.minimalDurasiMenit) || 30
      };
      updatedList = [...editableCategories, newCategory];
    }

    setEditableCategories(updatedList);
    
    // Save to global parameters
    const updatedParams = {
      ...payrollParameters,
      overtimeCategories: updatedList,
      tarifLembur: updatedList.find(c => c.tipe === 'Perintah Lembur')?.tarifPerJam || payrollParameters.tarifLembur,
      tarifLemburHariLibur: updatedList.find(c => c.tipe === 'Hari Libur')?.tarifPerJam || payrollParameters.tarifLemburHariLibur,
    };
    updatePayrollParameters(updatedParams);

    setIsCategoryModalOpen(false);
    setCategorySuccessMsg(`Kategori "${catFormData.nama}" berhasil disimpan!`);
    setTimeout(() => setCategorySuccessMsg(''), 4000);
  };

  // Delete Category Manually (Kurang secara manual)
  const handleDeleteCategory = (catId: string) => {
    const targetCat = editableCategories.find(c => c.id === catId);
    if (!targetCat) return;

    if (editableCategories.length <= 1) {
      alert('Minimal harus tersisa 1 kategori lembur!');
      return;
    }

    confirmDelete({
      title: 'Hapus Kategori Lembur',
      itemName: `${targetCat.nama} (${targetCat.kode})`,
      message: `Apakah Anda yakin ingin menghapus kategori lembur "${targetCat.nama}"? Tindakan ini akan menghapus kategori lembur dari parameter sistem.`,
      confirmButtonText: 'Hapus Kategori',
      onConfirm: () => {
        const updatedList = editableCategories.filter(c => c.id !== catId);
        setEditableCategories(updatedList);

        const updatedParams = {
          ...payrollParameters,
          overtimeCategories: updatedList,
        };
        updatePayrollParameters(updatedParams);
        setCategorySuccessMsg(`Kategori "${targetCat.nama}" berhasil dihapus.`);
        setTimeout(() => setCategorySuccessMsg(''), 4000);
      }
    });
  };

  // Quick Rate update handler for inline table change
  const handleInlineRateChange = (id: string, newRate: number) => {
    const updatedList = editableCategories.map(c => c.id === id ? { ...c, tarifPerJam: newRate } : c);
    setEditableCategories(updatedList);
  };

  // Save all category parameter changes
  const handleSaveAllCategoryParameters = () => {
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Manajer' && currentUser.role !== 'Direktur') {
      alert('Akses Ditolak: Anda tidak memiliki wewenang untuk mengubah parameter gaji lembur!');
      return;
    }

    const updatedParams = {
      ...payrollParameters,
      overtimeCategories: editableCategories,
      tarifLembur: editableCategories.find(c => c.tipe === 'Perintah Lembur')?.tarifPerJam || payrollParameters.tarifLembur,
      tarifLemburHariLibur: editableCategories.find(c => c.tipe === 'Hari Libur')?.tarifPerJam || payrollParameters.tarifLemburHariLibur,
    };

    updatePayrollParameters(updatedParams);
    setCategorySuccessMsg('Semua parameter gaji lembur berhasil diperbarui!');
    setTimeout(() => setCategorySuccessMsg(''), 4000);
  };

  return (
    <div className="space-y-5 pb-12 animate-fade-in" id="manajemen-lembur-view-root">
      
      {/* Header Banner & Main Module Tabs Switcher */}
      <div className="bg-gradient-to-r from-amber-700 via-amber-600 to-amber-800 dark:from-amber-950 dark:via-slate-900 dark:to-amber-900 rounded-2xl p-5 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-8">
          <Zap className="w-64 h-64 text-white" />
        </div>
        
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-100 text-[11px] font-bold uppercase tracking-wider mb-2">
              <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
              Sistem Manajemen Overtime & Remunerasi
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase">
              Manajemen Lembur
            </h1>
            <p className="text-amber-100/90 text-xs sm:text-sm mt-1 max-w-2xl leading-relaxed">
              Modul pengelolaan daftar karyawan lembur dan pengaturan parameter gaji lembur (kategori perintah lembur, lembur hari libur, lembur istirahat, dan lembur lainnya).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activeTab === 'daftar_karyawan' ? (
              <>
                <button
                  onClick={handleExportCSV}
                  className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all border border-white/20 backdrop-blur-sm flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <FileSpreadsheet className="w-4 h-4 text-amber-200" /> Export CSV
                </button>
                <button
                  onClick={handleOpenAddModal}
                  className="px-5 py-2.5 bg-white text-amber-950 hover:bg-amber-50 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-md hover:shadow-lg transform active:scale-95"
                >
                  <Plus className="w-4.5 h-4.5 text-amber-600 stroke-[3]" />
                  {isKaryawan ? 'Ajukan Lembur' : 'Tambah Karyawan Lembur'}
                </button>
              </>
            ) : (
              <button
                onClick={handleOpenAddCategoryModal}
                className="px-5 py-2.5 bg-white text-amber-950 hover:bg-amber-50 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-md hover:shadow-lg transform active:scale-95"
              >
                <Plus className="w-4.5 h-4.5 text-amber-600 stroke-[3]" />
                Tambah Kategori Lembur Manual
              </button>
            )}
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-4 mt-4 border-t border-amber-500/40 relative z-10">
          <button
            type="button"
            onClick={() => setActiveTab('daftar_karyawan')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              activeTab === 'daftar_karyawan'
                ? 'bg-white text-amber-950 shadow-md ring-2 ring-white/50'
                : 'bg-black/20 text-amber-100 hover:bg-black/30 border border-amber-400/30'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Daftar Karyawan Lembur</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
              activeTab === 'daftar_karyawan' ? 'bg-amber-100 text-amber-900' : 'bg-white/20 text-white'
            }`}>
              {overtimeRecords.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('parameter_gaji')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
              activeTab === 'parameter_gaji'
                ? 'bg-white text-amber-950 shadow-md ring-2 ring-white/50'
                : 'bg-black/20 text-amber-100 hover:bg-black/30 border border-amber-400/30'
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Pengaturan Parameter Gaji Lembur</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
              activeTab === 'parameter_gaji' ? 'bg-amber-100 text-amber-900' : 'bg-white/20 text-white'
            }`}>
              {editableCategories.length} Kategori
            </span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: DAFTAR KARYAWAN LEMBUR                                             */}
      {/* ========================================================================= */}
      {activeTab === 'daftar_karyawan' && (
        <div className="space-y-4">
          
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Jam Lembur</p>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5 font-mono">
                  {metrics.totalJam} <span className="text-xs font-normal text-slate-500 font-sans">Jam</span>
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Periode {selectedMonth || 'Semua'}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
                <DollarSign className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Upah Lembur</p>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5 font-mono">
                  {formatRupiah(metrics.totalBiaya)}
                </h4>
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5 font-medium">Status Disetujui</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Karyawan Lembur</p>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5 font-mono">
                  {metrics.totalKaryawanLembur} <span className="text-xs font-normal text-slate-500 font-sans">Orang</span>
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Tercatat aktif lembur</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Approval</p>
                <h4 className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 font-mono">
                  {metrics.pendingCount} <span className="text-xs font-normal text-slate-500 font-sans">Pengajuan</span>
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Memerlukan persetujuan</p>
              </div>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Cari NIK, Nama Karyawan, Tugas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 font-semibold placeholder:text-slate-400 shadow-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded-xl text-xs shadow-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-transparent text-slate-900 dark:text-white text-xs font-bold focus:outline-none cursor-pointer"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500 cursor-pointer shadow-xs"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Status</option>
                <option value="Disetujui" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Disetujui</option>
                <option value="Pending" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Pending</option>
                <option value="Ditolak" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Ditolak</option>
              </select>

              <select
                value={jenisFilter}
                onChange={(e) => setJenisFilter(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500 cursor-pointer shadow-xs"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Kategori Lembur</option>
                {overtimeCategories.map(cat => (
                  <option key={cat.id} value={cat.nama} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{cat.nama} ({cat.kode})</option>
                ))}
              </select>
            </div>
          </div>

          {/* Table Section */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Daftar Karyawan Lembur ({filteredRecords.length})
                </h3>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-950/80 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                    <th className="py-3 px-4">No</th>
                    <th className="py-3 px-4">Tanggal & Waktu</th>
                    <th className="py-3 px-4">Karyawan</th>
                    <th className="py-3 px-4">Durasi Jam</th>
                    <th className="py-3 px-4">Kategori & Rate</th>
                    <th className="py-3 px-4">Total Upah</th>
                    <th className="py-3 px-4">Status Approval</th>
                    <th className="py-3 px-4">Uraian Pekerjaan</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Zap className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                          <p className="font-semibold text-slate-500">Tidak ada data karyawan lembur ditemukan.</p>
                          <p className="text-[11px] text-slate-400">Silakan tambahkan data penugasan lembur baru.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((rec, index) => (
                      <tr key={rec.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400">{index + 1}</td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white font-mono">
                            {formatIndonesianDate(rec.tanggal)}
                          </div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3 text-amber-500" />
                            <span>{rec.jamMulai} - {rec.jamSelesai} WIB</span>
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{rec.nama}</span>
                            <span className="text-[10px] px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded font-mono font-medium">
                              {rec.nik}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{rec.jabatan}</div>
                        </td>

                        <td className="py-3 px-4">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-extrabold font-mono text-xs border border-amber-200 dark:border-amber-800">
                            {rec.totalJam} Jam
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {rec.jenisLembur}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {formatRupiah(rec.tarifPerJam)}/jam
                          </div>
                        </td>

                        <td className="py-3 px-4 font-extrabold font-mono text-emerald-600 dark:text-emerald-400 text-sm">
                          {formatRupiah(rec.totalBiaya)}
                        </td>

                        <td className="py-3 px-4">
                          {rec.status === 'Disetujui' && (
                            <div>
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                <CheckCircle2 className="w-3 h-3" /> Disetujui
                              </span>
                              {rec.disetujuiOleh && (
                                <div className="text-[9px] text-slate-400 mt-0.5">Oleh: {rec.disetujuiOleh}</div>
                              )}
                            </div>
                          )}
                          {rec.status === 'Pending' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              <AlertCircle className="w-3 h-3" /> Pending
                            </span>
                          )}
                          {rec.status === 'Ditolak' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-[10px] font-bold">
                              <XCircle className="w-3 h-3" /> Ditolak
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 max-w-xs">
                          <p className="text-slate-700 dark:text-slate-300 text-xs line-clamp-2" title={rec.keterangan}>
                            {rec.keterangan || '-'}
                          </p>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {!isKaryawan && rec.status === 'Pending' && (
                              <>
                                <button
                                  onClick={() => handleQuickStatusChange(rec, 'Disetujui')}
                                  title="Setujui Lembur"
                                  className="p-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 dark:bg-emerald-900/50 dark:hover:bg-emerald-800 dark:text-emerald-300 rounded-lg transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleQuickStatusChange(rec, 'Ditolak')}
                                  title="Tolak Lembur"
                                  className="p-1.5 bg-red-100 hover:bg-red-200 text-red-700 dark:bg-red-900/50 dark:hover:bg-red-800 dark:text-red-300 rounded-lg transition-colors cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => handleOpenEditModal(rec)}
                              title="Edit Penugasan Lembur"
                              className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            {(!isKaryawan || rec.status === 'Pending') && (
                              <button
                                onClick={() => {
                                  confirmDelete({
                                    title: 'Hapus Catatan Lembur',
                                    itemName: `${rec.nama} (${rec.nik}) — Tanggal ${formatIndonesianDate(rec.tanggal)}`,
                                    message: `Apakah Anda yakin ingin menghapus catatan lembur (${rec.totalJam} jam) untuk ${rec.nama}? Data lembur ini akan dihapus secara permanen.`,
                                    confirmButtonText: 'Hapus Data Lembur',
                                    onConfirm: () => {
                                      deleteOvertimeRecord(rec.id);
                                    }
                                  });
                                }}
                                title="Hapus Lembur"
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PENGATURAN PARAMETER GAJI LEMBUR                                   */}
      {/* ========================================================================= */}
      {activeTab === 'parameter_gaji' && (
        <div className="space-y-4">
          
          {categorySuccessMsg && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>{categorySuccessMsg}</span>
            </div>
          )}

          {/* Module Banner Description */}
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-500" />
                Modul Pengaturan Parameter Gaji Lembur
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Modul pengaturan parameter gaji lembur terdiri atas <strong>kategori perintah lembur</strong>, <strong>lembur hari libur</strong>, <strong>lembur istirahat</strong>, dan <strong>lembur lainnya</strong> yang dapat ditambah dan dikurangi secara manual.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenAddCategoryModal}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Tambah Kategori Manual</span>
              </button>

              <button
                type="button"
                onClick={handleSaveAllCategoryParameters}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan Parameter</span>
              </button>
            </div>
          </div>

          {/* Categories Grid Display */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {editableCategories.map((cat, index) => {
              let badgeBg = 'bg-amber-500/10 text-amber-600 border-amber-500/20';
              if (cat.tipe === 'Perintah Lembur') badgeBg = 'bg-blue-500/10 text-blue-600 border-blue-500/20';
              if (cat.tipe === 'Hari Libur') badgeBg = 'bg-purple-500/10 text-purple-600 border-purple-500/20';
              if (cat.tipe === 'Istirahat') badgeBg = 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';

              return (
                <div 
                  key={cat.id} 
                  className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-3 relative hover:border-amber-500/40 transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 font-mono font-black text-xs flex items-center justify-center shrink-0 border border-amber-500/20">
                        {index + 1}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
                            {cat.nama}
                          </h3>
                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 font-bold">
                            {cat.kode}
                          </span>
                        </div>
                        <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${badgeBg}`}>
                          Kelompok: {cat.tipe}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditCategoryModal(cat)}
                        title="Edit Detail Kategori"
                        className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg cursor-pointer transition-colors"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat.id)}
                        title="Hapus Kategori Lembur"
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Hourly Rate Editor */}
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/80 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <label className="font-bold text-slate-700 dark:text-slate-300 uppercase text-[10px]">
                        Tarif Upah Per Jam (IDR)
                      </label>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-black">
                        {formatRupiah(cat.tarifPerJam)} / Jam
                      </span>
                    </div>

                    <CurrencyInput
                      value={cat.tarifPerJam}
                      onChange={(val) => handleInlineRateChange(cat.id, val)}
                      className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      showRupiahPreview={true}
                    />
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                    {cat.keterangan || 'Tidak ada deskripsi khusus untuk kategori ini.'}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Quick Notice Info */}
          <div className="p-4 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/80 rounded-2xl text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1 leading-relaxed">
              <p className="font-bold uppercase text-[11px] tracking-wider text-amber-950 dark:text-amber-100">
                Catatan Pengoperasian Modul Parameter Gaji Lembur:
              </p>
              <p>
                • Setiap perubahan nominal tarif per jam pada kategori lembur di atas akan secara otomatis digunakan sebagai acuan saat penambahan pencatatan lembur baru karyawan.
              </p>
              <p>
                • Anda dapat secara manual menambah kategori lembur baru (Tombol "Tambah Kategori Manual") atau menguraikan/menghapus kategori yang tidak digunakan (Tombol Hapus "Trash" pada kartu kategori).
              </p>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL ADD / EDIT RECORD LEMBUR                                            */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <form onSubmit={handleSubmitRecord} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Zap className="w-5 h-5 text-amber-500" />
                {selectedRecord ? 'Edit Penugasan Lembur' : (isKaryawan ? 'Pengajuan Lembur Karyawan' : 'Tambah Penugasan Lembur Karyawan')}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              
              {/* Select Employee */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Pilih Karyawan *</label>
                <select
                  disabled={isKaryawan}
                  value={formData.nik}
                  onChange={(e) => setFormData(prev => ({ ...prev, nik: e.target.value }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500 disabled:opacity-60 cursor-pointer"
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.nik}>
                      {emp.nik} - {emp.nama} ({emp.jabatan})
                    </option>
                  ))}
                </select>
              </div>

              {/* Tanggal & Kategori Lembur */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Tanggal Lembur *</label>
                  <input
                    type="date"
                    required
                    value={formData.tanggal}
                    onChange={(e) => setFormData(prev => ({ ...prev, tanggal: e.target.value }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Kategori Parameter Lembur *</label>
                  <select
                    value={formData.kategoriId}
                    onChange={(e) => {
                      const selectedCatId = e.target.value;
                      const matchedCat = overtimeCategories.find(c => c.id === selectedCatId);
                      if (matchedCat) {
                        setFormData(prev => ({
                          ...prev,
                          kategoriId: matchedCat.id,
                          jenisLembur: matchedCat.nama,
                          tarifPerJam: matchedCat.tarifPerJam
                        }));
                      }
                    }}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-amber-500 cursor-pointer"
                  >
                    {overtimeCategories.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {cat.nama} ({cat.kode}) - {formatRupiah(cat.tarifPerJam)}/jam
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Jam Mulai & Selesai */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Jam Mulai Lembur *</label>
                  <input
                    type="time"
                    required
                    value={formData.jamMulai}
                    onChange={(e) => setFormData(prev => ({ ...prev, jamMulai: e.target.value }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Jam Selesai Lembur *</label>
                  <input
                    type="time"
                    required
                    value={formData.jamSelesai}
                    onChange={(e) => setFormData(prev => ({ ...prev, jamSelesai: e.target.value }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Special Lembur Jam Istirahat Controls */}
              {(() => {
                const selectedCategory = overtimeCategories.find(c => c.id === formData.kategoriId);
                const isIstirahat = selectedCategory?.tipe === 'Istirahat' || selectedCategory?.id === 'cat_lembur_istirahat';
                if (!isIstirahat) return null;

                const [inH, inM] = (formData.jamMulai || '12:00').split(':').map(Number);
                const [outH, outM] = (formData.jamSelesai || '12:30').split(':').map(Number);
                const currentDurationMins = Math.max(0, (outH * 60 + outM) - (inH * 60 + inM));
                const minIstirahatMenit = selectedCategory?.minimalDurasiMenit || workSchedule?.regulasiKhusus?.minimalDurasiLemburIstirahatMenit || 30;

                const applyDurationMins = (mins: number) => {
                  const targetMins = Math.max(10, mins);
                  const endTotal = inH * 60 + inM + targetMins;
                  const endH = String(Math.floor(endTotal / 60) % 24).padStart(2, '0');
                  const endM = String(endTotal % 60).padStart(2, '0');
                  setFormData(prev => ({
                    ...prev,
                    jamSelesai: `${endH}:${endM}`
                  }));
                };

                return (
                  <div className="p-3.5 bg-purple-50 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800/60 rounded-xl space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-black text-purple-900 dark:text-purple-200">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                        Kategori Lembur Jam Istirahat (Minimal {minIstirahatMenit} Menit)
                      </span>
                      <span className="px-2 py-0.5 rounded bg-purple-200/80 dark:bg-purple-900 text-purple-900 dark:text-purple-200 font-mono text-[10px] uppercase font-bold">
                        Bisa Disetel Manual
                      </span>
                    </div>

                    <p className="text-[11px] text-purple-800 dark:text-purple-300 leading-tight">
                      Pilih preset durasi cepat lembur jam istirahat atau setel durasi secara manual dalam satuan menit:
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {[30, 45, 60, 90, 120].map(dur => (
                        <button
                          key={dur}
                          type="button"
                          onClick={() => applyDurationMins(dur)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer transition-all border ${
                            currentDurationMins === dur
                              ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                              : 'bg-white dark:bg-slate-900 text-purple-900 dark:text-purple-200 border-purple-200 dark:border-purple-800 hover:border-purple-500'
                          }`}
                        >
                          {dur}m ({dur / 60} Jam)
                        </button>
                      ))}

                      <div className="flex items-center gap-1.5 ml-auto">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Setel Manual:</span>
                        <input
                          type="number"
                          min="10"
                          max="300"
                          value={currentDurationMins}
                          onChange={(e) => applyDurationMins(Number(e.target.value))}
                          className="w-16 p-1 text-center bg-white dark:bg-slate-950 border border-purple-300 dark:border-purple-700 rounded-lg text-xs font-bold font-mono focus:outline-none focus:ring-1 focus:ring-purple-500"
                        />
                        <span className="text-xs text-slate-500 font-bold">Menit</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Preview Total Jam & Cost calculation box */}
              <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/40 rounded-xl border border-amber-200/80 dark:border-amber-800/80 flex items-center justify-between text-xs">
                <div>
                  <span className="text-amber-800 dark:text-amber-200 font-bold block">Durasi: {calculatedTotalJam} Jam</span>
                  <span className="text-[11px] text-amber-700 dark:text-amber-300 font-mono">Tarif: {formatRupiah(formData.tarifPerJam)} / jam</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold block uppercase tracking-wider">Estimasi Total Upah</span>
                  <span className="text-base font-black text-amber-900 dark:text-amber-100 font-mono">
                    {formatRupiah(calculatedTotalBiaya)}
                  </span>
                </div>
              </div>

              {/* Tarif Overwrite & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Tarif Per Jam (Rp) *</label>
                  <CurrencyInput
                    disabled={isKaryawan}
                    value={formData.tarifPerJam}
                    onChange={(val) => setFormData(prev => ({ ...prev, tarifPerJam: val }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-amber-500 disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Status Approval *</label>
                  <select
                    disabled={isKaryawan}
                    value={formData.status}
                    onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value as any }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-bold focus:outline-none focus:border-amber-500 disabled:opacity-60 cursor-pointer"
                  >
                    <option value="Disetujui">Disetujui</option>
                    <option value="Pending">Pending Approval</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                </div>
              </div>

              {/* Keterangan Tugas */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Rincian Tugas / Pekerjaan Lembur *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Menyelesaikan laporan rekap keuangan / pemeliharaan mesin produksi..."
                  value={formData.keterangan}
                  onChange={(e) => setFormData(prev => ({ ...prev, keterangan: e.target.value }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
                />
              </div>

            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Simpan Lembur
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL ADD / EDIT CATEGORY PARAMETER MANUAL                                */}
      {/* ========================================================================= */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <form onSubmit={handleSaveCategory} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-5 h-5 text-amber-500" />
                {editingCategory ? 'Edit Kategori Lembur' : 'Tambah Kategori Lembur Manual'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-3.5">
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                    Kode Kategori *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="LMB-01"
                    value={catFormData.kode}
                    onChange={(e) => setCatFormData(prev => ({ ...prev, kode: e.target.value }))}
                    className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                    Kelompok Kategori *
                  </label>
                  <select
                    value={catFormData.tipe}
                    onChange={(e) => setCatFormData(prev => ({ ...prev, tipe: e.target.value as any }))}
                    className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
                  >
                    <option value="Perintah Lembur">Perintah Lembur</option>
                    <option value="Hari Libur">Hari Libur</option>
                    <option value="Istirahat">Istirahat</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                  Nama Kategori Lembur *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Lembur Penugasan Khusus Event"
                  value={catFormData.nama}
                  onChange={(e) => setCatFormData(prev => ({ ...prev, nama: e.target.value }))}
                  className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                  Nominal Upah Per Jam (IDR) *
                </label>
                <CurrencyInput
                  value={catFormData.tarifPerJam}
                  onChange={(val) => setCatFormData(prev => ({ ...prev, tarifPerJam: val }))}
                  className="w-full p-2 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  showRupiahPreview={true}
                />
              </div>

              {/* Minimal Durasi Lembur Field */}
              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                  Minimal Durasi Lembur (Menit) {catFormData.tipe === 'Istirahat' && <span className="text-purple-600 dark:text-purple-400 font-extrabold">(Minimal 30 Menit - Istirahat)</span>}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="10"
                    max="300"
                    value={catFormData.minimalDurasiMenit}
                    onChange={(e) => setCatFormData(prev => ({ ...prev, minimalDurasiMenit: Number(e.target.value) }))}
                    className="w-full p-2 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="text-xs font-bold text-slate-500 shrink-0">Menit</span>
                </div>
                {catFormData.tipe === 'Istirahat' && (
                  <p className="text-[10px] text-purple-600 dark:text-purple-400 mt-1 font-semibold">
                    * Sesuai regulasi khusus, kategori lembur istirahat memiliki standar minimal 30 menit dari jam istirahat dan dapat disetel manual.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                  Keterangan / Aturan Ketentuan
                </label>
                <textarea
                  rows={3}
                  placeholder="Deskripsi peruntukan atau syarat pengajuan kategori lembur ini..."
                  value={catFormData.keterangan}
                  onChange={(e) => setCatFormData(prev => ({ ...prev, keterangan: e.target.value }))}
                  className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Simpan Kategori
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
