import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from './AppContext';
import { calculatePayrollForPeriod, formatRupiah, convertPayrollToCSV, formatIndonesianDate, isManagementOrDirector, getCutoffDateRange } from '../utils';
import { PayrollSummary } from '../types';
import { 
  Search, 
  Download, 
  Eye, 
  Printer, 
  Filter, 
  Calendar, 
  Wallet, 
  AlertTriangle, 
  ArrowUpDown, 
  FileText,
  BadgeAlert,
  ChevronLeft,
  X,
  Building,
  CheckCircle2,
  Award
} from 'lucide-react';

export default function RekapPayrollView() {
  const { employees, attendance, currentPeriod, companyProfile, payrollParameters, holidays, workSchedule, periodDeductions, prestasiRecords } = useApp();

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [jabatanFilter, setJabatanFilter] = useState('ALL');

  const cutoffStartDay = workSchedule?.periodeCutoff?.tanggalMulaiCutoff ?? 26;
  const cutoffEndDay = workSchedule?.periodeCutoff?.tanggalTutupBuku ?? 25;

  // Calculate default dates based on configured cutoff settings
  const initialDateRange = useMemo(() => {
    if (currentPeriod?.tanggalMulai && currentPeriod?.tanggalSelesai) {
      return { startDate: currentPeriod.tanggalMulai, endDate: currentPeriod.tanggalSelesai };
    }
    const range = getCutoffDateRange(2026, 6, cutoffStartDay, cutoffEndDay);
    return { startDate: range.startDate, endDate: range.endDate };
  }, [currentPeriod, cutoffStartDay, cutoffEndDay]);
  
  // Date range state for custom closing book recalculation
  const [startDate, setStartDate] = useState(initialDateRange.startDate);
  const [endDate, setEndDate] = useState(initialDateRange.endDate);

  // Keep state in sync if cutoff configuration changes in settings
  useEffect(() => {
    const range = getCutoffDateRange(2026, 6, cutoffStartDay, cutoffEndDay);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  }, [cutoffStartDay, cutoffEndDay]);

  // Period Mode State: 'daily' | 'weekly' | 'monthly' | 'custom'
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

  // Selected item for Slip Gaji Modal
  const [selectedSummary, setSelectedSummary] = useState<PayrollSummary | null>(null);
  const [isSlipOpen, setIsSlipOpen] = useState(false);

  // Recalculate live based on selected dates
  const summaries = useMemo(() => {
    const regularEmployees = employees.filter(emp => !isManagementOrDirector(emp.jabatan, emp));
    const activeKey = endDate.substring(0, 7);
    return calculatePayrollForPeriod(
      regularEmployees, 
      attendance, 
      startDate, 
      endDate, 
      payrollParameters, 
      holidays,
      periodDeductions,
      activeKey,
      prestasiRecords
    );
  }, [employees, attendance, startDate, endDate, payrollParameters, holidays, periodDeductions, prestasiRecords]);

  // Aggregate stats for payroll dashboard widget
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
      totalLemburJam
    };
  }, [summaries, payrollParameters]);

  // Position lists
  const uniqueJabatans = useMemo(() => {
    return Array.from(new Set(employees.filter(emp => !isManagementOrDirector(emp.jabatan, emp)).map(emp => emp.jabatan)));
  }, [employees]);

  // Filter lists
  const filteredSummaries = useMemo(() => {
    return summaries.filter(s => {
      const matchesSearch = s.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            s.nik.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesJabatan = jabatanFilter === 'ALL' || s.jabatan === jabatanFilter;
      return matchesSearch && matchesJabatan;
    });
  }, [summaries, searchTerm, jabatanFilter]);

  // CSV Export
  const handleExportCSV = () => {
    const csvContent = convertPayrollToCSV(filteredSummaries);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Rekap_Payroll_${startDate}_s_d_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const openSlipModal = (summary: PayrollSummary) => {
    setSelectedSummary(summary);
    setIsSlipOpen(true);
  };

  const handlePrintSlip = () => {
    window.print();
  };

  return (
    <div className="space-y-6" id="rekap-payroll-view-root">
      
      {/* Upper header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
            Rekapitulasi Absensi & Payroll Otomatis
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1">
            Rekapitulasi otomatis gaji bersih staff manajemen berdasarkan kalkulasi kehadiran, izin, mangkir, dan lembur operasional harian.
          </p>
        </div>
        
        <button
          onClick={handleExportCSV}
          className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Ekspor CSV (Format Excel)
        </button>
      </div>

      {/* Date Tutup Buku Filter Card */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700 pb-4">
          <div className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200 text-sm font-bold uppercase tracking-wide">
            <Calendar className="w-5 h-5 text-brand-500" />
            Konfigurasi Periode & Tutup Buku (Cut-Off)
          </div>

          {/* Preset Buttons */}
          <div className="flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => applyPeriodPreset('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                periodMode === 'daily'
                  ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              Harian (Daily)
            </button>
            <button
              onClick={() => applyPeriodPreset('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                periodMode === 'weekly'
                  ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              Mingguan (Weekly)
            </button>
            <button
              onClick={() => applyPeriodPreset('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                periodMode === 'monthly'
                  ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              Bulanan (Monthly)
            </button>
            <button
              onClick={() => setPeriodMode('custom')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                periodMode === 'custom'
                  ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              Kustom (Custom)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          {/* Closing Day Parameter */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold tracking-wider">Periode Cut-Off Standar (Sistem)</label>
            <div className="flex items-center gap-2 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-xl px-3 py-2 text-xs text-blue-900 dark:text-blue-200 font-bold font-mono">
              <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Mulai Tgl {cutoffStartDay} s/d Tutup Buku Tgl {cutoffEndDay}</span>
            </div>
          </div>

          {/* Start Date Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold tracking-wider">Mulai Periode Absensi</label>
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-bold font-mono shadow-xs">
              <input 
                type="date" 
                value={startDate} 
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPeriodMode('custom');
                }}
                className="bg-transparent focus:outline-none w-full text-slate-900 dark:text-white font-bold cursor-pointer"
              />
            </div>
          </div>

          {/* End Date Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold tracking-wider">Selesai Periode Absensi</label>
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-bold font-mono shadow-xs">
              <input 
                type="date" 
                value={endDate} 
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPeriodMode('custom');
                }}
                className="bg-transparent focus:outline-none w-full text-slate-900 dark:text-white font-bold cursor-pointer"
              />
            </div>
          </div>
        </div>

        {periodMode === 'monthly' && (
          <div className="text-[10px] bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 p-2.5 rounded-lg text-slate-500 font-medium">
            💡 <span className="font-bold">Mode Bulanan Aktif:</span> Gaji dihitung berdasarkan data absen dari tanggal <strong className="text-slate-700 dark:text-slate-300">{formatIndonesianDate(startDate)}</strong> s/d <strong className="text-slate-700 dark:text-slate-300">{formatIndonesianDate(endDate)}</strong> (sesuai cut-off tanggal {cutoffEndDay}).
          </div>
        )}
        {periodMode === 'weekly' && (
          <div className="text-[10px] bg-indigo-50/40 dark:bg-indigo-950/10 border border-indigo-100/30 p-2.5 rounded-lg text-indigo-500 font-medium">
            💡 <span className="font-bold">Mode Mingguan Aktif:</span> Gaji dihitung dari senin s/d jumat minggu berjalan (<strong className="text-indigo-700 dark:text-indigo-300">{formatIndonesianDate(startDate)} s/d {formatIndonesianDate(endDate)}</strong>).
          </div>
        )}
        {periodMode === 'daily' && (
          <div className="text-[10px] bg-amber-50/40 dark:bg-amber-950/10 border border-amber-100/30 p-2.5 rounded-lg text-amber-600 font-medium">
            💡 <span className="font-bold">Mode Harian Aktif:</span> Rekap gaji dihitung murni untuk kehadiran pada tanggal <strong className="text-amber-700 dark:text-amber-300">{formatIndonesianDate(startDate)}</strong> saja.
          </div>
        )}
      </div>

      {/* Summary Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 flex items-center gap-4">
          <div className="p-2 bg-brand-50 dark:bg-brand-950/40 text-brand-600 rounded-lg">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Gaji Pokok</span>
            <span className="text-base font-bold text-slate-800 dark:text-white font-mono">{formatRupiah(aggregates.totalPokok)}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 flex items-center gap-4">
          <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 rounded-lg">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Tunjangan</span>
            <span className="text-base font-bold text-slate-800 dark:text-white font-mono">{formatRupiah(aggregates.totalTunjangan)}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 flex items-center gap-4">
          <div className="p-2 bg-rose-50 dark:bg-rose-950/40 text-rose-600 rounded-lg">
            <BadgeAlert className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Potongan Absen</span>
            <span className="text-base font-bold text-slate-800 dark:text-white font-mono">{formatRupiah(aggregates.totalPotongan)}</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 flex items-center gap-4">
          <div className="p-2 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 rounded-lg">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] text-slate-400 uppercase font-bold block">Total Bersih Ditransfer</span>
            <span className="text-base font-extrabold text-brand-600 dark:text-brand-400 font-mono">{formatRupiah(aggregates.totalBersih)}</span>
          </div>
        </div>

      </div>

      {/* Main Table Container */}
      <div className="space-y-4">
        
        {/* Search & position filter */}
        <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-100 dark:border-slate-700 flex flex-col sm:flex-row gap-4 justify-between items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari dalam laporan NIK atau Nama..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-4 py-1.5 w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-semibold focus:outline-none placeholder:text-slate-400 shadow-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 w-full sm:w-auto shrink-0 shadow-xs">
            <select
              value={jabatanFilter}
              onChange={(e) => setJabatanFilter(e.target.value)}
              className="bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none border-none pr-6 font-semibold w-full sm:w-auto cursor-pointer"
            >
              <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Jabatan</option>
              {uniqueJabatans.map((jab, idx) => (
                <option key={idx} value={jab} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{jab}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table representation of ABSENSI KHUSUS STAFF MANAJEMEN / REKAPITULASI ABSEN */}
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs" id="rekap-payroll-table">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                  <th className="py-2 px-2 text-center whitespace-nowrap">No</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">NIK</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Nama Lengkap</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Jabatan</th>
                  <th className="py-2 px-2.5 whitespace-nowrap">Bank & No. Rekening</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Jam Hadir</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Jam Lembur</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Hadir</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Ijin</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Sakit</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Cuti</th>
                  <th className="py-2 px-2 text-center text-rose-500 whitespace-nowrap">Alpha</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">Gaji Pokok</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">Total Tunjangan</th>
                  <th className="py-2 px-2.5 text-right text-rose-500 whitespace-nowrap">Potongan</th>
                  <th className="py-2 px-2.5 text-right font-extrabold text-brand-600 dark:text-brand-400 whitespace-nowrap">Gaji Bersih</th>
                  <th className="py-2 px-2 text-center whitespace-nowrap">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs text-slate-700 dark:text-slate-300">
                {filteredSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="py-8 text-center text-slate-400">
                      Tidak ada rekap absensi untuk periode tanggal yang ditentukan.
                    </td>
                  </tr>
                ) : (
                  filteredSummaries.map((sum, index) => {
                    const lemburS = (sum.jumlahJamLembur - (sum.jumlahJamLemburLibur || 0)) * (payrollParameters.tarifLembur || 35000) + (sum.jumlahJamLemburLibur || 0) * (payrollParameters.tarifLemburHariLibur ?? 50000);
                    const bonusPrestasi = sum.tambahanBonusPrestasi || 0;
                    const totalTunjangan = sum.tunjanganKehadiran + sum.tunjanganPrestasi + bonusPrestasi + sum.tunjanganJabatan + sum.tunjanganLain + (sum.tunjanganSkill || 0) + (sum.bonus || 0) + (sum.bonusKhusus || 0) + lemburS;
                    const targetEmp = employees.find(e => e.nik === sum.nik);
                    return (
                      <tr key={`${sum.nik}-${sum.empId || index}`} className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors">
                        <td className="py-1.5 px-2 text-center font-mono text-slate-500 dark:text-slate-400 text-[11px] whitespace-nowrap">{index + 1}</td>
                        <td className="py-1.5 px-2.5 font-bold font-mono text-slate-800 dark:text-white text-[11px] whitespace-nowrap">{sum.nik}</td>
                        <td className="py-1.5 px-2.5 font-bold text-slate-900 dark:text-slate-200 whitespace-nowrap">{sum.nama}</td>
                        <td className="py-1.5 px-2.5 font-semibold text-slate-500 whitespace-nowrap">{sum.jabatan}</td>
                        <td className="py-1.5 px-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {targetEmp?.namaBank || targetEmp?.nomorRekening ? `${targetEmp.namaBank || '-'} - ${targetEmp.nomorRekening || '-'}` : '-'}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono font-medium whitespace-nowrap">{sum.jumlahJamKehadiran} j</td>
                        <td className="py-1.5 px-2 text-center font-mono whitespace-nowrap">
                          {sum.jumlahJamLembur > 0 ? (
                            <span className="text-indigo-600 dark:text-indigo-400 font-bold bg-indigo-50 dark:bg-indigo-950/30 px-1 py-0.5 rounded text-[10px]">
                              {sum.jumlahJamLembur} j
                            </span>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono font-semibold text-emerald-600 whitespace-nowrap">{sum.hadir} h</td>
                        <td className="py-1.5 px-2 text-center font-mono text-amber-500 whitespace-nowrap">{sum.ijin || '-'}</td>
                        <td className="py-1.5 px-2 text-center font-mono text-teal-500 whitespace-nowrap">{sum.sakit || '-'}</td>
                        <td className="py-1.5 px-2 text-center font-mono text-indigo-500 whitespace-nowrap">{sum.cuti || '-'}</td>
                        <td className="py-1.5 px-2 text-center font-mono text-red-500 font-bold bg-red-50/30 dark:bg-red-950/10 whitespace-nowrap">
                          {sum.alpha || '-'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-semibold whitespace-nowrap">{formatRupiah(sum.gajiPokok)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-slate-500 whitespace-nowrap">
                          <div>{formatRupiah(totalTunjangan)}</div>
                          {bonusPrestasi > 0 && (
                            <div className="text-[9px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-1 py-0.2 rounded inline-block">
                              +{formatRupiah(bonusPrestasi)} Prestasi
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-rose-600 font-semibold whitespace-nowrap">
                          {sum.totalPotongan > 0 ? `-${formatRupiah(sum.totalPotongan)}` : '-'}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-bold font-mono text-brand-600 dark:text-brand-400 bg-brand-50/10 dark:bg-brand-950/10 whitespace-nowrap">
                          {formatRupiah(sum.totalGajiBersih)}
                        </td>
                        <td className="py-1.5 px-2 text-center whitespace-nowrap">
                          <button
                            onClick={() => openSlipModal(sum)}
                            className="inline-flex items-center gap-1 bg-slate-50 hover:bg-slate-100 dark:bg-slate-700 dark:hover:bg-slate-600 text-[10px] font-bold text-slate-700 dark:text-white px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            SLIP
                          </button>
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

      {/* SLIP GAJI MODAL (PRINT-FRIENDLY CORP SLIP) */}
      {isSlipOpen && selectedSummary && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 print:bg-white print:p-0">
          <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xl w-full max-w-2xl border border-slate-100 dark:border-slate-700 flex flex-col max-h-[90vh] print:shadow-none print:border-none print:max-h-none print:w-full">
            
            {/* Header (hidden on print) */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/30 print:hidden">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-5 h-5 text-brand-500" />
                Pratinjau Slip Gaji Karyawan
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={handlePrintSlip}
                  className="inline-flex items-center gap-1 bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold shadow-sm cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak Slip Gaji
                </button>
                <button 
                  onClick={() => setIsSlipOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Slip Gaji Content */}
            <div className="overflow-y-auto p-8 space-y-6 flex-1 print:overflow-visible print:p-0" id="print-slip-gaji">
              
              {/* Slip Header */}
              <div className="flex justify-between items-start pb-4 border-b-2 border-slate-950 dark:border-slate-700">
                <div className="flex gap-3 overflow-hidden">
                  <div className="w-12 h-12 bg-brand-600 text-white font-extrabold rounded-xl flex items-center justify-center shadow-sm print:bg-brand-600 shrink-0 overflow-hidden">
                    {companyProfile.logoUrl ? (
                      <img 
                        src={companyProfile.logoUrl} 
                        alt="Logo" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      'HR'
                    )}
                  </div>
                  <div className="overflow-hidden">
                    <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider truncate">
                      {companyProfile.namaPerusahaan || 'PT. GLOBAL INDUSTRI SEJAHTERA'}
                    </h2>
                    {companyProfile.slogan && (
                      <p className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">{companyProfile.slogan}</p>
                    )}
                    <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium line-clamp-1">{companyProfile.alamat || 'Kawasan Industri Candi Blok C-5 No. 12, Semarang'}</p>
                    <p className="text-[8px] text-slate-400 font-medium">
                      {companyProfile.telepon && `Telp: ${companyProfile.telepon}`}
                      {companyProfile.email && ` • Email: ${companyProfile.email}`}
                      {companyProfile.website && ` • Web: ${companyProfile.website}`}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white uppercase tracking-widest">SLIP GAJI BULANAN</h3>
                  <p className="text-[10px] font-mono font-bold text-slate-400 mt-1">NO: GIS/PAY/{selectedSummary.nik}/{startDate.substring(5, 7)}/{startDate.substring(0, 4)}</p>
                  <p className="text-[10px] text-slate-500 font-medium mt-1">Periode: {formatIndonesianDate(startDate)} - {formatIndonesianDate(endDate)}</p>
                </div>
              </div>

              {/* Employee Bio details */}
              <div className="grid grid-cols-2 gap-4 text-xs py-2 bg-slate-50 dark:bg-slate-900/30 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                <div className="space-y-1">
                  <p className="text-slate-500 dark:text-slate-300"><span className="font-semibold text-slate-400 dark:text-slate-400 w-24 inline-block">Nama Karyawan</span> : <b className="text-slate-800 dark:text-white">{selectedSummary.nama}</b></p>
                  <p className="text-slate-500 dark:text-slate-300"><span className="font-semibold text-slate-400 dark:text-slate-400 w-24 inline-block">No. Induk / NIK</span> : <span className="font-mono font-semibold">{selectedSummary.nik}</span></p>
                  <p className="text-slate-500 dark:text-slate-300"><span className="font-semibold text-slate-400 dark:text-slate-400 w-24 inline-block">Nomor KTP</span> : <span className="font-mono font-semibold">{employees.find(e => e.nik === selectedSummary.nik)?.noKtp || '-'}</span></p>
                  <p className="text-slate-500 dark:text-slate-300"><span className="font-semibold text-slate-400 dark:text-slate-400 w-24 inline-block">Masa Kerja</span> : <span className="text-slate-700 dark:text-slate-200">{selectedSummary.masaKerja}</span></p>
                </div>
                <div className="space-y-1">
                  <p className="text-slate-500 dark:text-slate-300"><span className="font-semibold text-slate-400 dark:text-slate-400 w-24 inline-block">Jabatan</span> : <b className="text-slate-700 dark:text-slate-300">{selectedSummary.jabatan}</b></p>
                  <p className="text-slate-500 dark:text-slate-300"><span className="font-semibold text-slate-400 dark:text-slate-400 w-24 inline-block">Transfer Bank</span> : <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{(() => { const emp = employees.find(e => e.nik === selectedSummary.nik); return emp?.namaBank || emp?.nomorRekening ? `${emp.namaBank || '-'} (${emp.nomorRekening || '-'})` : '-'; })()}</span></p>
                  <p className="text-slate-500 dark:text-slate-300"><span className="font-semibold text-slate-400 dark:text-slate-400 w-24 inline-block">Status Hadir</span> : <span className="text-slate-700 dark:text-slate-200">{selectedSummary.hadir} Hari Masuk</span></p>
                </div>
              </div>

              {/* Main Payroll breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
                
                {/* Additions / Pendapatan */}
                <div className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="bg-slate-50 dark:bg-slate-900/50 py-2 px-4 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                      A. Penerimaan / Penghasilan
                    </div>
                    
                    <div className="p-4 space-y-2 text-xs">
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Gaji Pokok Dasar</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.gajiPokok)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Tunjangan Jabatan</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.tunjanganJabatan)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5">
                          Insentif Kehadiran
                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${selectedSummary.insentifKehadiranStatus === 'Diterima' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'}`}>
                            {selectedSummary.insentifKehadiranStatus || (selectedSummary.tunjanganKehadiran > 0 ? 'Diterima' : 'Gugur')}
                          </span>
                        </span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.insentifKehadiran ?? selectedSummary.tunjanganKehadiran)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span className="flex items-center gap-1.5">
                          Insentif Tambahan
                          <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${(selectedSummary.insentifTambahanStatus ?? 'Diterima') === 'Diterima' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'}`}>
                            {selectedSummary.insentifTambahanStatus || ((selectedSummary.insentifTambahan ?? 35000) > 0 ? 'Diterima' : 'Gugur')}
                          </span>
                        </span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.insentifTambahan ?? 0)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Tunjangan Prestasi Dasar</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.tunjanganPrestasi)}</span>
                      </div>
                      {(selectedSummary.tambahanBonusPrestasi || 0) > 0 && (
                        <div className="flex justify-between items-start text-slate-600 dark:text-slate-400 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 rounded-xl border border-amber-200/60 dark:border-amber-800/40">
                          <div>
                            <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 text-xs">
                              <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Bonus Hadiah Prestasi ({selectedSummary.hadir} Hari Kerja)
                            </span>
                            {selectedSummary.prestasiRecordsDetail && selectedSummary.prestasiRecordsDetail.length > 0 && (
                              <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-1 space-y-0.5 font-medium">
                                {selectedSummary.prestasiRecordsDetail.map((pr, idx) => (
                                  <div key={idx}>
                                    • {pr.judulPrestasi}: {formatRupiah(pr.nominalPerHari || pr.nominalBonus || 0)} × {pr.jumlahHariKerja || selectedSummary.hadir} hari
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <span className="font-mono font-bold text-amber-700 dark:text-amber-300 text-xs shrink-0">
                            +{formatRupiah(selectedSummary.tambahanBonusPrestasi)}
                          </span>
                        </div>
                      )}
                      {(selectedSummary.jumlahJamLembur - (selectedSummary.jumlahJamLemburLibur || 0)) > 0 && (
                        <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                          <span>Uang Lembur Biasa ({selectedSummary.jumlahJamLembur - (selectedSummary.jumlahJamLemburLibur || 0)} jam x {formatRupiah(payrollParameters.tarifLembur)})</span>
                          <span className="font-mono font-medium">{formatRupiah((selectedSummary.jumlahJamLembur - (selectedSummary.jumlahJamLemburLibur || 0)) * payrollParameters.tarifLembur)}</span>
                        </div>
                      )}
                      {(selectedSummary.jumlahJamLemburLibur || 0) > 0 && (
                        <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                          <span>Uang Lembur Hari Libur ({(selectedSummary.jumlahJamLemburLibur || 0)} jam x {formatRupiah(payrollParameters.tarifLemburHariLibur ?? 50000)})</span>
                          <span className="font-mono font-medium">{formatRupiah((selectedSummary.jumlahJamLemburLibur || 0) * (payrollParameters.tarifLemburHariLibur ?? 50000))}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Tunjangan Skill</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.tunjanganSkill || 0)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Bonus Reguler</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.bonus || 0)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Bonus Khusus</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.bonusKhusus || 0)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Tunjangan Lain-lain</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.tunjanganLain)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-dashed border-slate-200 dark:border-slate-700 p-4 flex justify-between items-center bg-slate-50/20 text-xs font-bold">
                    <span>Subtotal Pendapatan</span>
                    <span className="font-mono text-emerald-600">
                      {formatRupiah(
                        selectedSummary.gajiPokok + 
                        (selectedSummary.insentifKehadiran ?? selectedSummary.tunjanganKehadiran) +
                        (selectedSummary.insentifTambahan ?? 0) +
                        selectedSummary.tunjanganJabatan + 
                        selectedSummary.tunjanganPrestasi + 
                        (selectedSummary.tambahanBonusPrestasi || 0) +
                        ((selectedSummary.jumlahJamLembur - (selectedSummary.jumlahJamLemburLibur || 0)) * payrollParameters.tarifLembur) + 
                        ((selectedSummary.jumlahJamLemburLibur || 0) * (payrollParameters.tarifLemburHariLibur ?? 50000)) +
                        selectedSummary.tunjanganLain +
                        (selectedSummary.tunjanganSkill || 0) +
                        (selectedSummary.bonus || 0) +
                        (selectedSummary.bonusKhusus || 0)
                      )}
                    </span>
                  </div>
                  {selectedSummary.insentifKeterangan && (
                    <div className="px-4 py-2 bg-indigo-50/50 dark:bg-indigo-950/30 border-t border-slate-100 dark:border-slate-800 text-[10px] text-indigo-700 dark:text-indigo-300 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-indigo-500" />
                      <span><b>Status Insentif:</b> {selectedSummary.insentifKeterangan}</span>
                    </div>
                  )}
                </div>

                {/* Deductions / Potongan */}
                <div className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="bg-slate-50 dark:bg-slate-900/50 py-2 px-4 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-slate-800 dark:text-white uppercase tracking-wider">
                      B. Potongan / Pemotongan Absensi
                    </div>
                    
                    <div className="p-4 space-y-2 text-xs">
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Mangkir / Alpha ({selectedSummary.alpha} hari x 2x Gaji Pokok Harian)</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.alpha * 2 * Math.round(selectedSummary.gajiPokok / 25))}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Izin Tidak Masuk ({selectedSummary.ijin} hari x Rp{payrollParameters.potonganIjin/1000}k)</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.ijin * payrollParameters.potonganIjin)}</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>Sakit / Sakit Biasa ({selectedSummary.sakit} hari x Rp{payrollParameters.potonganSakit/1000}k)</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.sakit * payrollParameters.potonganSakit)}</span>
                      </div>
                      <div className="flex justify-between items-start text-slate-600 dark:text-slate-400">
                        <div className="space-y-0.5">
                          <span>BPJS Ketenagakerjaan</span>
                          {payrollParameters.bpjsKetenagakerjaan_isDynamic && (
                            <span className="text-[9px] text-slate-400 block max-w-[250px]">
                              Breakdown: {(() => {
                                const parts = [];
                                if (payrollParameters.bpjsKetenagakerjaan_jht_enabled ?? true) parts.push(`JHT (${payrollParameters.bpjsKetenagakerjaan_jht_rate ?? 2.0}%)`);
                                if (payrollParameters.bpjsKetenagakerjaan_jkk_enabled ?? true) parts.push(`JKK (${payrollParameters.bpjsKetenagakerjaan_jkk_rate ?? 0.24}%)`);
                                if (payrollParameters.bpjsKetenagakerjaan_jkm_enabled ?? true) parts.push(`JKM (${payrollParameters.bpjsKetenagakerjaan_jkm_rate ?? 0.3}%)`);
                                if (payrollParameters.bpjsKetenagakerjaan_jp_enabled ?? true) parts.push(`JP (${payrollParameters.bpjsKetenagakerjaan_jp_rate ?? 1.0}%)`);
                                if (payrollParameters.bpjsKetenagakerjaan_jkp_enabled ?? true) parts.push(`JKP (${payrollParameters.bpjsKetenagakerjaan_jkp_rate ?? 0.46}%)`);
                                return parts.join(', ');
                              })()}
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.potonganBpjsKetenagakerjaan || 0)}</span>
                      </div>
                      {selectedSummary.potonganBpjsPensiun > 0 && (
                        <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                          <span>BPJS Pensiun</span>
                          <span className="font-mono font-medium">{formatRupiah(selectedSummary.potonganBpjsPensiun || 0)}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                        <span>BPJS Kesehatan</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.potonganBpjsKesehatan || 0)}</span>
                      </div>
                      {/* Non-Permanent Deductions (Koperasi & Lainnya) */}
                      {selectedSummary.nonPermanentDeductionItems && selectedSummary.nonPermanentDeductionItems.length > 0 ? (
                        selectedSummary.nonPermanentDeductionItems.map((it, idx) => (
                          <div key={idx} className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                            <span className="flex items-center gap-1.5">
                              <span>{it.jenisPotonganNama}</span>
                              {it.keterangan && (
                                <span className="text-[10px] text-slate-400 font-normal">({it.keterangan})</span>
                              )}
                              {selectedSummary.isDeductionInherited && idx === 0 && (
                                <span className="text-[8.5px] px-1 bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400 rounded border border-amber-200 dark:border-amber-800 font-bold">
                                  Otomatis
                                </span>
                              )}
                            </span>
                            <span className="font-mono font-medium">{formatRupiah(it.nominal)}</span>
                          </div>
                        ))
                      ) : (
                        <>
                          <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                            <span>Iuran Sukarela Koperasi</span>
                            <span className="font-mono font-medium">{formatRupiah(selectedSummary.potonganKoperasi || 0)}</span>
                          </div>
                          <div className="flex justify-between items-center text-slate-600 dark:text-slate-400">
                            <span>Potongan Toko</span>
                            <span className="font-mono font-medium">{formatRupiah(selectedSummary.potonganToko || 0)}</span>
                          </div>
                        </>
                      )}
                      <div className="flex justify-between items-center text-slate-600 dark:text-slate-400 text-rose-500">
                        <span>Potongan Terlambat ({selectedSummary.terlambatCount || 0} kali)</span>
                        <span className="font-mono font-medium">{formatRupiah(selectedSummary.potonganTerlambat || 0)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-dashed border-slate-200 dark:border-slate-700 p-4 flex justify-between items-center bg-slate-50/20 text-xs font-bold">
                    <span>Subtotal Potongan</span>
                    <span className="font-mono text-rose-600">
                      {formatRupiah(selectedSummary.totalPotongan)}
                    </span>
                  </div>
                </div>

              </div>

              {/* NET TOTAL PAYOUT DISPLAY */}
              <div className="bg-brand-50/40 dark:bg-slate-900/60 p-5 rounded-2xl border-2 border-dashed border-brand-500/30 flex justify-between items-center">
                <div>
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest leading-none">TOTAL GAJI BERSIH (NET PAYOUT)</h4>
                  <p className="text-[10px] text-slate-400 mt-1 italic">Telah dikalkulasikan secara elektronik & sah untuk ditransfer.</p>
                </div>
                <div className="text-right">
                  <h3 className="text-xl font-extrabold text-brand-600 dark:text-brand-400 font-mono">{formatRupiah(selectedSummary.totalGajiBersih)}</h3>
                  <span className="text-[10px] text-slate-500 font-medium">Terbilang: rupiah otomatis terakumulasi</span>
                </div>
              </div>

              {/* Signatures */}
              <div className="grid grid-cols-3 gap-4 pt-12 text-center text-[10px] text-slate-600 print:pt-6">
                <div>
                  <p className="font-semibold text-slate-400">Disiapkan Oleh,</p>
                  <div className="h-12"></div>
                  <p className="font-bold underline text-slate-800 dark:text-white">SITI RAHMAWATI</p>
                  <p className="text-[9px] text-slate-400 uppercase font-medium">HRD & General Manager</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-400">Menyetujui,</p>
                  <div className="h-12"></div>
                  <p className="font-bold underline text-slate-800 dark:text-white">AHMAD SUBARJO</p>
                  <p className="text-[9px] text-slate-400 uppercase font-medium">Direktur Utama</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-400">Penerima Kerja,</p>
                  <div className="h-12"></div>
                  <p className="font-bold underline text-slate-800 dark:text-white uppercase">{selectedSummary.nama}</p>
                  <p className="text-[9px] text-slate-400 uppercase font-medium">Karyawan GIS</p>
                </div>
              </div>

            </div>

            {/* Print Footer buttons */}
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 flex justify-end gap-3 rounded-b-2xl print:hidden">
              <button
                onClick={() => setIsSlipOpen(false)}
                className="px-5 py-2 text-sm font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Tutup Pratinjau
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
