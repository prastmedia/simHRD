import React, { useState, useMemo } from 'react';
import { useApp } from './AppContext';
import { LeaveRecord, LeaveCategory } from '../types';
import { formatIndonesianDate } from '../utils';
import { 
  CalendarDays, 
  Plus, 
  Search, 
  Filter, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Edit, 
  Trash2, 
  FileSpreadsheet, 
  UserCheck, 
  X, 
  Settings, 
  FileText, 
  Check, 
  Paperclip,
  Info
} from 'lucide-react';

export default function CutiView() {
  const { 
    leaveRecords, 
    addLeaveRecord, 
    updateLeaveRecord, 
    deleteLeaveRecord,
    leaveCategories,
    addLeaveCategory,
    updateLeaveCategory,
    deleteLeaveCategory,
    employees, 
    currentUser,
    confirmDelete
  } = useApp();

  const isKaryawan = currentUser.role === 'Karyawan';

  // Active Main Sub-Tab: 'records' = Daftar Karyawan Cuti, 'master' = Master Kategori Cuti
  const [activeSubTab, setActiveSubTab] = useState<'records' | 'master'>('records');

  // Record Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    new Date().toISOString().substring(0, 7) // YYYY-MM
  );

  // Leave Record Modal State
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<LeaveRecord | null>(null);

  // Leave Category Modal State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<LeaveCategory | null>(null);

  // Record Form State
  const [recordFormData, setRecordFormData] = useState({
    nik: '',
    kategoriCutiId: '',
    tanggalMulai: new Date().toISOString().split('T')[0],
    tanggalSelesai: new Date().toISOString().split('T')[0],
    alasan: '',
    status: 'Disetujui' as 'Disetujui' | 'Pending' | 'Ditolak',
  });

  // Category Form State
  const [categoryFormData, setCategoryFormData] = useState({
    kode: '',
    nama: '',
    kuotaHari: 12,
    potongKuotaTahunan: true,
    potongGaji: false,
    butuhLampiran: false,
    deskripsi: '',
  });

  // Calculate Days helper
  const calculateDays = (start: string, end: string): number => {
    if (!start || !end) return 1;
    const startDate = new Date(start);
    const endDate = new Date(end);
    const diffTime = endDate.getTime() - startDate.getTime();
    if (diffTime < 0) return 0;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
    return diffDays;
  };

  const calculatedDays = useMemo(() => {
    return calculateDays(recordFormData.tanggalMulai, recordFormData.tanggalSelesai);
  }, [recordFormData.tanggalMulai, recordFormData.tanggalSelesai]);

  // Open Record Modal Add
  const handleOpenAddRecordModal = () => {
    setSelectedRecord(null);
    const defaultEmp = isKaryawan 
      ? employees.find(e => e.nik === currentUser.nik) || employees[0]
      : employees[0];

    const defaultCategory = leaveCategories[0];
    const todayStr = new Date().toISOString().split('T')[0];

    setRecordFormData({
      nik: defaultEmp ? defaultEmp.nik : '',
      kategoriCutiId: defaultCategory ? defaultCategory.id : '',
      tanggalMulai: todayStr,
      tanggalSelesai: todayStr,
      alasan: '',
      status: isKaryawan ? 'Pending' : 'Disetujui',
    });
    setIsRecordModalOpen(true);
  };

  // Open Record Modal Edit
  const handleOpenEditRecordModal = (record: LeaveRecord) => {
    setSelectedRecord(record);
    setRecordFormData({
      nik: record.nik,
      kategoriCutiId: record.kategoriCutiId,
      tanggalMulai: record.tanggalMulai,
      tanggalSelesai: record.tanggalSelesai,
      alasan: record.alasan,
      status: record.status,
    });
    setIsRecordModalOpen(true);
  };

  // Submit Record
  const handleRecordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find(e => e.nik === recordFormData.nik);
    if (!emp) {
      alert('Karyawan tidak ditemukan!');
      return;
    }

    const cat = leaveCategories.find(c => c.id === recordFormData.kategoriCutiId) || leaveCategories[0];
    const jumlahHari = calculatedDays;

    if (jumlahHari <= 0) {
      alert('Tanggal selesai tidak boleh sebelum tanggal mulai!');
      return;
    }

    if (selectedRecord) {
      updateLeaveRecord({
        ...selectedRecord,
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        kategoriCutiId: cat.id,
        kategoriCutiNama: cat.nama,
        tanggalMulai: recordFormData.tanggalMulai,
        tanggalSelesai: recordFormData.tanggalSelesai,
        jumlahHari,
        alasan: recordFormData.alasan,
        status: recordFormData.status,
        disetujuiOleh: recordFormData.status === 'Disetujui' ? (currentUser.nama || 'Admin') : undefined,
      });
    } else {
      addLeaveRecord({
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        kategoriCutiId: cat.id,
        kategoriCutiNama: cat.nama,
        tanggalMulai: recordFormData.tanggalMulai,
        tanggalSelesai: recordFormData.tanggalSelesai,
        jumlahHari,
        sisaKuotaSaatIni: cat.kuotaHari - jumlahHari,
        alasan: recordFormData.alasan,
        status: recordFormData.status,
        disetujuiOleh: recordFormData.status === 'Disetujui' ? (currentUser.nama || 'Admin') : undefined,
        createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
      });
    }

    setIsRecordModalOpen(false);
  };

  // Quick Change Status Approval
  const handleQuickStatusChange = (record: LeaveRecord, newStatus: 'Disetujui' | 'Ditolak') => {
    updateLeaveRecord({
      ...record,
      status: newStatus,
      disetujuiOleh: newStatus === 'Disetujui' ? currentUser.nama : undefined
    });
  };

  // Open Category Modal Add
  const handleOpenAddCategoryModal = () => {
    setSelectedCategory(null);
    setCategoryFormData({
      kode: `CT-0${leaveCategories.length + 1}`,
      nama: '',
      kuotaHari: 12,
      potongKuotaTahunan: true,
      potongGaji: false,
      butuhLampiran: false,
      deskripsi: '',
    });
    setIsCategoryModalOpen(true);
  };

  // Open Category Modal Edit
  const handleOpenEditCategoryModal = (cat: LeaveCategory) => {
    setSelectedCategory(cat);
    setCategoryFormData({
      kode: cat.kode,
      nama: cat.nama,
      kuotaHari: cat.kuotaHari,
      potongKuotaTahunan: cat.potongKuotaTahunan,
      potongGaji: cat.potongGaji,
      butuhLampiran: cat.butuhLampiran,
      deskripsi: cat.deskripsi,
    });
    setIsCategoryModalOpen(true);
  };

  // Submit Category
  const handleCategorySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryFormData.nama.trim()) {
      alert('Nama kategori cuti wajib diisi!');
      return;
    }

    if (selectedCategory) {
      updateLeaveCategory({
        ...selectedCategory,
        kode: categoryFormData.kode,
        nama: categoryFormData.nama,
        kuotaHari: Number(categoryFormData.kuotaHari),
        potongKuotaTahunan: categoryFormData.potongKuotaTahunan,
        potongGaji: categoryFormData.potongGaji,
        butuhLampiran: categoryFormData.butuhLampiran,
        deskripsi: categoryFormData.deskripsi,
      });
    } else {
      addLeaveCategory({
        kode: categoryFormData.kode,
        nama: categoryFormData.nama,
        kuotaHari: Number(categoryFormData.kuotaHari),
        potongKuotaTahunan: categoryFormData.potongKuotaTahunan,
        potongGaji: categoryFormData.potongGaji,
        butuhLampiran: categoryFormData.butuhLampiran,
        deskripsi: categoryFormData.deskripsi,
      });
    }

    setIsCategoryModalOpen(false);
  };

  // Filtered Leave Records
  const filteredRecords = useMemo(() => {
    return leaveRecords.filter(rec => {
      // Role check for Karyawan
      if (isKaryawan && currentUser.nik && rec.nik !== currentUser.nik) {
        return false;
      }

      const matchSearch = 
        rec.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.nik.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.jabatan.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.kategoriCutiNama.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.alasan.toLowerCase().includes(searchTerm.toLowerCase());

      const matchMonth = selectedMonth 
        ? ((rec.tanggalMulai || '').startsWith(selectedMonth) || (rec.tanggalSelesai || '').startsWith(selectedMonth))
        : true;

      const matchStatus = statusFilter === 'ALL' ? true : rec.status === statusFilter;
      const matchCategory = categoryFilter === 'ALL' ? true : rec.kategoriCutiId === categoryFilter;

      return matchSearch && matchMonth && matchStatus && matchCategory;
    }).sort((a, b) => new Date(b.tanggalMulai || 0).getTime() - new Date(a.tanggalMulai || 0).getTime());
  }, [leaveRecords, searchTerm, selectedMonth, statusFilter, categoryFilter, isKaryawan, currentUser]);

  // Metrics Summary
  const metrics = useMemo(() => {
    const recordsInMonth = leaveRecords.filter(r => {
      if (isKaryawan && currentUser.nik && r.nik !== currentUser.nik) return false;
      return selectedMonth ? ((r.tanggalMulai || '').startsWith(selectedMonth) || (r.tanggalSelesai || '').startsWith(selectedMonth)) : true;
    });

    const approvedInMonth = recordsInMonth.filter(r => r.status === 'Disetujui');
    const totalHariTerambil = approvedInMonth.reduce((acc, r) => acc + r.jumlahHari, 0);
    const pendingCount = recordsInMonth.filter(r => r.status === 'Pending').length;
    const karyawanCutiCount = new Set(approvedInMonth.map(r => r.nik)).size;

    return {
      totalHariTerambil,
      pendingCount,
      karyawanCutiCount,
      totalKategori: leaveCategories.length
    };
  }, [leaveRecords, leaveCategories, selectedMonth, isKaryawan, currentUser]);

  // Export CSV
  const handleExportCSV = () => {
    if (filteredRecords.length === 0) {
      alert('Tidak ada data untuk diekspor!');
      return;
    }

    const headers = ['No', 'NIK', 'Nama Karyawan', 'Jabatan', 'Kategori Cuti', 'Tanggal Mulai', 'Tanggal Selesai', 'Jumlah Hari', 'Status', 'Disetujui Oleh', 'Alasan Cuti'];
    const rows = filteredRecords.map((r, i) => [
      i + 1,
      `"${r.nik}"`,
      `"${r.nama}"`,
      `"${r.jabatan}"`,
      `"${r.kategoriCutiNama}"`,
      r.tanggalMulai,
      r.tanggalSelesai,
      r.jumlahHari,
      r.status,
      `"${r.disetujuiOleh || '-'}"`,
      `"${r.alasan.replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Daftar_Cuti_Karyawan_${selectedMonth || 'Semua'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-12 animate-fade-in">
      
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-700 dark:from-teal-950 dark:via-slate-900 dark:to-emerald-950 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-8">
          <CalendarDays className="w-64 h-64 text-white" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-400/20 border border-teal-300/30 text-teal-100 text-xs font-bold uppercase tracking-wider mb-2">
              <CalendarDays className="w-3.5 h-3.5 text-teal-300" />
              Sistem Manajemen Cuti & Izin Karyawan
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Manajemen Cuti & Master Kategori
            </h2>
            <p className="text-teal-100/90 text-xs sm:text-sm mt-1 max-w-xl">
              Pengelolaan pengajuan cuti karyawan, verifikasi kuota tahunan, penetapan aturan potong gaji/kuota, dan master kategori cuti perusahaan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {activeSubTab === 'records' && (
              <>
                <button
                  onClick={handleExportCSV}
                  className="px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-all border border-white/20 backdrop-blur-sm flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <FileSpreadsheet className="w-4 h-4 text-teal-200" /> Export CSV
                </button>
                <button
                  onClick={handleOpenAddRecordModal}
                  className="px-5 py-2.5 bg-white text-teal-900 hover:bg-teal-50 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-md hover:shadow-lg transform active:scale-95"
                >
                  <Plus className="w-4.5 h-4.5 text-teal-600 stroke-[3]" />
                  {isKaryawan ? 'Ajukan Cuti' : 'Catat Cuti Karyawan'}
                </button>
              </>
            )}

            {activeSubTab === 'master' && !isKaryawan && (
              <button
                onClick={handleOpenAddCategoryModal}
                className="px-5 py-2.5 bg-white text-teal-900 hover:bg-teal-50 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-pointer shadow-md hover:shadow-lg transform active:scale-95"
              >
                <Plus className="w-4.5 h-4.5 text-teal-600 stroke-[3]" />
                Tambah Kategori Cuti Baru
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Navigation Sub-Tabs Toggle */}
      <div className="flex items-center gap-2 bg-slate-200/70 dark:bg-slate-800/80 p-1.5 rounded-2xl w-fit">
        <button
          onClick={() => setActiveSubTab('records')}
          className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'records'
              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          Daftar Karyawan Cuti ({leaveRecords.length})
        </button>

        <button
          onClick={() => setActiveSubTab('master')}
          className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'master'
              ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Settings className="w-4 h-4" />
          Master Kategori Cuti ({leaveCategories.length})
        </button>
      </div>

      {/* SUB-TAB 1: DAFTAR KARYAWAN CUTI */}
      {activeSubTab === 'records' && (
        <div className="space-y-6">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-teal-500/10 text-teal-600 dark:text-teal-400 rounded-xl">
                <CalendarDays className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Hari Cuti Terambil</p>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {metrics.totalHariTerambil} <span className="text-xs font-normal text-slate-500">Hari</span>
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Periode {selectedMonth || 'Semua'}</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl">
                <UserCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Karyawan Cuti</p>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {metrics.karyawanCutiCount} <span className="text-xs font-normal text-slate-500">Orang</span>
                </h4>
                <p className="text-[10px] text-teal-600 dark:text-teal-400 mt-0.5 font-medium">Status Disetujui</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Approval</p>
                <h4 className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                  {metrics.pendingCount} <span className="text-xs font-normal text-slate-500">Pengajuan</span>
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Menunggu konfirmasi atasan</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
              <div className="p-3 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-xl">
                <Settings className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Kategori Cuti</p>
                <h4 className="text-xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                  {metrics.totalKategori} <span className="text-xs font-normal text-slate-500">Master Aturan</span>
                </h4>
                <p className="text-[10px] text-slate-400 mt-0.5">Telah dikonfigurasi HR</p>
              </div>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            
            {/* Search */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Cari NIK, Nama Karyawan, Alasan..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-500 font-semibold placeholder:text-slate-400 shadow-xs"
              />
            </div>

            {/* Filters Group */}
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              {/* Month picker */}
              <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded-xl text-xs shadow-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-transparent text-slate-900 dark:text-white text-xs font-bold focus:outline-none cursor-pointer"
                />
              </div>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-teal-500 cursor-pointer shadow-xs"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Status</option>
                <option value="Disetujui" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Disetujui</option>
                <option value="Pending" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Pending</option>
                <option value="Ditolak" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Ditolak</option>
              </select>

              {/* Category Filter */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-teal-500 cursor-pointer shadow-xs"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Kategori Cuti</option>
                {leaveCategories.map(cat => (
                  <option key={cat.id} value={cat.id} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{cat.nama}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Table Section */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-teal-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Daftar Karyawan Ambil Cuti ({filteredRecords.length})
                </h3>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-950/80 text-[11px] uppercase font-bold text-slate-500 border-b border-slate-200/80 dark:border-slate-800">
                    <th className="py-3 px-4">No</th>
                    <th className="py-3 px-4">Karyawan</th>
                    <th className="py-3 px-4">Kategori Cuti</th>
                    <th className="py-3 px-4">Rentang Tanggal</th>
                    <th className="py-3 px-4">Jumlah Hari</th>
                    <th className="py-3 px-4">Status Approval</th>
                    <th className="py-3 px-4">Alasan Cuti</th>
                    <th className="py-3 px-4 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <CalendarDays className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                          <p className="font-semibold text-slate-500">Tidak ada data karyawan cuti ditemukan.</p>
                          <p className="text-[11px] text-slate-400">Coba ubah filter pencarian atau kata kunci.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((rec, index) => (
                      <tr key={rec.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3 px-4 font-mono text-slate-400">{index + 1}</td>
                        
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
                          <span className="font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2.5 py-1 rounded-lg border border-teal-200 dark:border-teal-800">
                            {rec.kategoriCutiNama}
                          </span>
                        </td>

                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white font-mono">
                            {formatIndonesianDate(rec.tanggalMulai)}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                            s/d {formatIndonesianDate(rec.tanggalSelesai)}
                          </div>
                        </td>

                        <td className="py-3 px-4">
                          <span className="font-extrabold font-mono text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                            {rec.jumlahHari} Hari
                          </span>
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
                          <p className="text-slate-700 dark:text-slate-300 text-xs line-clamp-2" title={rec.alasan}>
                            {rec.alasan || '-'}
                          </p>
                        </td>

                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-1.5">
                            {!isKaryawan && rec.status === 'Pending' && (
                              <>
                                <button
                                  onClick={() => handleQuickStatusChange(rec, 'Disetujui')}
                                  title="Setujui Cuti"
                                  className="p-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 dark:bg-emerald-900/50 dark:hover:bg-emerald-800 dark:text-emerald-300 rounded-lg transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleQuickStatusChange(rec, 'Ditolak')}
                                  title="Tolak Cuti"
                                  className="p-1.5 bg-red-100 hover:bg-red-200 text-red-700 dark:bg-red-900/50 dark:hover:bg-red-800 dark:text-red-300 rounded-lg transition-colors cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => handleOpenEditRecordModal(rec)}
                              title="Edit Pengajuan Cuti"
                              className="p-1.5 text-slate-500 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                            {(!isKaryawan || rec.status === 'Pending') && (
                              <button
                                onClick={() => {
                                  confirmDelete({
                                    title: 'Hapus Pengajuan Cuti',
                                    itemName: `${rec.nama} (${rec.kategoriCutiNama}) — ${rec.tanggalMulai} s/d ${rec.tanggalSelesai}`,
                                    message: `Apakah Anda yakin ingin menghapus catatan cuti untuk ${rec.nama}? Data pengajuan cuti ini akan dihapus secara permanen.`,
                                    confirmButtonText: 'Hapus Catatan Cuti',
                                    onConfirm: () => {
                                      deleteLeaveRecord(rec.id);
                                    }
                                  });
                                }}
                                title="Hapus Record Cuti"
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

      {/* SUB-TAB 2: MASTER KATEGORI CUTI */}
      {activeSubTab === 'master' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-teal-600" /> Master Aturan & Kategori Cuti Perusahaan
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Atur jenis cuti, kuota hari per tahun, serta konsekuensi potong kuota tahunan atau potong gaji harian.
              </p>
            </div>

            {!isKaryawan && (
              <button
                onClick={handleOpenAddCategoryModal}
                className="px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                Tambah Kategori Baru
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {leaveCategories.map((cat) => (
              <div 
                key={cat.id} 
                className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-4 group"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-teal-50 text-teal-700 dark:bg-teal-950/80 dark:text-teal-300 border border-teal-200 dark:border-teal-800/80 mb-1.5">
                        {cat.kode}
                      </span>
                      <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {cat.nama}
                      </h4>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-2xl font-black font-mono text-teal-600 dark:text-teal-400">
                        {cat.kuotaHari}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 block -mt-1">Hari/Tahun</span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">
                    {cat.deskripsi || 'Tidak ada deskripsi rincian.'}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span>Potong Kuota Tahunan:</span>
                      <span className={`font-bold ${cat.potongKuotaTahunan ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}`}>
                        {cat.potongKuotaTahunan ? 'Ya (Mengurangi Hak 12 Hari)' : 'Tidak (Cuti Khusus)'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span>Potong Gaji Harian:</span>
                      <span className={`font-bold ${cat.potongGaji ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {cat.potongGaji ? 'Ya (Unpaid Leave)' : 'Tidak (Cuti Dibayar)'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span>Wajib Lampiran Dokumen:</span>
                      <span className={`font-bold ${cat.butuhLampiran ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`}>
                        {cat.butuhLampiran ? 'Ya (Misal: Surat Dokter)' : 'Tidak Wajib'}
                      </span>
                    </div>
                  </div>
                </div>

                {!isKaryawan && (
                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                    <button
                      onClick={() => handleOpenEditCategoryModal(cat)}
                      className="px-3 py-1.5 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950 hover:text-teal-600 text-slate-700 dark:text-slate-300 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Edit className="w-3.5 h-3.5" /> Edit Rule
                    </button>
                    <button
                      onClick={() => {
                        confirmDelete({
                          title: 'Hapus Kategori Cuti Master',
                          itemName: `${cat.nama} (${cat.kode})`,
                          message: `Apakah Anda yakin ingin menghapus master kategori cuti "${cat.nama}"?`,
                          confirmButtonText: 'Hapus Kategori Cuti',
                          onConfirm: () => {
                            deleteLeaveCategory(cat.id);
                          }
                        });
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Add/Edit Record Cuti */}
      {isRecordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <form onSubmit={handleRecordSubmit} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <CalendarDays className="w-5 h-5 text-teal-600" />
                {selectedRecord ? 'Edit Record Cuti Karyawan' : (isKaryawan ? 'Pengajuan Cuti Karyawan' : 'Pencatatan Cuti Karyawan')}
              </h3>
              <button
                type="button"
                onClick={() => setIsRecordModalOpen(false)}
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
                  value={recordFormData.nik}
                  onChange={(e) => setRecordFormData(prev => ({ ...prev, nik: e.target.value }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-semibold focus:outline-none focus:border-teal-500 disabled:opacity-60"
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.nik}>
                      {emp.nik} - {emp.nama} ({emp.jabatan})
                    </option>
                  ))}
                </select>
              </div>

              {/* Select Category */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Kategori / Jenis Cuti *</label>
                <select
                  value={recordFormData.kategoriCutiId}
                  onChange={(e) => setRecordFormData(prev => ({ ...prev, kategoriCutiId: e.target.value }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-bold focus:outline-none focus:border-teal-500 cursor-pointer"
                >
                  {leaveCategories.map(cat => (
                    <option key={cat.id} value={cat.id}>
                      [{cat.kode}] {cat.nama} (Kuota: {cat.kuotaHari} Hari)
                    </option>
                  ))}
                </select>
              </div>

              {/* Tanggal Mulai & Selesai */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Tanggal Mulai Cuti *</label>
                  <input
                    type="date"
                    required
                    value={recordFormData.tanggalMulai}
                    onChange={(e) => setRecordFormData(prev => ({ ...prev, tanggalMulai: e.target.value }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Tanggal Selesai Cuti *</label>
                  <input
                    type="date"
                    required
                    value={recordFormData.tanggalSelesai}
                    onChange={(e) => setRecordFormData(prev => ({ ...prev, tanggalSelesai: e.target.value }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              {/* Calculated Days Preview Box */}
              <div className="p-3 bg-teal-50/80 dark:bg-teal-950/40 rounded-xl border border-teal-200/80 dark:border-teal-800/80 flex items-center justify-between text-xs">
                <div>
                  <span className="text-teal-900 dark:text-teal-200 font-extrabold block">Durasi Cuti: {calculatedDays} Hari Kerja</span>
                  <span className="text-[11px] text-teal-700 dark:text-teal-300">Otomatis dihitung dari rentang tanggal</span>
                </div>
              </div>

              {/* Status Approval */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Status Approval *</label>
                <select
                  disabled={isKaryawan}
                  value={recordFormData.status}
                  onChange={(e) => setRecordFormData(prev => ({ ...prev, status: e.target.value as any }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-bold focus:outline-none focus:border-teal-500 disabled:opacity-60 cursor-pointer"
                >
                  <option value="Disetujui">Disetujui</option>
                  <option value="Pending">Pending Approval</option>
                  <option value="Ditolak">Ditolak</option>
                </select>
              </div>

              {/* Alasan Cuti */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Alasan / Keterangan Cuti *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="e.g. Acara keluarga di kampung halaman / Keperluan mendesak..."
                  value={recordFormData.alasan}
                  onChange={(e) => setRecordFormData(prev => ({ ...prev, alasan: e.target.value }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>

            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsRecordModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" /> Simpan Cuti
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Add/Edit Master Kategori Cuti */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in">
          <form onSubmit={handleCategorySubmit} className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-teal-600" />
                {selectedCategory ? 'Edit Kategori Cuti' : 'Tambah Kategori Cuti Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Kode Cuti *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. CT-01"
                    value={categoryFormData.kode}
                    onChange={(e) => setCategoryFormData(prev => ({ ...prev, kode: e.target.value }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono font-bold focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Nama Kategori Cuti *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cuti Tahunan / Cuti Sakit"
                    value={categoryFormData.nama}
                    onChange={(e) => setCategoryFormData(prev => ({ ...prev, nama: e.target.value }))}
                    className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-bold focus:outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Kuota Hari per Tahun *</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={categoryFormData.kuotaHari}
                  onChange={(e) => setCategoryFormData(prev => ({ ...prev, kuotaHari: Number(e.target.value) }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
                />
              </div>

              {/* Checkboxes Rule Options */}
              <div className="space-y-2 bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={categoryFormData.potongKuotaTahunan}
                    onChange={(e) => setCategoryFormData(prev => ({ ...prev, potongKuotaTahunan: e.target.checked }))}
                    className="w-4 h-4 text-teal-600 rounded focus:ring-teal-500 cursor-pointer"
                  />
                  <span>Kurangi / Potong Kuota Tahunan Karyawan (12 Hari)</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={categoryFormData.potongGaji}
                    onChange={(e) => setCategoryFormData(prev => ({ ...prev, potongGaji: e.target.checked }))}
                    className="w-4 h-4 text-teal-600 rounded focus:ring-teal-500 cursor-pointer"
                  />
                  <span className="text-red-600 dark:text-red-400 font-bold">Potong Gaji Harian (Unpaid Leave / Di Luar Tanggungan)</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={categoryFormData.butuhLampiran}
                    onChange={(e) => setCategoryFormData(prev => ({ ...prev, butuhLampiran: e.target.checked }))}
                    className="w-4 h-4 text-teal-600 rounded focus:ring-teal-500 cursor-pointer"
                  />
                  <span>Memerlukan Lampiran Dokumen (Surat Dokter / Dokumen Pendukung)</span>
                </label>
              </div>

              {/* Deskripsi */}
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Deskripsi & Ketentuan *</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Hak cuti tahunan berbayar karyawan reguler..."
                  value={categoryFormData.deskripsi}
                  onChange={(e) => setCategoryFormData(prev => ({ ...prev, deskripsi: e.target.value }))}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-teal-500"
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
                className="px-5 py-2 text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white rounded-xl shadow-md cursor-pointer flex items-center gap-1.5"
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
