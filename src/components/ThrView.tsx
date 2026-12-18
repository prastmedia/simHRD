import React, { useState, useMemo } from 'react';
import { useApp } from './AppContext';
import { ThrPaymentRecord, Employee } from '../types';
import { isManagementOrDirector } from '../utils';
import { CurrencyInput } from './CurrencyInput';
import { 
  Gift, 
  Search, 
  Printer, 
  Download, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Edit3, 
  Calendar, 
  DollarSign, 
  Calculator, 
  Sparkles, 
  Check, 
  X, 
  Building2, 
  FileText,
  Filter,
  ShieldCheck,
  TrendingUp,
  User,
  BadgeCheck,
  Zap,
  Info
} from 'lucide-react';

export default function ThrView() {
  const { employees: allEmployees, companyProfile, payrollParameters, updatePayrollParameters, currentUser, speakText } = useApp();

  // Exclude Direksi & Staff Manajemen from general THR calculations (confidential to Payroll Staff Manajemen)
  const employees = useMemo(() => {
    return allEmployees.filter(emp => !isManagementOrDirector(emp.jabatan, emp));
  }, [allEmployees]);

  // State options
  const [periodeHariRaya, setPeriodeHariRaya] = useState<string>('THR Idul Fitri 2026');
  const [cutOffDate, setCutOffDate] = useState<string>('2026-03-20'); // Default Cut-off Hari Raya
  const [acuanGajiMode, setAcuanGajiMode] = useState<'Gaji Pokok' | 'UMR' | 'Mana Lebih Tinggi'>('Gaji Pokok');
  const [umrNominalInput, setUmrNominalInput] = useState<number>(payrollParameters.umrNominal || 4500000);
  const [showUmrSettingModal, setShowUmrSettingModal] = useState<boolean>(false);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | 'Full' | 'Prorata' | 'Lunas' | 'Belum'>('Semua');
  const [jabatanFilter, setJabatanFilter] = useState<string>('Semua');

  // Custom adjustments and payment statuses stored locally
  const [paymentStatuses, setPaymentStatuses] = useState<Record<string, 'Lunas' | 'Diproses' | 'Belum Dibayar'>>({});
  const [customBonuses, setCustomBonuses] = useState<Record<string, number>>({});
  const [customNotes, setCustomNotes] = useState<Record<string, string>>({});

  // Modals state
  const [selectedThrRecord, setSelectedThrRecord] = useState<ThrPaymentRecord | null>(null);
  const [showSlipModal, setShowSlipModal] = useState<boolean>(false);
  const [editingEmployee, setEditingEmployee] = useState<ThrPaymentRecord | null>(null);
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [tempBonusInput, setTempBonusInput] = useState<number>(0);
  const [tempNoteInput, setTempNoteInput] = useState<string>('');

  // Helper format rupiah
  const formatRupiah = (val: number) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(val || 0);
  };

  // Helper calculate days between join date and cut-off date
  const calculateMasaKerjaDays = (tanggalMasukStr: string, targetCutOffStr: string) => {
    if (!tanggalMasukStr) return 0;
    const joinDate = new Date(tanggalMasukStr);
    const cutOff = new Date(targetCutOffStr);
    
    if (isNaN(joinDate.getTime()) || isNaN(cutOff.getTime())) return 0;
    
    const diffTime = cutOff.getTime() - joinDate.getTime();
    const totalDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
    return totalDays;
  };

  // Helper format masa kerja string (e.g. 450 Hari (1 Thn 2 Bln))
  const formatMasaKerjaText = (totalHari: number) => {
    if (totalHari <= 0) return '0 Hari (Baru Masuk)';
    const years = Math.floor(totalHari / 365);
    const remainingDays = totalHari % 365;
    const months = Math.floor(remainingDays / 30);
    const days = remainingDays % 30;

    let text = `${totalHari} Hari`;
    const parts: string[] = [];
    if (years > 0) parts.push(`${years} Thn`);
    if (months > 0) parts.push(`${months} Bln`);
    if (years === 0 && months === 0) parts.push(`${days} Hari`);

    if (parts.length > 0) {
      text += ` (${parts.join(' ')})`;
    }
    return text;
  };

  // Unique list of jabatans for filtering
  const uniqueJabatans = useMemo(() => {
    const list = Array.from(new Set(employees.map(e => e.jabatan).filter(Boolean)));
    return ['Semua', ...list];
  }, [employees]);

  // Generate calculated THR records list
  const thrRecords = useMemo<ThrPaymentRecord[]>(() => {
    return employees.map((emp) => {
      const masaKerjaHari = calculateMasaKerjaDays(emp.tanggalMasuk, cutOffDate);
      const isFullOneYear = masaKerjaHari >= 365;
      const masaKerjaFormatted = formatMasaKerjaText(masaKerjaHari);

      // Determine basis gaji
      const umrVal = umrNominalInput || 4500000;
      let basisGajiNominal = emp.gajiPokok || 0;

      if (acuanGajiMode === 'UMR') {
        basisGajiNominal = umrVal;
      } else if (acuanGajiMode === 'Mana Lebih Tinggi') {
        basisGajiNominal = Math.max(emp.gajiPokok || 0, umrVal);
      }

      // Calculate base THR
      let nominalThr = 0;
      let rumusDeskripsi = '';

      if (isFullOneYear) {
        nominalThr = basisGajiNominal;
        rumusDeskripsi = `100% Full Masa Kerja (${masaKerjaHari} Hari >= 365 Hari)`;
      } else {
        // Rumus: (Masa kerja hari / 365) * Basis Gaji
        nominalThr = Math.round((masaKerjaHari / 365) * basisGajiNominal);
        rumusDeskripsi = `Prorata: (${masaKerjaHari} Hari / 365 Hari) × ${formatRupiah(basisGajiNominal)}`;
      }

      const bonusTambahan = customBonuses[emp.id] || 0;
      const totalDiterima = nominalThr + bonusTambahan;
      const statusPembayaran = paymentStatuses[emp.id] || 'Belum Dibayar';
      const catatan = customNotes[emp.id] || '';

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
        acuanGaji: acuanGajiMode,
        basisGajiNominal,
        rumusDeskripsi,
        nominalThr,
        bonusTambahan,
        totalDiterima,
        periodeHariRaya,
        tanggalPembayaran: cutOffDate,
        statusPembayaran,
        catatan
      };
    });
  }, [employees, cutOffDate, acuanGajiMode, umrNominalInput, periodeHariRaya, paymentStatuses, customBonuses, customNotes]);

  // Filtered THR records
  const filteredRecords = useMemo(() => {
    return thrRecords.filter((rec) => {
      // Search
      const matchSearch = 
        rec.nama.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.nik.toLowerCase().includes(searchTerm.toLowerCase()) ||
        rec.jabatan.toLowerCase().includes(searchTerm.toLowerCase());

      if (!matchSearch) return false;

      // Jabatan
      if (jabatanFilter !== 'Semua' && rec.jabatan !== jabatanFilter) return false;

      // Category
      if (categoryFilter === 'Full' && !rec.isFullOneYear) return false;
      if (categoryFilter === 'Prorata' && rec.isFullOneYear) return false;
      if (categoryFilter === 'Lunas' && rec.statusPembayaran !== 'Lunas') return false;
      if (categoryFilter === 'Belum' && rec.statusPembayaran === 'Lunas') return false;

      return true;
    });
  }, [thrRecords, searchTerm, jabatanFilter, categoryFilter]);

  // Summary statistics
  const totalAnggaranThr = useMemo(() => {
    return thrRecords.reduce((sum, r) => sum + r.totalDiterima, 0);
  }, [thrRecords]);

  const totalKaryawanFull = useMemo(() => {
    return thrRecords.filter(r => r.isFullOneYear).length;
  }, [thrRecords]);

  const totalKaryawanProrata = useMemo(() => {
    return thrRecords.filter(r => !r.isFullOneYear).length;
  }, [thrRecords]);

  const totalKaryawanLunas = useMemo(() => {
    return thrRecords.filter(r => r.statusPembayaran === 'Lunas').length;
  }, [thrRecords]);

  // Handlers
  const handleUpdatePaymentStatus = (empId: string, status: 'Lunas' | 'Diproses' | 'Belum Dibayar') => {
    setPaymentStatuses(prev => ({
      ...prev,
      [empId]: status
    }));
  };

  const handleMarkAllLunas = () => {
    if (window.confirm('Apakah Anda yakin ingin menandai status pembayaran THR LUNAS untuk SEMUA karyawan?')) {
      const updated: Record<string, 'Lunas' | 'Diproses' | 'Belum Dibayar'> = {};
      employees.forEach(e => {
        updated[e.id] = 'Lunas';
      });
      setPaymentStatuses(updated);
      speakText("Semua pembayaran THR karyawan telah ditandai Lunas.");
    }
  };

  const handleSaveUmrSetting = () => {
    updatePayrollParameters({
      ...payrollParameters,
      umrNominal: umrNominalInput
    });
    setShowUmrSettingModal(false);
    speakText("Nominal UMR daerah berhasil diperbarui.");
  };

  const handleOpenEditModal = (rec: ThrPaymentRecord) => {
    setEditingEmployee(rec);
    setTempBonusInput(rec.bonusTambahan || 0);
    setTempNoteInput(rec.catatan || '');
    setShowEditModal(true);
  };

  const handleSaveEditModal = () => {
    if (!editingEmployee) return;
    setCustomBonuses(prev => ({ ...prev, [editingEmployee.id]: tempBonusInput }));
    setCustomNotes(prev => ({ ...prev, [editingEmployee.id]: tempNoteInput }));
    setShowEditModal(false);
    speakText(`Data bonus & catatan THR untuk ${editingEmployee.nama} diperbarui.`);
  };

  const handlePrintSlip = (rec: ThrPaymentRecord) => {
    setSelectedThrRecord(rec);
    setShowSlipModal(true);
  };

  const handleTriggerPrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6" id="thr-view-wrapper">
      {/* Title Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-800 p-6 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 rounded-2xl flex items-center justify-center shrink-0 shadow-inner">
            <Gift className="w-6 h-6 animate-bounce" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-tight">
                Penghitungan & Pembayaran THR
              </h2>
              <span className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Depnaker No. 6/2016
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">
              Sistem Otomatisasi THR Keagamaan berdasarkan masa kerja presisi hari (&gt;= 1 tahun Full 100%, &lt; 1 tahun Prorata Hari/365).
            </p>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowUmrSettingModal(true)}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer border border-slate-300 dark:border-slate-600"
          >
            <DollarSign className="w-4 h-4 text-emerald-500" />
            Parameter UMR ({formatRupiah(umrNominalInput)})
          </button>

          <button
            type="button"
            onClick={handleMarkAllLunas}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            Tandai Semua Lunas
          </button>

          <button
            type="button"
            onClick={handleTriggerPrint}
            className="px-3.5 py-2 bg-slate-900 dark:bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm transition-all cursor-pointer border border-slate-700"
          >
            <Printer className="w-4 h-4 text-amber-400" />
            Cetak Rekap THR
          </button>
        </div>
      </div>

      {/* STATISTICAL SUMMARY CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Budget */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white p-5 rounded-2xl border border-slate-700 shadow-md flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-300 uppercase tracking-wider">Total Anggaran THR</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-black tracking-tight text-emerald-300">
              {formatRupiah(totalAnggaranThr)}
            </p>
            <p className="text-[10px] text-slate-400 font-medium mt-1">
              Diproyeksikan untuk {thrRecords.length} Karyawan Aktif
            </p>
          </div>
        </div>

        {/* Full 1 Year Recipient */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">THR Full (100%)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <BadgeCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-black text-slate-900 dark:text-white">{totalKaryawanFull}</p>
              <span className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">Orang</span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium mt-1">
              Masa kerja &gt;= 1 Tahun (365 Hari)
            </p>
          </div>
        </div>

        {/* Prorata Recipient */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">THR Prorata (&lt; 1 Thn)</span>
            <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <Calculator className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-black text-slate-900 dark:text-white">{totalKaryawanProrata}</p>
              <span className="text-xs font-extrabold text-sky-600 dark:text-sky-400">Orang</span>
            </div>
            <p className="text-[10px] text-slate-400 font-medium mt-1">
              Rumus Proporsional (Hari / 365) × Gaji/UMR
            </p>
          </div>
        </div>

        {/* Realization Progress */}
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status Realisasi</span>
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Zap className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-black text-slate-900 dark:text-white">{totalKaryawanLunas}</p>
              <span className="text-xs text-slate-400 font-bold">/ {thrRecords.length} Lunas</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-700 h-2 rounded-full overflow-hidden mt-2">
              <div 
                className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                style={{ width: `${thrRecords.length > 0 ? (totalKaryawanLunas / thrRecords.length) * 100 : 0}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* PARAMETERS & CONFIGURATION TOOLBAR */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider border-b border-slate-100 dark:border-slate-700/60 pb-3">
          <Calendar className="w-4 h-4 text-amber-500" />
          Parameter Acuan & Patokan Hari Raya
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Periode Hari Raya Name */}
          <div>
            <label className="block text-xs font-black uppercase text-slate-500 dark:text-slate-400 mb-1.5">
              Nama Periode Hari Raya
            </label>
            <select
              value={periodeHariRaya}
              onChange={(e) => setPeriodeHariRaya(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs"
            >
              <option value="THR Idul Fitri 2026" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">THR Idul Fitri 2026 (1447 H)</option>
              <option value="THR Natal 2026" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">THR Natal 2026</option>
              <option value="THR Imlek 2026" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">THR Imlek 2026</option>
              <option value="THR Tahun Baru 2026" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">THR Tahun Baru 2026</option>
            </select>
          </div>

          {/* Cut-Off Date */}
          <div>
            <label className="block text-xs font-black uppercase text-slate-500 dark:text-slate-400 mb-1.5 flex items-center justify-between">
              <span>Tanggal Patokan Cut-Off Hari Raya</span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">(Hari H Ref)</span>
            </label>
            <input
              type="date"
              value={cutOffDate}
              onChange={(e) => setCutOffDate(e.target.value)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs"
            />
          </div>

          {/* Basis Acuan Gaji */}
          <div>
            <label className="block text-xs font-black uppercase text-slate-500 dark:text-slate-400 mb-1.5">
              Acuan Penghitungan Basis THR
            </label>
            <select
              value={acuanGajiMode}
              onChange={(e) => setAcuanGajiMode(e.target.value as any)}
              className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-xs"
            >
              <option value="Gaji Pokok" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">1. Gaji Pokok Masing-masing Karyawan</option>
              <option value="UMR" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">2. UMR Daerah ({formatRupiah(umrNominalInput)})</option>
              <option value="Mana Lebih Tinggi" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">3. Mana Lebih Tinggi (MAX Gaji Pokok / UMR)</option>
            </select>
          </div>
        </div>

        {/* Rule Banner explanation */}
        <div className="bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 p-3 rounded-xl flex items-start gap-2 text-xs text-amber-900 dark:text-amber-300">
          <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="font-extrabold uppercase">Aturan Resmi Depnaker Permen No 6/2016:</strong> Masa Kerja dihitung sejak <span className="font-mono font-bold">Tanggal Masuk</span> sampai dengan <span className="font-mono font-bold">Tanggal Cut-off ({cutOffDate})</span>. Karyawan dengan masa kerja <span className="underline font-bold">&gt;= 365 Hari</span> menerima 100% Full THR. Karyawan dengan masa kerja <span className="underline font-bold">&lt; 365 Hari</span> dihitung prorata <span className="font-mono font-bold font-bold">(Total Hari / 365) × Basis Gaji</span>.
          </p>
        </div>
      </div>

      {/* FILTER & SEARCH BAR */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Cari Nama, NIK, Jabatan..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 placeholder:text-slate-400 shadow-xs"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-end">
          {/* Jabatan Filter */}
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={jabatanFilter}
              onChange={(e) => setJabatanFilter(e.target.value)}
              className="p-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white cursor-pointer shadow-xs"
            >
              {uniqueJabatans.map(j => (
                <option key={j} value={j} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{j === 'Semua' ? 'Semua Jabatan' : j}</option>
              ))}
            </select>
          </div>

          {/* Category Filter */}
          <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            {(['Semua', 'Full', 'Prorata', 'Lunas', 'Belum'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-amber-500 text-slate-950 font-black shadow-sm'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat === 'Full' ? '>= 1 Thn' : cat === 'Prorata' ? '< 1 Thn' : cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TABLE OF THR RECAP */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="p-3.5">Karyawan</th>
                <th className="p-3.5">Tgl Masuk</th>
                <th className="p-3.5">Masa Kerja</th>
                <th className="p-3.5">Kategori THR</th>
                <th className="p-3.5 text-right">Basis Acuan</th>
                <th className="p-3.5">Rumus Penghitungan</th>
                <th className="p-3.5 text-right">Nominal THR</th>
                <th className="p-3.5 text-center">Status Bayar</th>
                <th className="p-3.5 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
              {filteredRecords.length > 0 ? (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/30 transition-colors">
                    {/* Employee Info */}
                    <td className="p-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center font-bold text-slate-700 dark:text-slate-200 text-xs shrink-0">
                          {rec.nama.substring(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white leading-tight">{rec.nama}</p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] font-mono text-slate-400">{rec.nik}</span>
                            <span className="text-[10px] text-slate-400">•</span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">{rec.jabatan}</span>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Join Date */}
                    <td className="p-3.5 font-mono text-slate-600 dark:text-slate-300">
                      {rec.tanggalMasuk || '-'}
                    </td>

                    {/* Masa Kerja */}
                    <td className="p-3.5">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block">
                        {rec.masaKerjaFormatted}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {rec.masaKerjaHari} Hari Kerja
                      </span>
                    </td>

                    {/* Kategori Badge */}
                    <td className="p-3.5">
                      {rec.isFullOneYear ? (
                        <span className="inline-flex items-center gap-1 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[9px] font-black uppercase px-2 py-0.5 rounded-md">
                          <CheckCircle2 className="w-3 h-3" />
                          100% Full (&gt;= 1 Thn)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/30 text-[9px] font-black uppercase px-2 py-0.5 rounded-md">
                          <Clock className="w-3 h-3" />
                          Prorata ({rec.masaKerjaHari}/365 Hari)
                        </span>
                      )}
                    </td>

                    {/* Basis Nominal */}
                    <td className="p-3.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {formatRupiah(rec.basisGajiNominal)}
                    </td>

                    {/* Rumus Text */}
                    <td className="p-3.5 max-w-xs">
                      <p className="text-[11px] font-mono text-slate-600 dark:text-slate-300 leading-snug">
                        {rec.rumusDeskripsi}
                      </p>
                      {rec.bonusTambahan ? (
                        <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                          + Bonus THR: {formatRupiah(rec.bonusTambahan)}
                        </p>
                      ) : null}
                    </td>

                    {/* Nominal THR Diterima */}
                    <td className="p-3.5 text-right font-mono font-black text-emerald-600 dark:text-emerald-400 text-sm">
                      {formatRupiah(rec.totalDiterima)}
                    </td>

                    {/* Status Dropdown */}
                    <td className="p-3.5 text-center">
                      <select
                        value={rec.statusPembayaran}
                        onChange={(e) => handleUpdatePaymentStatus(rec.id, e.target.value as any)}
                        className={`p-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer border focus:outline-none ${
                          rec.statusPembayaran === 'Lunas'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                            : rec.statusPembayaran === 'Diproses'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
                            : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                        }`}
                      >
                        <option value="Belum Dibayar">Belum Dibayar</option>
                        <option value="Diproses">Diproses</option>
                        <option value="Lunas">Lunas ✅</option>
                      </select>
                    </td>

                    {/* Actions */}
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlePrintSlip(rec)}
                          title="Cetak Slip THR"
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg transition-all cursor-pointer border border-slate-200 dark:border-slate-600"
                        >
                          <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(rec)}
                          title="Edit Bonus / Catatan"
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg transition-all cursor-pointer border border-slate-200 dark:border-slate-600"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    <Gift className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                    <p className="text-xs font-bold uppercase">Tidak ada data karyawan yang cocok</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* UMR PARAMETER MODAL */}
      {showUmrSettingModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-emerald-500" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Pengaturan Parameter UMR Daerah
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowUmrSettingModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-500 dark:text-slate-400">
                Nilai UMR ini digunakan sebagai acuan alternatif penghitungan THR apabila memilih metode acuan UMR atau Mana Lebih Tinggi (MAX).
              </p>

              <div>
                <label className="block text-xs font-black uppercase text-slate-600 dark:text-slate-300 mb-1">
                  Nominal UMR Kabupaten / Kota (IDR)
                </label>
                <CurrencyInput
                  value={umrNominalInput}
                  onChange={(val) => setUmrNominalInput(val)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  showRupiahPreview={true}
                />
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                Pratinjau UMR: <strong className="text-emerald-600 dark:text-emerald-400">{formatRupiah(umrNominalInput)}</strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUmrSettingModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold uppercase"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveUmrSetting}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase shadow-sm"
              >
                Simpan UMR
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT BONUS MODAL */}
      {showEditModal && editingEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-amber-500" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                    Adjust Bonus THR Khusus
                  </h3>
                  <p className="text-[10px] text-slate-400">{editingEmployee.nama} ({editingEmployee.nik})</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <p className="text-slate-500 dark:text-slate-400">THR Pokok Terhitung:</p>
                <p className="font-mono font-black text-sm text-slate-900 dark:text-white">{formatRupiah(editingEmployee.nominalThr)}</p>
                <p className="text-[10px] text-slate-400 font-mono">{editingEmployee.rumusDeskripsi}</p>
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-600 dark:text-slate-300 mb-1">
                  Bonus / Apresiasi Tambahan THR (IDR)
                </label>
                <CurrencyInput
                  value={tempBonusInput}
                  onChange={(val) => setTempBonusInput(val)}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  showRupiahPreview={true}
                />
              </div>

              <div>
                <label className="block text-xs font-black uppercase text-slate-600 dark:text-slate-300 mb-1">
                  Catatan HRD
                </label>
                <textarea
                  value={tempNoteInput}
                  onChange={(e) => setTempNoteInput(e.target.value)}
                  placeholder="Contoh: Apresiasi kinerja khusus direksi / bonus loyalitas..."
                  rows={2}
                  className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="bg-emerald-50 dark:bg-emerald-950/30 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/40 font-mono text-xs text-emerald-800 dark:text-emerald-300 flex justify-between items-center">
                <span>Total Diterima:</span>
                <strong className="text-sm font-black">{formatRupiah(editingEmployee.nominalThr + tempBonusInput)}</strong>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold uppercase"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveEditModal}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black rounded-xl text-xs uppercase shadow-sm"
              >
                Simpan Penyesuaian
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OFFICIAL PRINTABLE THR SLIP MODAL */}
      {showSlipModal && selectedThrRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden my-auto border border-slate-200" id="printable-thr-slip">
            {/* Modal Controls Header (Screen only) */}
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-amber-400" />
                <h3 className="text-xs font-black uppercase tracking-wider">
                  Slip Bukti Pembayaran THR Resmi
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerPrint}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak / Print Slip
                </button>
                <button
                  type="button"
                  onClick={() => setShowSlipModal(false)}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Slip Paper Body */}
            <div className="p-8 space-y-6 bg-white font-sans text-slate-900">
              {/* Company Header */}
              <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
                <div className="flex items-center gap-3">
                  {companyProfile.logoUrl ? (
                    <img src={companyProfile.logoUrl} alt="Logo" className="w-12 h-12 object-contain" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-12 h-12 bg-slate-900 text-white font-black text-xl rounded-xl flex items-center justify-center">
                      HR
                    </div>
                  )}
                  <div>
                    <h2 className="text-base font-black uppercase tracking-tight text-slate-900">{companyProfile.namaPerusahaan}</h2>
                    <p className="text-[10px] text-slate-600">{companyProfile.alamat}</p>
                    <p className="text-[10px] text-slate-500">Telp: {companyProfile.telepon} • Email: {companyProfile.email}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="inline-block px-3 py-1 bg-amber-100 text-amber-900 border border-amber-300 font-black text-[10px] uppercase rounded-md">
                    SLIP TUNJANGAN HARI RAYA (THR)
                  </span>
                  <p className="text-[10px] font-mono text-slate-500 mt-1">{selectedThrRecord.periodeHariRaya}</p>
                </div>
              </div>

              {/* Employee Bio Table */}
              <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Nama Karyawan:</span>
                    <strong className="font-extrabold text-slate-900">{selectedThrRecord.nama}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">NIK / No. Induk:</span>
                    <span className="font-mono font-bold text-slate-800">{selectedThrRecord.nik}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Jabatan / Posisi:</span>
                    <span className="font-bold text-slate-800">{selectedThrRecord.jabatan}</span>
                  </div>
                </div>

                <div className="space-y-1 border-l border-slate-200 pl-4">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Tanggal Masuk:</span>
                    <span className="font-mono font-bold text-slate-800">{selectedThrRecord.tanggalMasuk || '-'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Total Masa Kerja:</span>
                    <strong className="font-bold text-slate-900">{selectedThrRecord.masaKerjaFormatted}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-semibold">Kategori Hak THR:</span>
                    <span className="font-black text-emerald-700">
                      {selectedThrRecord.isFullOneYear ? '100% FULL (>= 1 THN)' : `PRORATA (${selectedThrRecord.masaKerjaHari}/365 HARI)`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Rincian Penghitungan Table */}
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase text-slate-700 tracking-wider">
                  Rincian Penghitungan THR Permenaker No. 6/2016
                </h4>
                <table className="w-full text-xs border border-slate-300">
                  <thead className="bg-slate-100 text-[10px] font-black uppercase border-b border-slate-300 text-slate-700">
                    <tr>
                      <th className="p-2.5 text-left">Komponen Penghitungan</th>
                      <th className="p-2.5 text-center">Acuan Masa Kerja</th>
                      <th className="p-2.5 text-right">Nominal (IDR)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="p-2.5">
                        <span className="font-bold block">Basis Acuan Gaji ({selectedThrRecord.acuanGaji})</span>
                        <span className="text-[10px] text-slate-500">Dasar pengali THR resmi</span>
                      </td>
                      <td className="p-2.5 text-center font-mono font-semibold">
                        {selectedThrRecord.masaKerjaHari} Hari
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold">
                        {formatRupiah(selectedThrRecord.basisGajiNominal)}
                      </td>
                    </tr>

                    <tr>
                      <td className="p-2.5">
                        <span className="font-bold block">THR Pokok Terhitung</span>
                        <span className="text-[10px] text-slate-500 font-mono">{selectedThrRecord.rumusDeskripsi}</span>
                      </td>
                      <td className="p-2.5 text-center font-mono">
                        {selectedThrRecord.isFullOneYear ? '100%' : `${((selectedThrRecord.masaKerjaHari / 365) * 100).toFixed(1)}%`}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-slate-900">
                        {formatRupiah(selectedThrRecord.nominalThr)}
                      </td>
                    </tr>

                    {selectedThrRecord.bonusTambahan ? (
                      <tr className="bg-amber-50/50">
                        <td className="p-2.5">
                          <span className="font-bold text-amber-900 block">Bonus / Apresiasi Khusus THR</span>
                          <span className="text-[10px] text-amber-700">{selectedThrRecord.catatan || 'Tambahan dari Kebijakan Direksi'}</span>
                        </td>
                        <td className="p-2.5 text-center font-mono text-amber-800">-</td>
                        <td className="p-2.5 text-right font-mono font-bold text-amber-900">
                          {formatRupiah(selectedThrRecord.bonusTambahan)}
                        </td>
                      </tr>
                    ) : null}

                    <tr className="bg-emerald-50 border-t-2 border-slate-900 text-emerald-950 font-black">
                      <td className="p-3 text-sm uppercase">TOTAL THR DITERIMA</td>
                      <td className="p-3 text-center font-mono text-xs">{selectedThrRecord.statusPembayaran.toUpperCase()}</td>
                      <td className="p-3 text-right font-mono text-base font-black text-emerald-700">
                        {formatRupiah(selectedThrRecord.totalDiterima)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Note and Signatures */}
              <div className="pt-4 border-t border-slate-200 text-[10px] text-slate-500 space-y-1">
                <p>• Tunjangan Hari Raya (THR) ini dibayarkan tanpa potongan sesuai ketentuan Peraturan Menteri Ketenagakerjaan No. 6 Tahun 2016.</p>
                <p>• Dokumen ini diterbitkan secara sah oleh sistem manajemen HRD {companyProfile.namaPerusahaan}.</p>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-xs">
                <div>
                  <p className="text-slate-500">Penerima (Karyawan),</p>
                  <div className="h-16 flex items-end justify-center">
                    <p className="font-bold border-b border-slate-800 px-8 py-0.5">{selectedThrRecord.nama}</p>
                  </div>
                </div>

                <div>
                  <p className="text-slate-500">HRD / Manajemen Perusahaan,</p>
                  <div className="h-16 flex items-end justify-center">
                    <p className="font-bold border-b border-slate-800 px-8 py-0.5">Manager HRD & Payroll</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
