import React from 'react';
import { useApp } from './AppContext';
import { 
  Menu, 
  Sun, 
  Moon, 
  User, 
  UserCheck, 
  ChevronDown, 
  Bell, 
  Cpu,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

interface TopbarProps {
  onToggleSidebar: () => void;
  isSidebarOpen?: boolean;
  isSidebarCollapsed?: boolean;
}

export default function Topbar({ onToggleSidebar, isSidebarOpen = false, isSidebarCollapsed = false }: TopbarProps) {
  const { currentUser, setCurrentUser, users, companyProfile, darkMode, toggleDarkMode, activeTab, logout } = useApp();

  const handleRoleChange = (userId: string) => {
    const user = users.find(u => u.id === userId);
    if (user) {
      setCurrentUser(user);
    }
  };

  // Humanize module header name
  const getTabTitle = () => {
    switch(activeTab) {
      case 'dashboard': return 'DASHBOARD MONITORING';
      case 'dashboard_personal': return 'DASHBOARD PERSONAL';
      case 'presensi': return 'TERMINAL PRESENSI BIOMETRIK';
      case 'karyawan': return 'DATA INDUK KARYAWAN';
      case 'karyawan_mutasi': return 'MANAJEMEN MUTASI & KONTRAK';
      case 'karyawan_prestasi': return 'PRESTASI & PENGHARGAAN';
      case 'karyawan_sp': return 'PELANGGARAN & SURAT PERINGATAN';
      case 'absensi': return 'LOG ABSENSI HARIAN';
      case 'lembur': return 'MANAJEMEN LEMBUR';
      case 'cuti': return 'MANAJEMEN CUTI';
      case 'calendar_nasional': return 'KALENDER HARI LIBUR';
      case 'payroll_config': return 'PENGATURAN GAJI KARYAWAN';
      case 'potongan_gaji': return 'POTONGAN GAJI NON-PERMANEN & KOPERASI';
      case 'rekap_payroll': return 'REKAP & SLIP GAJI';
      case 'thr': return 'PEMBAYARAN THR';
      case 'rekap_payroll_manajemen': return 'PAYROLL STAFF MANAJEMEN';
      case 'settings': return 'PENGATURAN SISTEM';
      default: return 'SISTEM HRD';
    }
  };

  const getTabSubtitle = () => {
    switch(activeTab) {
      case 'dashboard': return 'Statistik Real-time & Ringkasan Perusahaan';
      case 'dashboard_personal': return 'Portal Mandiri Karyawan, Presensi & Pengajuan Ijin';
      case 'presensi': return 'Scan Biometrik Wajah & Sidik Jari Sensor Fisik Real-time';
      case 'karyawan': return 'Administrasi Data Induk & Berkas Staff Karyawan';
      case 'karyawan_mutasi': return 'Pembaruan Kontrak Kerja, Pengangkatan Tetap & Resign Karyawan';
      case 'karyawan_prestasi': return 'Pencatatan Piagam, Reward & Karyawan Teladan';
      case 'karyawan_sp': return 'Monitoring Disiplin Kerja, Penerbitan SP & Pemutihan Sanksi';
      case 'absensi': return 'Log Kehadiran & Lembur Terintegrasi';
      case 'lembur': return 'Pengajuan, Rekapitulasi & Perhitungan Upah Lembur Karyawan';
      case 'cuti': return 'Pengajuan Cuti Karyawan, Saldo Kuota & Master Kategori Cuti';
      case 'calendar_nasional': return 'Hari Libur Nasional & Jadwal Kerja';
      case 'payroll_config': return 'Konfigurasi Struktur & Tunjangan Bulanan';
      case 'potongan_gaji': return 'Pengaturan Potongan Belanja Koperasi, Iuran & Variabel Bulanan';
      case 'rekap_payroll': return 'Tutup Buku & Cetak Slip Gaji Elektronik';
      case 'thr': return 'Kalkulasi Otomatis Tunjangan Hari Raya & Cetak Slip THR';
      case 'rekap_payroll_manajemen': return 'Manajemen Rahasia Data Induk, Pengaturan Gaji, Slip & THR Staff Manajemen';
      case 'settings': return 'Konfigurasi Profil Perusahaan, Manajemen User, & Database';
      default: return companyProfile.namaPerusahaan;
    }
  };

  return (
    <header className="sticky top-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 h-13 px-4 sm:px-6 flex items-center justify-between z-30 transition-colors" id="topbar-root">
      
      {/* Left items: Toggle & Title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 transition-colors cursor-pointer flex items-center gap-1.5"
          id="sidebar-toggle-btn"
          title="Collapse / Expand Menu Sidebar"
        >
          {/* Mobile & Tablet icon */}
          <span className="lg:hidden flex items-center">
            {isSidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </span>
          {/* Desktop icon */}
          <span className="hidden lg:flex items-center">
            {isSidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </span>
        </button>
        
        <div className="hidden sm:block">
          <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight uppercase" id="topbar-active-title">
            {getTabTitle()}
          </h1>
          <p className="text-[9px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider">
            {getTabSubtitle()}
          </p>
        </div>
      </div>

      {/* Right items: Controls */}
      <div className="flex items-center gap-2.5">
        
        {/* Connection status badge */}
        <div className="hidden md:flex items-center gap-1.5 bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[9px] font-bold px-2.5 py-1 rounded-full border border-brand-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-500 animate-pulse"></span>
          FINGERPRINT ONLINE
        </div>

        {/* Dark Mode Switcher */}
        <button
          onClick={toggleDarkMode}
          className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 rounded-lg transition-colors cursor-pointer border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
          title="Ganti Tema Visual"
          id="darkmode-toggle"
        >
          {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-slate-600" />}
        </button>

        {/* Notifications icon */}
        <div className="relative p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700 cursor-pointer">
          <Bell className="w-4 h-4" />
          <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-rose-500"></span>
        </div>

        <div className="h-6 w-[1px] bg-slate-200 dark:bg-slate-800 hidden sm:block"></div>

        {/* Role Changer Dropdown */}
        <div className="flex items-center gap-2" id="role-changer-panel">
          <div className="hidden lg:block text-right">
            <span className="text-[8px] text-slate-400 uppercase font-black tracking-widest block leading-tight">Uji Peran</span>
            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">{currentUser.nama.split(' ')[0]}</span>
          </div>
          
          <div className="relative flex items-center bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-2.5 py-1 rounded-lg gap-1.5 hover:border-slate-300 transition-colors">
            <UserCheck className="w-3.5 h-3.5 text-brand-500" />
            <select
              value={currentUser.id}
              onChange={(e) => handleRoleChange(e.target.value)}
              className="bg-transparent text-[11px] font-bold text-slate-800 dark:text-slate-200 focus:outline-none border-none pr-3 cursor-pointer"
              id="role-select"
            >
              {users.map(user => (
                <option key={user.id} value={user.id} className="dark:bg-slate-900">
                  {user.role} ({user.nama})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="h-6 w-[1px] bg-slate-200 dark:bg-slate-800"></div>

        {/* Log Out Button */}
        <button
          onClick={logout}
          className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200/50 dark:border-rose-900/30 rounded-lg transition-colors cursor-pointer inline-flex items-center justify-center"
          title="Keluar dari Aplikasi"
        >
          <LogOut className="w-4 h-4" />
        </button>

      </div>

    </header>
  );
}
