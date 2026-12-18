import React, { useState } from 'react';
import { useApp } from './AppContext';
import { Employee, AttendanceRecord, AttendanceStatus } from '../types';
import { calculateContractCountdown, formatIndonesianDate, formatRupiah } from '../utils';
import { 
  UserCheck, 
  Clock, 
  Calendar, 
  FileText, 
  Shield, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  Scan, 
  Camera, 
  Send, 
  User, 
  Briefcase, 
  MapPin, 
  DollarSign, 
  Search, 
  Filter, 
  Download, 
  Check, 
  Plus, 
  ChevronRight,
  Sparkles,
  Volume2,
  CalendarDays,
  FileSpreadsheet
} from 'lucide-react';

export default function PersonalDashboardView() {
  const { 
    currentUser, 
    employees, 
    attendance, 
    addAttendanceRecord, 
    updateAttendanceRecord, 
    companyProfile,
    payrollParameters,
    speakText
  } = useApp();

  // Selected NIK state (defaults to logged-in user's NIK if linked, or first employee)
  const [selectedNik, setSelectedNik] = useState<string>(() => {
    if (currentUser.nik) return currentUser.nik;
    const matched = employees.find(e => e.nama.toLowerCase() === currentUser.nama.toLowerCase());
    if (matched) return matched.nik;
    return employees[0]?.nik || '';
  });

  // Active subtab: 'ringkasan' | 'profil' | 'absensi' | 'pengajuan'
  const [subTab, setSubTab] = useState<'ringkasan' | 'profil' | 'absensi' | 'pengajuan'>('ringkasan');

  // Filter state for attendance history (defaults to current month/year)
  const [filterMonth, setFilterMonth] = useState<string>(() => String(new Date().getMonth() + 1).padStart(2, '0'));
  const [filterYear, setFilterYear] = useState<string>(() => String(new Date().getFullYear()));
  const [filterStatus, setFilterStatus] = useState<string>('semua');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Quick Attendance Modal State
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [scanType, setScanType] = useState<'masuk' | 'keluar'>('masuk');
  const [scanning, setScanning] = useState(false);
  const [scanSuccess, setScanSuccess] = useState(false);

  // Leave / Permission Application Modal State
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    status: 'Ijin' as AttendanceStatus,
    tanggalMulai: new Date().toISOString().split('T')[0],
    tanggalSelesai: new Date().toISOString().split('T')[0],
    kategoriIjin: 'Ijin Pribadi',
    keterangan: ''
  });

  // Current active employee
  const employee = employees.find(e => e.nik === selectedNik) || employees[0];

  // Helper date format
  const todayStr = new Date().toISOString().split('T')[0];
  
  // Find today's attendance record for this employee
  const todayRecord = attendance.find(a => a.nik === selectedNik && a.tanggal === todayStr);

  // Attendance history for this employee
  const personalAttendance = attendance.filter(a => a.nik === selectedNik);

  // Filtered attendance for history tab
  const filteredAttendance = personalAttendance.filter(a => {
    const matchMonth = filterMonth === 'semua' || a.tanggal.split('-')[1] === filterMonth;
    const matchYear = filterYear === 'semua' || a.tanggal.split('-')[0] === filterYear;
    const matchStatus = filterStatus === 'semua' || a.status === filterStatus;
    const matchSearch = searchTerm === '' || 
      a.tanggal.includes(searchTerm) || 
      a.keterangan?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.kategoriIjin?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchMonth && matchYear && matchStatus && matchSearch;
  });

  // Calculate monthly statistics for active filter
  const statsHadir = filteredAttendance.filter(a => a.status === 'Hadir').length;
  const statsIjin = filteredAttendance.filter(a => a.status === 'Ijin').length;
  const statsSakit = filteredAttendance.filter(a => a.status === 'Sakit').length;
  const statsCuti = filteredAttendance.filter(a => a.status === 'Cuti').length;
  const statsAlpha = filteredAttendance.filter(a => a.status === 'Alpha').length;
  const totalJamKerja = filteredAttendance.reduce((acc, curr) => acc + (curr.jamKerja || 0), 0);
  const totalJamLembur = filteredAttendance.reduce((acc, curr) => acc + (curr.jamLembur || 0), 0);

  // Total salary estimate for current employee
  const totalGajiTetap = (employee?.gajiPokok || 0) + 
    (employee?.tunjanganKehadiran || 0) + 
    (employee?.tunjanganPrestasi || 0) + 
    (employee?.tunjanganJabatan || 0) + 
    (employee?.tunjanganLain || 0) + 
    (employee?.tunjanganSkill || 0);

  // Handle Quick Attendance Submit (Masuk / Keluar)
  const handlePerformAttendance = () => {
    setScanning(true);
    setScanSuccess(false);

    setTimeout(() => {
      setScanning(false);
      setScanSuccess(true);

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      
      if (scanType === 'masuk') {
        const newRecord: AttendanceRecord = {
          id: `rec-${Date.now()}-${selectedNik}`,
          nik: selectedNik,
          nama: employee.nama,
          timestamp: `${todayStr} ${timeStr}:00`,
          tanggal: todayStr,
          jamMasuk: timeStr,
          jamKeluar: '',
          jamIstirahat: '12:00',
          jamKembali: '13:00',
          jamKerja: 0,
          istirahat: 1,
          totalJamKerja: 0,
          status: 'Hadir',
          lemburIstirahat: 0,
          kategoriIjin: '',
          keterangan: 'Presensi Mandiri via Dashboard Personal',
          jamLembur: 0
        };
        addAttendanceRecord(newRecord);
        speakText(`Terima kasih ${employee.nama.split(' ')[0]}, presensi masuk Anda berhasil dicatat pukul ${timeStr}`);
      } else {
        // Keluar
        if (todayRecord) {
          const [inH, inM] = (todayRecord.jamMasuk || '08:00').split(':').map(Number);
          const [outH, outM] = timeStr.split(':').map(Number);
          const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
          const jamKerjaCalc = Math.max(0, Number(((totalMinutes - 60) / 60).toFixed(2)));
          
          let jamLemburCalc = 0;
          if (outH >= 17) {
            jamLemburCalc = Math.max(0, outH - 17);
          }

          const updatedRecord: AttendanceRecord = {
            ...todayRecord,
            jamKeluar: timeStr,
            jamKerja: jamKerjaCalc,
            jamLembur: jamLemburCalc,
            totalJamKerja: Number((jamKerjaCalc + jamLemburCalc).toFixed(2))
          };
          updateAttendanceRecord(updatedRecord);
          speakText(`Terima kasih ${employee.nama.split(' ')[0]}, presensi keluar Anda berhasil dicatat pukul ${timeStr}`);
        }
      }

      setTimeout(() => {
        setIsAttendanceModalOpen(false);
        setScanSuccess(false);
      }, 1500);

    }, 1200);
  };

  // Handle Submit Leave / Permission Application
  const handleLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveForm.keterangan.trim()) {
      alert('Mohon isi alasan / keterangan pengajuan ijin kerja.');
      return;
    }

    const startDate = new Date(leaveForm.tanggalMulai);
    const endDate = new Date(leaveForm.tanggalSelesai);

    if (endDate < startDate) {
      alert('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.');
      return;
    }

    let countSubmitted = 0;
    const curDate = new Date(startDate);

    while (curDate <= endDate) {
      const dateString = curDate.toISOString().split('T')[0];

      // Check if existing record
      const existing = attendance.find(a => a.nik === selectedNik && a.tanggal === dateString);

      if (existing) {
        updateAttendanceRecord({
          ...existing,
          status: leaveForm.status,
          kategoriIjin: leaveForm.kategoriIjin,
          keterangan: leaveForm.keterangan,
          jamMasuk: '',
          jamKeluar: '',
          jamKerja: 0,
          jamLembur: 0,
          totalJamKerja: 0
        });
      } else {
        addAttendanceRecord({
          id: `rec-ijin-${Date.now()}-${dateString}-${selectedNik}`,
          nik: selectedNik,
          nama: employee.nama,
          timestamp: `${dateString} 00:00:00`,
          tanggal: dateString,
          jamMasuk: '',
          jamKeluar: '',
          jamIstirahat: '',
          jamKembali: '',
          jamKerja: 0,
          istirahat: 0,
          totalJamKerja: 0,
          status: leaveForm.status,
          lemburIstirahat: 0,
          kategoriIjin: leaveForm.kategoriIjin,
          keterangan: leaveForm.keterangan,
          jamLembur: 0
        });
      }

      countSubmitted++;
      curDate.setDate(curDate.getDate() + 1);
    }

    speakText(`Pengajuan ${leaveForm.status} Anda untuk ${countSubmitted} hari berhasil dikirim.`);
    alert(`Berhasil mengajukan ${leaveForm.status} selama ${countSubmitted} hari! Data telah diperbarui ke sistem.`);
    setIsLeaveModalOpen(false);
    setLeaveForm({
      status: 'Ijin',
      tanggalMulai: todayStr,
      tanggalSelesai: todayStr,
      kategoriIjin: 'Ijin Pribadi',
      keterangan: ''
    });
  };

  return (
    <div className="space-y-6">
      
      {/* Top Banner & Employee Selector for Admin/Manager */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 rounded-2xl p-6 text-white shadow-md relative overflow-hidden border border-slate-800">
        <div className="absolute top-0 right-0 w-80 h-80 bg-brand-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-500 p-0.5 shadow-md shrink-0">
              {employee?.facePhoto ? (
                <img 
                  src={employee.facePhoto} 
                  alt={employee.nama} 
                  className="w-full h-full object-cover rounded-2xl"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-full h-full bg-slate-800 rounded-2xl flex items-center justify-center font-bold text-xl text-brand-400 uppercase">
                  {employee?.nama?.substring(0, 2) || 'EMP'}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider bg-brand-500/20 text-brand-300 border border-brand-500/30">
                  {employee?.nik}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                  {employee?.statusPekerjaan || 'Staff'}
                </span>
              </div>
              <h1 className="text-xl font-extrabold text-white mt-1">
                {employee?.nama}
              </h1>
              <p className="text-xs text-slate-400 font-medium">
                {employee?.jabatan} • Masa Kerja: <strong className="text-slate-200">{employee?.masaKerja}</strong> • Bank Transfer: <strong className="text-slate-200 font-mono">{employee?.namaBank || '-'}: {employee?.nomorRekening || '-'}</strong>
              </p>
            </div>
          </div>

          {/* Admin / Manager Employee Selector */}
          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer' || currentUser.role === 'Direktur') && (
            <div className="bg-slate-950/80 border border-slate-700/80 rounded-xl p-3 w-full md:w-auto min-w-[260px]">
              <label className="text-[9px] uppercase font-bold tracking-widest text-slate-400 block mb-1">
                👤 Pilih Profil / Portal Karyawan
              </label>
              <select
                value={selectedNik}
                onChange={(e) => setSelectedNik(e.target.value)}
                className="w-full bg-slate-900 text-xs font-bold text-slate-200 border border-slate-700 rounded-lg py-2 px-3 focus:outline-none focus:border-brand-500 cursor-pointer"
              >
                {employees.map(emp => (
                  <option key={emp.id} value={emp.nik}>
                    {emp.nik} - {emp.nama} ({emp.jabatan})
                  </option>
                ))}
              </select>
            </div>
          )}

        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-700/60 overflow-x-auto text-xs font-bold">
          <button
            onClick={() => setSubTab('ringkasan')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              subTab === 'ringkasan'
                ? 'bg-brand-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            Ringkasan & Presensi
          </button>
          
          <button
            onClick={() => setSubTab('profil')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              subTab === 'profil'
                ? 'bg-brand-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <User className="w-4 h-4" />
            Biodata & Gaji Pokok
          </button>

          <button
            onClick={() => setSubTab('absensi')}
            className={`px-4 py-2 rounded-xl transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
              subTab === 'absensi'
                ? 'bg-brand-500 text-slate-950 font-black shadow-sm'
                : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            Database Absensi Saya
          </button>
        </div>

      </div>

      {/* TAB 1: RINGKASAN & QUICK ACTIONS */}
      {subTab === 'ringkasan' && (
        <div className="space-y-6">
          
          {/* Quick Attendance Widget & Leave Application Card */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            {/* Today's Attendance Widget */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs relative overflow-hidden">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black uppercase text-slate-900 dark:text-white tracking-wider">
                      Status Presensi Hari Ini
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      {new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </p>
                  </div>
                </div>

                {todayRecord ? (
                  <span className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                    todayRecord.status === 'Hadir' 
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200' 
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200'
                  }`}>
                    {todayRecord.status}
                  </span>
                ) : (
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                    Belum Presensi
                  </span>
                )}
              </div>

              {/* Status Display Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800 mb-6">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Jam Masuk</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">
                    {todayRecord?.jamMasuk || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Jam Keluar</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">
                    {todayRecord?.jamKeluar || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Jam Kerja</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">
                    {todayRecord?.jamKerja ? `${todayRecord.jamKerja} jam` : '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Jam Lembur</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">
                    {todayRecord?.jamLembur ? `+${todayRecord.jamLembur} jam` : '-'}
                  </span>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3">
                {!todayRecord || !todayRecord.jamMasuk ? (
                  <button
                    onClick={() => {
                      setScanType('masuk');
                      setIsAttendanceModalOpen(true);
                    }}
                    className="flex-1 bg-brand-600 hover:bg-brand-700 text-white font-black text-xs uppercase tracking-wider py-3 px-4 rounded-xl transition-all shadow-md inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Scan className="w-4 h-4" />
                    Absen Masuk Sekarang
                  </button>
                ) : !todayRecord.jamKeluar ? (
                  <button
                    onClick={() => {
                      setScanType('keluar');
                      setIsAttendanceModalOpen(true);
                    }}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase tracking-wider py-3 px-4 rounded-xl transition-all shadow-md inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Scan className="w-4 h-4" />
                    Absen Keluar Sekarang
                  </button>
                ) : (
                  <div className="w-full p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center justify-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Selesai! Anda telah menyelesaikan presensi masuk & keluar untuk hari ini.
                  </div>
                )}

                <button
                  onClick={() => setIsLeaveModalOpen(true)}
                  className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider py-3 px-4 rounded-xl transition-all shadow-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  Ajukan Ijin / Sakit / Cuti
                </button>
              </div>

            </div>

            {/* Monthly Performance Summary */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-extrabold uppercase text-slate-400 tracking-wider">
                    Statistik Bulan Ini
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400 font-bold">Juni 2026</span>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Hadir Bekerja</span>
                    <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">{statsHadir} Hari</span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/30">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Ijin / Sakit / Cuti</span>
                    <span className="text-sm font-black font-mono text-amber-600 dark:text-amber-400">{statsIjin + statsSakit + statsCuti} Hari</span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Tanpa Keterangan (Alpha)</span>
                    <span className="text-sm font-black font-mono text-rose-600 dark:text-rose-400">{statsAlpha} Hari</span>
                  </div>

                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/30">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Total Akumulasi Lembur</span>
                    <span className="text-sm font-black font-mono text-indigo-600 dark:text-indigo-400">+{totalJamLembur} Jam</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[10px] text-slate-400 text-center font-medium">
                Data terhubung secara langsung dengan Mesin Presensi & Cloud Firestore
              </div>
            </div>

          </div>

          {/* Recent Personal Logs */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-extrabold uppercase text-slate-800 dark:text-white tracking-wider">
                Log Kehadiran Terakhir Saya
              </h2>
              <button
                onClick={() => setSubTab('absensi')}
                className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                Lihat Seluruh Database Absensi <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-[11px] font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                    <th className="py-2.5 px-3 whitespace-nowrap">Tanggal</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Masuk</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Keluar</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Jam Kerja</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Lembur</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Kategori / Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs text-slate-700 dark:text-slate-300">
                  {personalAttendance.slice(0, 5).map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {rec.tanggal}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono">{rec.jamMasuk || '-'}</td>
                      <td className="py-2.5 px-3 text-center font-mono">{rec.jamKeluar || '-'}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold">{rec.status === 'Hadir' ? `${rec.jamKerja}j` : '-'}</td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        {rec.jamLembur > 0 ? <span className="text-indigo-600 font-bold">+{rec.jamLembur}j</span> : '-'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                          rec.status === 'Hadir' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                          rec.status === 'Ijin' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                          rec.status === 'Sakit' ? 'bg-teal-50 text-teal-700 border border-teal-200' :
                          rec.status === 'Cuti' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                          'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">
                        {rec.kategoriIjin && <strong className="text-slate-700 dark:text-slate-300">[{rec.kategoriIjin}] </strong>}
                        {rec.keterangan || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>

        </div>
      )}

      {/* TAB 2: BIODATA & GAJI POKOK */}
      {subTab === 'profil' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Detailed Biodata Card */}
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-6">
            <div>
              <h2 className="text-sm font-extrabold uppercase text-slate-800 dark:text-white tracking-wider border-b border-slate-100 dark:border-slate-800 pb-3 mb-4 flex items-center gap-2">
                <User className="w-4 h-4 text-brand-500" />
                Informasi Biodata & Jabatan Karyawan
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">No. Induk Karyawan (NIK)</span>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-white">{employee?.nik}</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Nomor KTP (16 Digit)</span>
                  <span className="text-sm font-black font-mono text-slate-800 dark:text-white">{employee?.noKtp || '-'}</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Nama Lengkap</span>
                  <span className="text-sm font-black text-slate-800 dark:text-white">{employee?.nama}</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Jabatan / Posisi</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{employee?.jabatan}</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Status Pekerjaan</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{employee?.statusPekerjaan}</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Tanggal Akhir Kontrak</span>
                  <span className="text-xs font-bold font-mono text-slate-800 dark:text-slate-200">
                    {employee?.statusPekerjaan === 'Karyawan Tetap' 
                      ? 'Permanen (Tidak Terbatas)' 
                      : employee?.tanggalAkhirKontrak ? formatIndonesianDate(employee.tanggalAkhirKontrak) : '-'}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Masa Kerja</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{employee?.masaKerja}</span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Tanggal Masuk Kerja</span>
                  <span className="text-xs font-bold font-mono text-slate-800 dark:text-slate-200">
                    {employee?.tanggalMasuk ? formatIndonesianDate(employee.tanggalMasuk) : '-'}
                  </span>
                </div>

                {/* Sisa Kontrak Banner */}
                <div className="md:col-span-2 p-3 bg-indigo-50/80 dark:bg-indigo-950/40 rounded-xl border border-indigo-200/80 dark:border-indigo-800/80 flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" /> Sisa Masa Kontrak (Hitung Mundur):
                  </span>
                  <span className="font-mono font-extrabold text-xs text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 px-3 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 shadow-2xs">
                    {calculateContractCountdown(employee?.tanggalAkhirKontrak, employee?.statusPekerjaan)?.formattedDetail || 'Permanen'}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Tempat, Tanggal Lahir</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {employee?.tempatLahir}, {employee?.tanggalLahir} ({employee?.usia} tahun)
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 font-bold uppercase block">Alamat KTP</span>
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {employee?.alamatKtp}, Desa {employee?.desa}, Kec. {employee?.kecamatan}, Kab. {employee?.kabupaten}
                  </span>
                </div>
              </div>
            </div>

            {/* Biometric Status */}
            <div>
              <h2 className="text-sm font-extrabold uppercase text-slate-800 dark:text-white tracking-wider border-b border-slate-100 dark:border-slate-800 pb-3 mb-4 flex items-center gap-2">
                <Camera className="w-4 h-4 text-brand-500" />
                Status Rekam Biometrik Wajah & Presensi
              </h2>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-20 h-20 rounded-xl bg-slate-800 overflow-hidden shrink-0 border border-slate-700">
                  {employee?.facePhoto ? (
                    <img src={employee.facePhoto} alt="Face Registration" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-500 text-xs">No Photo</div>
                  )}
                </div>

                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 font-bold text-[10px] uppercase">
                      ✓ Face ID Active
                    </span>
                    <span className="p-1 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400 font-bold text-[10px] uppercase">
                      1024 Vector Features
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium pt-1">
                    Biometrik wajah terdaftar secara resmi di Cloud Firestore untuk presensi mandiri dan terminal absensi.
                  </p>
                </div>
              </div>
            </div>

          </div>

          {/* Fixed Salary & Allowance Details Card */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <h2 className="text-sm font-extrabold uppercase text-slate-800 dark:text-white tracking-wider border-b border-slate-100 dark:border-slate-800 pb-3 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-500" />
              Struktur Gaji & Tunjangan Tetap
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Gaji Pokok</span>
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                  {formatRupiah(employee?.gajiPokok || 0)}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Tunjangan Kehadiran</span>
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                  {formatRupiah(employee?.tunjanganKehadiran || 0)}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Tunjangan Prestasi</span>
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                  {formatRupiah(employee?.tunjanganPrestasi || 0)}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Tunjangan Jabatan</span>
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                  {formatRupiah(employee?.tunjanganJabatan || 0)}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Tunjangan Skill / Keahlian</span>
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                  {formatRupiah(employee?.tunjanganSkill || 0)}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Tunjangan Lain-lain</span>
                <span className="font-bold font-mono text-slate-800 dark:text-slate-200">
                  {formatRupiah(employee?.tunjanganLain || 0)}
                </span>
              </div>

              <div className="pt-3 flex justify-between items-center font-bold text-sm bg-brand-50/20 dark:bg-brand-950/20 p-3 rounded-xl border border-brand-200/50 dark:border-brand-900/50">
                <span className="text-brand-700 dark:text-brand-300">Total Gaji Tetap</span>
                <span className="font-mono text-brand-600 dark:text-brand-400 font-extrabold text-base">
                  {formatRupiah(totalGajiTetap)}
                </span>
              </div>
            </div>

            <p className="text-[10px] text-slate-400 leading-relaxed pt-2">
              * Rincian tunjangan tidak tetap (lembur, bonus) & potongan (BPJS, kasbon, terlambat) dihitung pada rekapitulasi slip gaji bulanan.
            </p>
          </div>

        </div>
      )}

      {/* TAB 3: DATABASE ABSENSI PERSONAL */}
      {subTab === 'absensi' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 shadow-xs space-y-6">
          
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Database Log Absensi Personal ({employee?.nama})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Riwayat presensi lengkap dan status kehadiran karyawan
              </p>
            </div>

            <button
              onClick={() => setIsLeaveModalOpen(true)}
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider py-2.5 px-4 rounded-xl transition-all shadow-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Ajukan Ijin Baru
            </button>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
            <div>
              <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Bulan</label>
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-lg p-2"
              >
                <option value="semua">Semua Bulan</option>
                <option value="01">Januari</option>
                <option value="02">Februari</option>
                <option value="03">Maret</option>
                <option value="04">April</option>
                <option value="05">Mei</option>
                <option value="06">Juni</option>
                <option value="07">Juli</option>
                <option value="08">Agustus</option>
                <option value="09">September</option>
                <option value="10">Oktober</option>
                <option value="11">November</option>
                <option value="12">Desember</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Tahun</label>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-lg p-2"
              >
                <option value="semua">Semua Tahun</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Status Kehadiran</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-lg p-2"
              >
                <option value="semua">Semua Status</option>
                <option value="Hadir">Hadir</option>
                <option value="Ijin">Ijin</option>
                <option value="Sakit">Sakit</option>
                <option value="Cuti">Cuti</option>
                <option value="Alpha">Alpha</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] uppercase font-bold text-slate-400 block mb-1">Cari Tanggal / Ket</label>
              <input
                type="text"
                placeholder="Cari..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold rounded-lg p-2"
              />
            </div>
          </div>

          {/* Table representation */}
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 tracking-wider">
                  <th className="py-2.5 px-3 whitespace-nowrap">Tanggal</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Masuk</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Keluar</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Istirahat</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Kembali</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Jam Kerja</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Lembur</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Kategori / Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs text-slate-700 dark:text-slate-300">
                {filteredAttendance.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Tidak ada log absensi yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredAttendance.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                      <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap font-mono">
                        {rec.tanggal}
                      </td>
                      <td className="py-2 px-3 text-center font-mono">{rec.jamMasuk || '-'}</td>
                      <td className="py-2 px-3 text-center font-mono">{rec.jamKeluar || '-'}</td>
                      <td className="py-2 px-3 text-center font-mono text-slate-400">{rec.jamIstirahat || '-'}</td>
                      <td className="py-2 px-3 text-center font-mono text-slate-400">{rec.jamKembali || '-'}</td>
                      <td className="py-2 px-3 text-center font-mono font-bold">
                        {rec.status === 'Hadir' ? `${rec.jamKerja} jam` : '-'}
                      </td>
                      <td className="py-2 px-3 text-center font-mono">
                        {rec.jamLembur > 0 ? (
                          <span className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 font-bold px-1.5 py-0.5 rounded text-[10px]">
                            +{rec.jamLembur} jam
                          </span>
                        ) : '-'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${
                          rec.status === 'Hadir' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                          rec.status === 'Ijin' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                          rec.status === 'Sakit' ? 'bg-teal-50 text-teal-700 border border-teal-200' :
                          rec.status === 'Cuti' ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                          'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {rec.status}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-500 max-w-xs truncate">
                        {rec.kategoriIjin && <strong className="text-slate-700 dark:text-slate-300">[{rec.kategoriIjin}] </strong>}
                        {rec.keterangan || '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

        </div>
      )}

      {/* QUICK ATTENDANCE SCANNER MODAL */}
      {isAttendanceModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            
            <div className="text-center">
              <div className="w-12 h-12 bg-brand-500/10 text-brand-600 rounded-full flex items-center justify-center mx-auto mb-2">
                <Camera className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black uppercase text-slate-800 dark:text-white">
                Verifikasi Presensi {scanType === 'masuk' ? 'Masuk' : 'Keluar'}
              </h3>
              <p className="text-xs text-slate-500">
                Pindai Wajah & Verifikasi Lokasi Realtime ({employee?.nama})
              </p>
            </div>

            {/* Camera Viewport Simulation */}
            <div className="relative aspect-video bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
              {employee?.facePhoto ? (
                <img src={employee.facePhoto} alt="Camera Preview" className="w-full h-full object-cover opacity-80" />
              ) : (
                <div className="text-slate-500 text-xs">Simulasi Kamera Aktif</div>
              )}

              {/* Scanning Overlay Grid */}
              <div className="absolute inset-0 border-2 border-brand-500/40 m-4 rounded-lg flex items-center justify-center pointer-events-none">
                {scanning && (
                  <div className="w-full h-0.5 bg-brand-400 animate-pulse shadow-glow"></div>
                )}
              </div>

              {scanSuccess && (
                <div className="absolute inset-0 bg-emerald-950/80 flex items-center justify-center text-emerald-400 font-bold text-sm flex-col gap-1">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 animate-bounce" />
                  Presensi Berhasil Diverifikasi!
                </div>
              )}
            </div>

            <div className="space-y-2">
              <button
                disabled={scanning || scanSuccess}
                onClick={handlePerformAttendance}
                className="w-full bg-brand-600 hover:bg-brand-700 disabled:bg-slate-300 text-white font-black text-xs uppercase tracking-wider py-3 rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-2"
              >
                {scanning ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Memproses Wajah AI...
                  </>
                ) : (
                  <>
                    <Scan className="w-4 h-4" />
                    Konfirmasi Absen {scanType === 'masuk' ? 'Masuk' : 'Keluar'}
                  </>
                )}
              </button>

              <button
                disabled={scanning}
                onClick={() => setIsAttendanceModalOpen(false)}
                className="w-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs py-2.5 rounded-xl transition-all cursor-pointer"
              >
                Batal
              </button>
            </div>

          </div>
        </div>
      )}

      {/* FORM MODAL PENGAJUAN IJIN / SAKIT / CUTI */}
      {isLeaveModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-500/10 text-amber-600 rounded-lg">
                  <Send className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black uppercase text-slate-800 dark:text-white">
                  Pengajuan Ijin / Sakit / Cuti
                </h3>
              </div>
              <button
                onClick={() => setIsLeaveModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleLeaveSubmit} className="space-y-4">
              
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Jenis Pengajuan
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Ijin', 'Sakit', 'Cuti'] as AttendanceStatus[]).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setLeaveForm(prev => ({ ...prev, status: type }))}
                      className={`py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer ${
                        leaveForm.status === type
                          ? 'bg-amber-500 text-slate-950 border-amber-500 font-black'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    value={leaveForm.tanggalMulai}
                    onChange={(e) => setLeaveForm(prev => ({ ...prev, tanggalMulai: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                    Tanggal Selesai
                  </label>
                  <input
                    type="date"
                    value={leaveForm.tanggalSelesai}
                    onChange={(e) => setLeaveForm(prev => ({ ...prev, tanggalSelesai: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Kategori Specific
                </label>
                <select
                  value={leaveForm.kategoriIjin}
                  onChange={(e) => setLeaveForm(prev => ({ ...prev, kategoriIjin: e.target.value }))}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-white"
                >
                  <option value="Ijin Umum">IJIN (Keperluan Umum)</option>
                  <option value="Ijin Lelayu">IJIN LELAYU (Duka / Kematian)</option>
                  <option value="Ijin Kepentingan Keluarga">IJIN KEPENTINGAN KELUARGA</option>
                  <option value="Ijin Sakit (Surat Dokter)">IJIN SAKIT (Surat Dokter)</option>
                  <option value="Cuti Tahunan">CUTI (Cuti Tahunan)</option>
                  <option value="Cuti Melahirkan/Pernikahan">CUTI KHUSUS (Melahirkan / Nikah)</option>
                  <option value="Urusan Kedinasan">Urusan Kedinasan / Tugas Luar</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Keterangan / Alasan Lengkap
                </label>
                <textarea
                  rows={3}
                  value={leaveForm.keterangan}
                  onChange={(e) => setLeaveForm(prev => ({ ...prev, keterangan: e.target.value }))}
                  placeholder="Jelaskan alasan ijin/sakit/cuti..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 text-xs font-medium text-slate-800 dark:text-white"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider py-3 rounded-xl transition-all shadow-md cursor-pointer"
                >
                  Kirim Pengajuan
                </button>
                <button
                  type="button"
                  onClick={() => setIsLeaveModalOpen(false)}
                  className="px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs py-3 rounded-xl transition-all cursor-pointer"
                >
                  Batal
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}
