import React, { useState, useMemo } from 'react';
import { useApp } from './AppContext';
import { calculatePayrollForPeriod, formatRupiah, formatIndonesianDate, getIndonesianDayName, isManagementOrDirector } from '../utils';
import { 
  Users, 
  CalendarCheck, 
  Clock, 
  Wallet, 
  UserX, 
  CheckCircle, 
  AlertTriangle, 
  FileText,
  TrendingUp,
  Cpu,
  Calendar,
  CalendarDays,
  Filter,
  Building2,
  Briefcase,
  Layers,
  RotateCcw,
  SlidersHorizontal,
  CheckCircle2,
  Info
} from 'lucide-react';

export default function DashboardView() {
  const { 
    employees: allEmployees, 
    attendance, 
    currentPeriod, 
    tarikDataFingerprint, 
    payrollParameters, 
    holidays,
    departments,
    jabatans,
    groups,
    periodDeductions
  } = useApp();

  // Exclude Direksi & Staff Manajemen from general Dashboard calculations (confidential & isolated to Payroll Staff Manajemen)
  const employees = useMemo(() => {
    return allEmployees.filter(emp => !isManagementOrDirector(emp.jabatan, emp));
  }, [allEmployees]);

  // Find latest attendance date in database to serve as default "Hari Ini"
  const defaultLatestDate = useMemo(() => {
    if (attendance.length === 0) return new Date().toISOString().split('T')[0];
    const dates = attendance.map(rec => rec.tanggal);
    dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    return dates[0];
  }, [attendance]);

  // Filter States
  const [dateFilterMode, setDateFilterMode] = useState<'single' | 'range'>('single');
  const [singleDate, setSingleDate] = useState<string>(() => defaultLatestDate);
  const [startDate, setStartDate] = useState<string>(() => currentPeriod?.tanggalMulai || defaultLatestDate);
  const [endDate, setEndDate] = useState<string>(() => currentPeriod?.tanggalSelesai || defaultLatestDate);
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('ALL');
  const [selectedJabatan, setSelectedJabatan] = useState<string>('ALL');

  // Dynamic Available Filter Options
  const availableGroups = useMemo(() => {
    const grpSet = new Set<string>();
    (groups || []).forEach(g => { if (g && g.trim()) grpSet.add(g.trim()); });
    employees.forEach(e => { if (e.grup && e.grup.trim()) grpSet.add(e.grup.trim()); });
    return Array.from(grpSet).sort();
  }, [groups, employees]);

  const availableDepartments = useMemo(() => {
    const deptSet = new Set<string>();
    (departments || []).forEach(d => { if (d && d.trim()) deptSet.add(d.trim()); });
    employees.forEach(e => { if (e.departemen && e.departemen.trim()) deptSet.add(e.departemen.trim()); });
    return Array.from(deptSet).sort();
  }, [departments, employees]);

  const availableJabatans = useMemo(() => {
    const jabSet = new Set<string>();
    (jabatans || []).forEach(j => { if (j && j.trim() && !isManagementOrDirector(j.trim())) jabSet.add(j.trim()); });
    employees.forEach(e => { if (e.jabatan && e.jabatan.trim() && !isManagementOrDirector(e.jabatan.trim())) jabSet.add(e.jabatan.trim()); });
    return Array.from(jabSet).sort();
  }, [jabatans, employees]);

  // Reset Filters Handler
  const handleResetFilters = () => {
    setDateFilterMode('single');
    setSingleDate(defaultLatestDate);
    setStartDate(currentPeriod?.tanggalMulai || defaultLatestDate);
    setEndDate(currentPeriod?.tanggalSelesai || defaultLatestDate);
    setSelectedGroup('ALL');
    setSelectedDepartment('ALL');
    setSelectedJabatan('ALL');
  };

  // Quick Preset Handlers
  const handleQuickPreset = (preset: 'today' | 'period' | 'month') => {
    if (preset === 'today') {
      setDateFilterMode('single');
      setSingleDate(defaultLatestDate);
    } else if (preset === 'period') {
      setDateFilterMode('range');
      setStartDate(currentPeriod?.tanggalMulai || defaultLatestDate);
      setEndDate(currentPeriod?.tanggalSelesai || defaultLatestDate);
    } else if (preset === 'month') {
      const now = new Date();
      const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
      setDateFilterMode('range');
      setStartDate(firstDay);
      setEndDate(lastDay);
    }
  };

  // 1. Filter Employees by Group, Divisi/Departemen, and Jabatan
  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      const matchesGroup = selectedGroup === 'ALL' || (emp.grup || '').trim() === selectedGroup.trim();
      const matchesDept = selectedDepartment === 'ALL' || (emp.departemen || '').trim() === selectedDepartment.trim();
      const matchesJabatan = selectedJabatan === 'ALL' || (emp.jabatan || '').trim() === selectedJabatan.trim();
      return matchesGroup && matchesDept && matchesJabatan;
    });
  }, [employees, selectedGroup, selectedDepartment, selectedJabatan]);

  const filteredEmployeeNiks = useMemo(() => {
    return new Set(filteredEmployees.map(e => e.nik));
  }, [filteredEmployees]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedGroup !== 'ALL') count++;
    if (selectedDepartment !== 'ALL') count++;
    if (selectedJabatan !== 'ALL') count++;
    if (dateFilterMode === 'range') count++;
    else if (singleDate !== defaultLatestDate) count++;
    return count;
  }, [selectedGroup, selectedDepartment, selectedJabatan, dateFilterMode, singleDate, defaultLatestDate]);

  // 2. Filter Attendance by Selected Date(s) and Filtered Employees
  const filteredAttendance = useMemo(() => {
    const isSingle = dateFilterMode === 'single';
    const effectiveStart = isSingle ? singleDate : startDate;
    const effectiveEnd = isSingle ? singleDate : endDate;

    return attendance.filter(rec => {
      const matchesEmp = filteredEmployeeNiks.has(rec.nik);
      const matchesDate = rec.tanggal >= effectiveStart && rec.tanggal <= effectiveEnd;
      return matchesEmp && matchesDate;
    });
  }, [attendance, filteredEmployeeNiks, dateFilterMode, singleDate, startDate, endDate]);

  // 3. KPI Statistics based on active filters
  const stats = useMemo(() => {
    const totalEmp = filteredEmployees.length;
    const hadir = filteredAttendance.filter(r => r.status === 'Hadir').length;
    const ijin = filteredAttendance.filter(r => 
      r.status === 'Ijin' || 
      r.status === 'Setengah Hari' || 
      r.status === 'Ijin Kepentingan Keluarga' || 
      r.status === 'Ijin Lelayu'
    ).length;
    const sakit = filteredAttendance.filter(r => 
      r.status === 'Sakit' || 
      r.status === 'Ijin Sakit (Surat Dokter)'
    ).length;
    const alpha = filteredAttendance.filter(r => r.status === 'Alpha').length;
    const cuti = filteredAttendance.filter(r => r.status === 'Cuti').length;
    const tidakHadir = ijin + sakit + alpha + cuti;
    
    // Total overtime hours
    const totalLembur = filteredAttendance.reduce((sum, r) => sum + (r.jamLembur || 0), 0);
    const totalJamKerja = filteredAttendance.reduce((sum, r) => sum + (r.jamKerja || 0), 0);

    // Kehadiran percentage
    let persentaseKehadiran = 0;
    if (dateFilterMode === 'single') {
      persentaseKehadiran = totalEmp > 0 ? Math.round((hadir / totalEmp) * 100) : 0;
    } else {
      const totalRecords = filteredAttendance.length;
      persentaseKehadiran = totalRecords > 0 ? Math.round((hadir / totalRecords) * 100) : 0;
    }

    return {
      totalEmp,
      hadir,
      ijin,
      sakit,
      alpha,
      cuti,
      tidakHadir,
      totalLembur,
      totalJamKerja,
      persentaseKehadiran
    };
  }, [filteredEmployees, filteredAttendance, dateFilterMode]);

  // 4. Calculate Payroll for Filtered Employees
  const payrollSummaries = useMemo(() => {
    const calcStart = dateFilterMode === 'range' && startDate ? startDate : (currentPeriod?.tanggalMulai || '');
    const calcEnd = dateFilterMode === 'range' && endDate ? endDate : (currentPeriod?.tanggalSelesai || '');
    const activeKey = calcEnd ? calcEnd.substring(0, 7) : '';
    
    return calculatePayrollForPeriod(
      filteredEmployees,
      attendance,
      calcStart,
      calcEnd,
      payrollParameters,
      holidays,
      periodDeductions,
      activeKey
    );
  }, [filteredEmployees, attendance, dateFilterMode, startDate, endDate, currentPeriod, payrollParameters, holidays, periodDeductions]);

  const totalPayrollCost = useMemo(() => {
    return payrollSummaries.reduce((sum, s) => sum + s.totalGajiBersih, 0);
  }, [payrollSummaries]);

  // 5. Daily attendance trends over relevant dates
  const dailyTrends = useMemo(() => {
    let targetDates: string[] = [];

    if (dateFilterMode === 'range' && startDate && endDate) {
      // Get all dates present in the range
      const allUnique = (Array.from(new Set(attendance.map(r => r.tanggal))) as string[])
        .filter(d => d >= startDate && d <= endDate)
        .sort();
      targetDates = allUnique.length > 10 ? allUnique.slice(-10) : allUnique;
    } else {
      // 10 days up to the single date
      const allUnique = (Array.from(new Set(attendance.map(r => r.tanggal))) as string[])
        .filter(d => d <= singleDate)
        .sort();
      targetDates = allUnique.slice(-10);
    }

    if (targetDates.length === 0) {
      targetDates = [dateFilterMode === 'single' ? singleDate : endDate];
    }

    const totalEmp = filteredEmployees.length || 1;

    return targetDates.map(date => {
      const records = attendance.filter(r => r.tanggal === date && filteredEmployeeNiks.has(r.nik));
      const present = records.filter(r => r.status === 'Hadir').length;
      const rate = Math.round((present / totalEmp) * 100);
      
      return {
        date: date.substring(5), // MM-DD
        fullDate: date,
        rate,
        present,
        total: totalEmp
      };
    });
  }, [attendance, filteredEmployees, filteredEmployeeNiks, dateFilterMode, singleDate, startDate, endDate]);

  // 6. Status distribution for Donut Chart
  const statusDistribution = useMemo(() => {
    let hadir = 0;
    let ijin = 0;
    let sakit = 0;
    let alpha = 0;
    let cuti = 0;
    
    filteredAttendance.forEach(r => {
      if (r.status === 'Hadir') hadir++;
      else if (r.status === 'Ijin' || r.status === 'Setengah Hari' || r.status === 'Ijin Kepentingan Keluarga' || r.status === 'Ijin Lelayu') ijin++;
      else if (r.status === 'Sakit' || r.status === 'Ijin Sakit (Surat Dokter)') sakit++;
      else if (r.status === 'Alpha') alpha++;
      else if (r.status === 'Cuti') cuti++;
    });
    
    const total = (hadir + ijin + sakit + alpha + cuti) || 1;
    
    return [
      { name: 'Hadir', count: hadir, color: '#0ea5e9', percent: Math.round((hadir / total) * 100) },
      { name: 'Izin', count: ijin, color: '#f59e0b', percent: Math.round((ijin / total) * 100) },
      { name: 'Sakit', count: sakit, color: '#10b981', percent: Math.round((sakit / total) * 100) },
      { name: 'Cuti', count: cuti, color: '#6366f1', percent: Math.round((cuti / total) * 100) },
      { name: 'Mangkir (Alpha)', count: alpha, color: '#ef4444', percent: Math.round((alpha / total) * 100) },
    ];
  }, [filteredAttendance]);

  // 7. Payroll Cost Breakdown Components for Bar Chart
  const payrollComponents = useMemo(() => {
    let gp = 0;
    let tk = 0;
    let tp = 0;
    let tj = 0;
    let tl = 0;
    let pot = 0;
    
    payrollSummaries.forEach(s => {
      gp += s.gajiPokok;
      tk += s.tunjanganKehadiran;
      tp += s.tunjanganPrestasi;
      tj += s.tunjanganJabatan;
      tl += s.tunjanganLain;
      pot += s.totalPotongan;
    });
    
    return [
      { name: 'Gaji Pokok', value: gp, color: '#0284c7' },
      { name: 'Tunj. Jabatan', value: tj, color: '#38bdf8' },
      { name: 'Tunj. Prestasi', value: tp, color: '#10b981' },
      { name: 'Tunj. Kehadiran', value: tk, color: '#f59e0b' },
      { name: 'Tunj. Lainnya', value: tl, color: '#6366f1' },
      { name: 'Potongan', value: pot, color: '#ef4444' },
    ];
  }, [payrollSummaries]);

  // Donut chart calculations
  const donutData = useMemo(() => {
    let accumulatedAngle = 0;
    const totalCount = statusDistribution.reduce((sum, i) => sum + i.count, 0) || 1;
    return statusDistribution.map((item) => {
      const angle = (item.count / totalCount) * 360;
      const startAngle = accumulatedAngle;
      accumulatedAngle += angle;
      return {
        ...item,
        startAngle,
        endAngle: accumulatedAngle
      };
    });
  }, [statusDistribution]);

  // Filter Subtitle Description Text
  const filterDescriptionText = useMemo(() => {
    const parts: string[] = [];
    if (dateFilterMode === 'single') {
      parts.push(`Tanggal: ${getIndonesianDayName(singleDate)}, ${formatIndonesianDate(singleDate)}`);
    } else {
      parts.push(`Periode: ${formatIndonesianDate(startDate)} s/d ${formatIndonesianDate(endDate)}`);
    }

    if (selectedDepartment !== 'ALL') parts.push(`Divisi: ${selectedDepartment}`);
    if (selectedJabatan !== 'ALL') parts.push(`Jabatan: ${selectedJabatan}`);
    if (selectedGroup !== 'ALL') parts.push(`Grup: ${selectedGroup}`);

    return parts.join(' • ');
  }, [dateFilterMode, singleDate, startDate, endDate, selectedDepartment, selectedJabatan, selectedGroup]);

  return (
    <div className="space-y-2.5" id="dashboard-view-root">
      
      {/* Upper Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white uppercase" id="dashboard-title">
              Dashboard Monitoring
            </h1>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[9px] font-extrabold bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 px-2 py-0.5 rounded-full border border-brand-200 dark:border-brand-800">
                <Filter className="w-2.5 h-2.5 text-brand-500" />
                {activeFilterCount} Filter
              </span>
            )}
          </div>
          <p className="text-[9px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider mt-0.5">
            {filterDescriptionText}
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <button
            onClick={tarikDataFingerprint}
            className="inline-flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider shadow-2xs hover:shadow-xs transition-all cursor-pointer"
            id="sync-fingerprint-btn"
          >
            <Cpu className="w-3 h-3" />
            Tarik Data Fingerprint
          </button>
        </div>
      </div>

      {/* FILTER MONITORING PANEL */}
      <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl border border-slate-200/90 dark:border-slate-700/80 shadow-2xs space-y-2" id="dashboard-filter-panel">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b border-slate-100 dark:border-slate-700/70 pb-1.5">
          <div className="flex items-center gap-2">
            <div className="p-1 bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 rounded-md">
              <SlidersHorizontal className="w-3 h-3" />
            </div>
            <div>
              <h3 className="text-[10px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Filter Monitoring & Analitik
              </h3>
              <p className="text-[9px] text-slate-500 dark:text-slate-400 font-medium">
                Pilih rentang waktu, grup kerja, divisi, dan jabatan untuk data statistik & grafik.
              </p>
            </div>
          </div>

          {/* Quick Presets & Reset */}
          <div className="flex items-center flex-wrap gap-1">
            <span className="text-[8.5px] font-bold text-slate-400 dark:text-slate-500 uppercase mr-0.5">Preset:</span>
            <button
              type="button"
              onClick={() => handleQuickPreset('today')}
              className={`px-1.5 py-0.5 text-[9px] font-bold rounded-md transition-all cursor-pointer ${
                dateFilterMode === 'single' && singleDate === defaultLatestDate
                  ? 'bg-brand-600 text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300'
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset('period')}
              className={`px-1.5 py-0.5 text-[9px] font-bold rounded-md transition-all cursor-pointer ${
                dateFilterMode === 'range' && startDate === (currentPeriod?.tanggalMulai || '')
                  ? 'bg-brand-600 text-white shadow-2xs'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300'
              }`}
            >
              Periode Berjalan
            </button>
            <button
              type="button"
              onClick={() => handleQuickPreset('month')}
              className="px-1.5 py-0.5 text-[9px] font-bold rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
            >
              Bulan Ini
            </button>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-bold rounded-md bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 transition-all cursor-pointer ml-0.5"
                title="Reset Semua Filter ke Bawaan"
              >
                <RotateCcw className="w-2 h-2" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-end">
          
          {/* 1. Mode Tanggal & Pilihan Tanggal */}
          <div className="lg:col-span-5 space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-brand-500" />
                Filter Waktu
              </label>
              <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-700 rounded-md text-[9px] font-bold">
                <button
                  type="button"
                  onClick={() => setDateFilterMode('single')}
                  className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                    dateFilterMode === 'single'
                      ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-2xs font-extrabold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                >
                  Per Tanggal
                </button>
                <button
                  type="button"
                  onClick={() => setDateFilterMode('range')}
                  className={`px-2 py-0.5 rounded transition-all cursor-pointer ${
                    dateFilterMode === 'range'
                      ? 'bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-2xs font-extrabold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800'
                  }`}
                >
                  Rentang Tanggal
                </button>
              </div>
            </div>

            {dateFilterMode === 'single' ? (
              <div className="relative">
                <input
                  type="date"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 shadow-2xs"
                  id="filter-single-date"
                />
                <span className="absolute right-2.5 top-2 text-[9px] font-bold text-slate-500 dark:text-slate-400 pointer-events-none">
                  {getIndonesianDayName(singleDate)}
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 shadow-2xs"
                    title="Tanggal Awal"
                    id="filter-start-date"
                  />
                </div>
                <div>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 shadow-2xs"
                    title="Tanggal Akhir"
                    id="filter-end-date"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 2. Filter Per Group */}
          <div className="lg:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1">
              <Users className="w-3 h-3 text-brand-500" />
              Grup Kerja
            </label>
            <div className="relative">
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 cursor-pointer truncate shadow-2xs"
                id="filter-group"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Grup</option>
                {availableGroups.map((grp) => (
                  <option key={grp} value={grp} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{grp}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 3. Filter Per Divisi / Departemen */}
          <div className="lg:col-span-3 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1">
              <Building2 className="w-3 h-3 text-brand-500" />
              Divisi / Departemen
            </label>
            <div className="relative">
              <select
                value={selectedDepartment}
                onChange={(e) => setSelectedDepartment(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 cursor-pointer truncate shadow-2xs"
                id="filter-department"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Divisi / Dept</option>
                {availableDepartments.map((dept) => (
                  <option key={dept} value={dept} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{dept}</option>
                ))}
              </select>
            </div>
          </div>

          {/* 4. Filter Per Jabatan */}
          <div className="lg:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1">
              <Briefcase className="w-3 h-3 text-brand-500" />
              Jabatan
            </label>
            <div className="relative">
              <select
                value={selectedJabatan}
                onChange={(e) => setSelectedJabatan(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 cursor-pointer truncate shadow-2xs"
                id="filter-jabatan"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Jabatan</option>
                {availableJabatans.map((jab) => (
                  <option key={jab} value={jab} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{jab}</option>
                ))}
              </select>
            </div>
          </div>

        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2" id="kpi-grid">
        
        {/* KPI 1: Total Karyawan Terfilter */}
        <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl shadow-2xs border border-slate-200 dark:border-slate-700 flex flex-col justify-between transition-all hover:-translate-y-0.5 duration-200">
          <p className="text-[8.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-0.5">Total Karyawan</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-none">{stats.totalEmp}</h2>
            <span className="text-[9px] font-bold text-emerald-500">
              {stats.totalEmp === employees.length ? 'Semua' : 'Tersaring'}
            </span>
          </div>
          <span className="text-[8.5px] text-slate-500 dark:text-slate-400 font-semibold mt-1 block truncate">
            {selectedDepartment !== 'ALL' ? selectedDepartment : 'Semua Divisi'} • {selectedGroup !== 'ALL' ? selectedGroup : 'Semua Grup'}
          </span>
        </div>

        {/* KPI 2: Hadir (Standout Standalone Blue-Sky Card) */}
        <div className="bg-brand-600 dark:bg-brand-700 p-2.5 rounded-xl shadow-2xs border border-brand-500 dark:border-brand-600 flex flex-col justify-between transition-all hover:-translate-y-0.5 duration-200 text-white">
          <p className="text-[8.5px] font-black text-brand-100 uppercase tracking-widest mb-0.5">
            {dateFilterMode === 'single' ? 'Hadir Pada Tanggal' : 'Total Kehadiran'}
          </p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <h2 className="text-lg sm:text-xl font-black leading-none">{stats.persentaseKehadiran}%</h2>
            <span className="text-[9px] font-bold text-brand-200 underline">{stats.hadir} Org/Log</span>
          </div>
          <span className="text-[8.5px] text-brand-100 font-semibold mt-1 block truncate">
            {dateFilterMode === 'single' ? formatIndonesianDate(singleDate) : `${stats.totalJamKerja} jam kerja`}
          </span>
        </div>

        {/* KPI 3: Absensi Tidak Masuk */}
        <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl shadow-2xs border border-slate-200 dark:border-slate-700 flex flex-col justify-between transition-all hover:-translate-y-0.5 duration-200">
          <p className="text-[8.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-0.5">Izin / Sakit / Cuti</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-none">{stats.tidakHadir}</h2>
            <span className="text-[9px] font-bold text-amber-500">Record</span>
          </div>
          <span className="text-[8.5px] text-slate-500 dark:text-slate-400 font-semibold mt-1 block truncate">
            S: {stats.sakit} • I: {stats.ijin} • C: {stats.cuti} • A: {stats.alpha}
          </span>
        </div>

        {/* KPI 4: Lembur Terfilter */}
        <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl shadow-2xs border border-slate-200 dark:border-slate-700 flex flex-col justify-between transition-all hover:-translate-y-0.5 duration-200">
          <p className="text-[8.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-0.5">Total Lembur</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-none">{stats.totalLembur}</h2>
            <span className="text-[9px] font-bold text-indigo-500">Jam</span>
          </div>
          <span className="text-[8.5px] text-slate-500 dark:text-slate-400 font-semibold mt-1 block truncate">
            Akumulasi lembur tersaring
          </span>
        </div>

        {/* KPI 5: Estimasi Payroll Terfilter */}
        <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl shadow-2xs border border-slate-200 dark:border-slate-700 flex flex-col justify-between transition-all hover:-translate-y-0.5 duration-200 col-span-1 sm:col-span-2 lg:col-span-1">
          <p className="text-[8.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-0.5">Estimasi Payroll</p>
          <div className="mt-0.5">
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight font-mono">{formatRupiah(totalPayrollCost)}</h2>
          </div>
          <span className="text-[8.5px] text-slate-500 dark:text-slate-400 font-semibold mt-1 block truncate">
            {filteredEmployees.length} staf tersaring
          </span>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2" id="charts-container">
        
        {/* Line Chart: Trend Kehadiran */}
        <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-slate-700 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-start mb-1">
              <div>
                <h3 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1.5 uppercase">
                  <TrendingUp className="w-3 h-3 text-brand-500" />
                  Tren Kehadiran Harian (%)
                </h3>
                <p className="text-[9px] text-slate-500 dark:text-slate-400">
                  Persentase masuk staf ({dailyTrends.length} hari observasi)
                </p>
              </div>
            </div>

            {/* Custom SVG Line Chart */}
            <div className="h-30 relative w-full mt-1.5 flex items-end">
              <svg className="w-full h-full" viewBox="0 0 400 130">
                {/* Y-axis helper lines */}
                <line x1="30" y1="15" x2="380" y2="15" stroke="#e2e8f0" strokeDasharray="3 3" className="dark:stroke-slate-700" />
                <line x1="30" y1="65" x2="380" y2="65" stroke="#e2e8f0" strokeDasharray="3 3" className="dark:stroke-slate-700" />
                <line x1="30" y1="115" x2="380" y2="115" stroke="#cbd5e1" className="dark:stroke-slate-600" />

                {/* Y axis text */}
                <text x="5" y="19" className="fill-slate-500 dark:fill-slate-400 font-mono font-bold" fontSize="9">100%</text>
                <text x="10" y="69" className="fill-slate-500 dark:fill-slate-400 font-mono font-bold" fontSize="9">50%</text>
                <text x="15" y="119" className="fill-slate-500 dark:fill-slate-400 font-mono font-bold" fontSize="9">0%</text>

                {/* Draw line */}
                {dailyTrends.length > 0 && (
                  <>
                    {/* SVG Gradient */}
                    <defs>
                      <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.3" />
                        <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>

                    {/* Area path */}
                    {dailyTrends.length > 1 && (
                      <path
                        d={`M ${30 + 0 * (350 / Math.max(dailyTrends.length - 1, 1))} 115 ` + 
                          dailyTrends.map((t, idx) => {
                            const step = 350 / Math.max(dailyTrends.length - 1, 1);
                            const x = 30 + idx * step;
                            const y = 115 - (t.rate / 100) * 98;
                            return `L ${x} ${y}`;
                          }).join(' ') + ` L ${30 + (dailyTrends.length - 1) * (350 / Math.max(dailyTrends.length - 1, 1))} 115 Z`}
                        fill="url(#areaGrad)"
                      />
                    )}

                    {/* Stroke Line */}
                    {dailyTrends.length > 1 && (
                      <path
                        d={dailyTrends.map((t, idx) => {
                          const step = 350 / Math.max(dailyTrends.length - 1, 1);
                          const x = 30 + idx * step;
                          const y = 115 - (t.rate / 100) * 98;
                          return `${idx === 0 ? 'M' : 'L'} ${x} ${y}`;
                        }).join(' ')}
                        fill="none"
                        stroke="#0ea5e9"
                        strokeWidth="2.5"
                      />
                    )}

                    {/* Points and Labels */}
                    {dailyTrends.map((t, idx) => {
                      const step = dailyTrends.length > 1 ? 350 / (dailyTrends.length - 1) : 0;
                      const x = dailyTrends.length > 1 ? (30 + idx * step) : 200;
                      const y = 115 - (t.rate / 100) * 98;
                      return (
                        <g key={idx}>
                          <circle
                             cx={x}
                             cy={y}
                             r="3.5"
                             fill="#ffffff"
                             stroke="#0ea5e9"
                             strokeWidth="2"
                          />
                          <text
                            x={x}
                            y={y - 6}
                            fontSize="8"
                            textAnchor="middle"
                            fontWeight="black"
                            className="fill-sky-700 dark:fill-sky-400"
                          >
                            {t.rate}%
                          </text>
                          <text
                            x={x}
                            y="127"
                            fontSize="8"
                            textAnchor="middle"
                            className="fill-slate-600 dark:fill-slate-300 font-bold"
                          >
                            {t.date}
                          </text>
                        </g>
                      );
                    })}
                  </>
                )}
              </svg>
            </div>
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/50 flex justify-between text-[9px] text-slate-500 dark:text-slate-400 font-semibold">
            <span>Rata-rata: <b className="text-slate-800 dark:text-white font-black">{Math.round(dailyTrends.reduce((sum, t) => sum + t.rate, 0) / (dailyTrends.length || 1))}%</b></span>
            <span>Target: <b className="text-slate-800 dark:text-white font-black">95%</b></span>
          </div>
        </div>

        {/* Donut Chart: Distribusi Absensi */}
        <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-slate-700 shadow-2xs flex flex-col justify-between">
          <div>
            <h3 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1 mb-0.5 uppercase">
              <CheckCircle className="w-3 h-3 text-emerald-500" />
              Distribusi Status Absensi
            </h3>
            <p className="text-[9px] text-slate-500 dark:text-slate-400 mb-1.5">Akumulasi status pada filter aktif</p>
            
            {/* Donut SVG Rendering */}
            <div className="flex flex-row items-center gap-2.5 py-0.5">
              <div className="w-24 h-24 relative flex items-center justify-center shrink-0">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f1f5f9" strokeWidth="8" className="dark:stroke-slate-700" />
                  
                  {/* Slices */}
                  {donutData.reduce<React.ReactNode[]>((acc, item, idx) => {
                    const totalCount = statusDistribution.reduce((sum, i) => sum + i.count, 0) || 1;
                    if (item.count === 0) return acc;
                    
                    const strokeDash = `${(item.count / totalCount) * 251.2} 251.2`;
                    const previousTotal = statusDistribution.slice(0, idx).reduce((sum, i) => sum + i.count, 0);
                    const strokeOffset = -((previousTotal / totalCount) * 251.2);
                    
                    acc.push(
                      <circle
                        key={idx}
                        cx="50"
                        cy="50"
                        r="40"
                        fill="transparent"
                        stroke={item.color}
                        strokeWidth="10"
                        strokeDasharray={strokeDash}
                        strokeDashoffset={strokeOffset}
                        strokeLinecap="round"
                        className="transition-all duration-500"
                      />
                    );
                    return acc;
                  }, [])}
                </svg>
                {/* Center text */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-sm font-black text-slate-800 dark:text-white">
                    {filteredAttendance.length}
                  </span>
                  <span className="text-[7.5px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400">Total Log</span>
                </div>
              </div>
              
              {/* Legend */}
              <div className="flex-1 space-y-0.5">
                {statusDistribution.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[10px]">
                    <div className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ backgroundColor: item.color }}></span>
                      <span className="text-slate-600 dark:text-slate-300 font-medium">{item.name}</span>
                    </div>
                    <span className="font-bold text-slate-800 dark:text-white">{item.count} ({item.percent}%)</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          
          <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/50 text-center text-[9px] text-slate-500 dark:text-slate-400 font-semibold">
            {filteredEmployees.length} karyawan tersaring
          </div>
        </div>

        {/* Bar Chart: Pengeluaran Gaji */}
        <div className="bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-slate-700 shadow-2xs flex flex-col justify-between">
          <div>
            <h3 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1 mb-0.5 uppercase">
              <FileText className="w-3 h-3 text-blue-500" />
              Alokasi Komponen Payroll
            </h3>
            <p className="text-[9px] text-slate-500 dark:text-slate-400 mb-1.5">Estimasi alokasi karyawan terfilter</p>

            {/* Bar Chart rendering */}
            <div className="space-y-1.5 mt-1.5">
              {payrollComponents.map((comp, idx) => {
                const maxValue = Math.max(...payrollComponents.map(c => c.value)) || 1;
                const widthPercent = (comp.value / maxValue) * 100;
                
                return (
                  <div key={idx} className="space-y-0.5">
                    <div className="flex justify-between text-[10px] font-bold">
                      <span className="text-slate-600 dark:text-slate-300">{comp.name}</span>
                      <span className="text-slate-800 dark:text-white font-mono">{formatRupiah(comp.value)}</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-700 h-1 rounded-full overflow-hidden">
                      <div 
                        className="h-full rounded-full transition-all duration-500" 
                        style={{ 
                          width: `${widthPercent}%`,
                          backgroundColor: comp.color 
                        }}
                      ></div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-700/50 flex justify-between text-[9px] text-slate-500 dark:text-slate-400 font-semibold">
            <span>Rasio: <b className="text-slate-800 dark:text-white font-black">Gaji Pokok</b></span>
            <span>Total: <b className="text-slate-800 dark:text-white font-black font-mono">{formatRupiah(totalPayrollCost)}</b></span>
          </div>
        </div>

      </div>

      {/* Realtime Monitoring Alert & Activity Logs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2" id="dashboard-bottom">
        
        {/* Realtime Attendance Progress */}
        <div className="md:col-span-1 bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-slate-700 shadow-2xs">
          <h3 className="text-[11px] font-black text-slate-800 dark:text-white mb-2 uppercase">Monitoring Kehadiran Tersaring</h3>
          
          <div className="space-y-2">
            <div>
              <div className="flex justify-between text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                <span>Terkonfirmasi</span>
                <span>{stats.hadir} / {stats.totalEmp} Karyawan</span>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                <div 
                  className="bg-emerald-500 h-full rounded-full" 
                  style={{ width: `${stats.persentaseKehadiran}%` }}
                ></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <div className="bg-slate-50 dark:bg-slate-900/40 p-1.5 rounded-lg border border-slate-100 dark:border-slate-800">
                <span className="text-[8.5px] uppercase font-bold text-slate-500 dark:text-slate-400">Mangkir (Alpha)</span>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                  <span className="text-xs font-bold text-slate-800 dark:text-white">{stats.alpha} org</span>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/40 p-1.5 rounded-lg border border-slate-100 dark:border-slate-800">
                <span className="text-[8.5px] uppercase font-bold text-slate-500 dark:text-slate-400">Ijin/Sakit/Cuti</span>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                  <span className="text-xs font-bold text-slate-800 dark:text-white">{(stats.ijin + stats.sakit + stats.cuti)} org</span>
                </div>
              </div>
            </div>

            {stats.alpha > 0 && (
              <div className="bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 p-2 rounded-lg border border-red-100 dark:border-red-900/30 text-[10px] flex gap-1.5">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Perhatian:</span> Terdapat {stats.alpha} catatan mangkir (alpha). Hubungi koordinator.
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Latest Activity Logs from Fingerprint */}
        <div className="md:col-span-2 bg-white dark:bg-slate-800 p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-slate-700 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <h3 className="text-[11px] font-black text-slate-800 dark:text-white mb-0.5 uppercase">Riwayat Log Absensi Terakhir</h3>
                <p className="text-[9px] text-slate-500 dark:text-slate-400">Aliran data absensi sesuai kriteria filter aktif</p>
              </div>
              <span className="text-[9px] font-bold text-slate-400">
                {filteredAttendance.length} Log
              </span>
            </div>
            
            <div className="space-y-1 overflow-y-auto max-h-[140px]">
              {filteredAttendance.length === 0 ? (
                <div className="text-center py-4 text-slate-400 text-[10px] font-semibold">
                  Tidak ada catatan absensi untuk kriteria filter yang dipilih.
                </div>
              ) : (
                filteredAttendance
                  .filter(rec => rec.status === 'Hadir')
                  .slice(0, 5)
                  .map((rec, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs p-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/30 border border-slate-100 dark:border-slate-800/50 hover:bg-slate-100/50 dark:hover:bg-slate-900/50 transition-colors">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 rounded-md">
                          <CalendarCheck className="w-3 h-3" />
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 dark:text-white text-[10px]">{rec.nama}</p>
                          <p className="text-[8.5px] text-slate-500 dark:text-slate-400 font-medium">
                            {rec.nik} • {formatIndonesianDate(rec.tanggal)} {rec.jamMasuk ? `(${rec.jamMasuk} - ${rec.jamKeluar || '17:00'})` : ''}
                          </p>
                        </div>
                      </div>
                      
                      <div className="text-right">
                        <span className="inline-flex items-center gap-1 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 px-1.5 py-0.5 rounded font-bold text-[8.5px]">
                          <CheckCircle className="w-2 h-2" />
                          {rec.status}
                        </span>
                        {rec.jamLembur > 0 && (
                          <p className="text-[8px] text-indigo-500 mt-0.5 font-bold">+ {rec.jamLembur} jam lembur</p>
                        )}
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}
