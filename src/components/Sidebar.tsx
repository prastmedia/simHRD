import React, { useState, useMemo } from 'react';
import { useApp } from './AppContext';
import { hasPermission } from '../permissions';
import { calculateContractCountdown } from '../utils';
import { 
  Home, 
  Users, 
  Calendar, 
  DollarSign, 
  FileSpreadsheet, 
  Cpu, 
  Moon, 
  Sun,
  Shield,
  Clock,
  Menu,
  ChevronLeft,
  ChevronDown,
  ChevronRight,
  Settings,
  Scan,
  UserCheck,
  Zap,
  CalendarDays,
  Gift,
  ArrowRightLeft,
  Award,
  AlertTriangle,
  ShoppingBag,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  isCollapsed?: boolean;
  setIsCollapsed?: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  onToggleSidebar?: () => void;
}

export default function Sidebar({ 
  isOpen, 
  setIsOpen, 
  isCollapsed = false, 
  setIsCollapsed,
  onToggleSidebar 
}: SidebarProps) {
  const { activeTab, setTab, manajemenSubTab, setManajemenSubTab, currentUser, resetAllData, confirmDelete, companyProfile, employees, prestasiRecords, pelanggaranSpRecords } = useApp();
  const [isKaryawanMenuOpen, setIsKaryawanMenuOpen] = useState(true);
  const [isManajemenPayrollMenuOpen, setIsManajemenPayrollMenuOpen] = useState(true);

  const handleToggle = () => {
    if (onToggleSidebar) {
      onToggleSidebar();
    } else if (typeof window !== 'undefined' && window.innerWidth >= 1024 && setIsCollapsed) {
      setIsCollapsed(prev => !prev);
    } else {
      setIsOpen(!isOpen);
    }
  };

  // Expiring contracts alert count
  const expiringContractsCount = useMemo(() => {
    return employees.filter(e => {
      if ((e.statusKaryawan || 'Aktif') !== 'Aktif') return false;
      if (e.statusPekerjaan !== 'Kontrak' && e.statusPekerjaan !== 'Outsourcing') return false;
      const cd = calculateContractCountdown(e.tanggalAkhirKontrak, e.statusPekerjaan);
      return cd?.isExpiringSoon || cd?.isExpired;
    }).length;
  }, [employees]);

  // Active SP alerts count
  const activeSpCount = useMemo(() => {
    return pelanggaranSpRecords.filter(r => r.statusSp === 'Aktif Berlaku').length;
  }, [pelanggaranSpRecords]);

  const allMenuItems = [
    { id: 'dashboard', label: 'Dashboard Utama', icon: Home },
    { id: 'dashboard_personal', label: 'Dashboard Personal', icon: UserCheck },
    { id: 'presensi', label: 'PRESENSI', icon: Scan },
    { id: 'karyawan', label: 'Database Karyawan', icon: Users, isParent: true },
    { id: 'absensi', label: 'Log Absensi Harian', icon: Clock },
    { id: 'lembur', label: 'Manajemen Lembur', icon: Zap },
    { id: 'cuti', label: 'Manajemen Cuti', icon: CalendarDays },
    { id: 'calendar_nasional', label: 'Kalender Hari Libur', icon: Calendar },
    { id: 'payroll_config', label: 'Pengaturan Gaji', icon: DollarSign },
    { id: 'potongan_gaji', label: 'Potongan Non-Permanen', icon: ShoppingBag },
    { id: 'rekap_payroll', label: 'Rekap & Slip Gaji', icon: FileSpreadsheet },
    { id: 'thr', label: 'Pembayaran THR', icon: Gift },
    { id: 'rekap_payroll_manajemen', label: 'Payroll Staff Manajemen', icon: Shield, isParent: true },
    { id: 'settings', label: 'Pengaturan Sistem', icon: Settings },
  ];

  const menuItems = allMenuItems.filter(item => hasPermission(currentUser, item.id, 'view'));

  // Helper to get company initials (e.g., PT. Global Industri -> GI)
  const getCompanyInitials = () => {
    if (!companyProfile.namaPerusahaan) return 'GIS';
    return companyProfile.namaPerusahaan
      .replace(/PT\./gi, '')
      .replace(/CV\./gi, '')
      .trim()
      .split(' ')
      .slice(0, 2)
      .map(word => word[0])
      .join('')
      .toUpperCase() || 'GIS';
  };

  return (
    <>
      {/* Backdrop for mobile & tablet */}
      {isOpen && (
        <div 
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 bg-black/40 z-40 lg:hidden transition-opacity"
        />
      )}

      {/* Floating Expand Button on Left Edge for Mobile & Tablet when sidebar is closed */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="fixed left-0 top-20 z-30 lg:hidden bg-slate-900 hover:bg-brand-600 text-white p-2 rounded-r-xl border border-l-0 border-slate-700 shadow-lg transition-all cursor-pointer flex items-center gap-1"
          title="Expand Menu Sidebar"
          id="mobile-floating-expand-sidebar"
        >
          <ChevronRight className="w-4 h-4 text-brand-400" />
        </button>
      )}

      <aside className={`fixed top-0 bottom-0 left-0 bg-slate-900 border-r border-slate-800 z-40 transform transition-all duration-300 ease-in-out lg:translate-x-0 flex flex-col justify-between w-72 ${
        isCollapsed ? 'lg:w-20' : 'lg:w-72'
      } ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        
        {/* Floating Collapse/Expand Handle on Right Edge of Sidebar (All modes: Desktop, Tablet, Mobile) */}
        <button
          type="button"
          onClick={handleToggle}
          className="absolute -right-3 top-16 z-50 w-6 h-6 rounded-full bg-brand-600 hover:bg-brand-500 text-white border-2 border-slate-900 shadow-md flex items-center justify-center transition-all cursor-pointer"
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          id="sidebar-edge-toggle-btn"
        >
          <span className="lg:hidden">
            {isOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </span>
          <span className="hidden lg:inline-flex">
            {isCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </span>
        </button>

        <div className="flex-1 flex flex-col pt-4 pb-4 overflow-y-auto overflow-x-hidden">
          {/* Brand header */}
          <div className={`flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between px-4'} px-4 mb-3 gap-2`}>
            <div className={`flex items-center gap-3 overflow-hidden ${isCollapsed ? 'lg:justify-center' : ''}`}>
              <div 
                onClick={() => {
                  if (isCollapsed && setIsCollapsed) setIsCollapsed(false);
                }}
                className="w-10 h-10 bg-brand-500 rounded-xl flex items-center justify-center font-black text-base tracking-wider text-slate-950 shrink-0 overflow-hidden shadow-xs cursor-pointer"
                title={companyProfile.namaPerusahaan}
              >
                {companyProfile.logoUrl ? (
                  <img 
                    src={companyProfile.logoUrl} 
                    alt="Logo" 
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  getCompanyInitials()
                )}
              </div>
              <div className={`overflow-hidden ${isCollapsed ? 'lg:hidden' : ''}`}>
                <h1 className="text-sm font-black text-white tracking-tight uppercase truncate">
                  {companyProfile.namaPerusahaan}
                </h1>
                <p className="text-[10px] uppercase tracking-widest text-slate-400 font-bold truncate mt-0.5">
                  {companyProfile.slogan || 'HR SYSTEM'}
                </p>
              </div>
            </div>
            
            {/* Collapse / Expand button in header for all modes (Desktop, Tablet, Mobile) */}
            <button 
              type="button"
              onClick={handleToggle}
              className={`p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0 ${
                isCollapsed ? 'lg:hidden' : ''
              }`}
              title="Collapse / Expand Sidebar"
              id="sidebar-header-collapse-btn"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          {/* Expand button shown under logo when collapsed on desktop */}
          {isCollapsed && (
            <div className="hidden lg:flex justify-center px-2 mb-3">
              <button
                type="button"
                onClick={handleToggle}
                className="w-full py-1.5 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
                title="Expand Sidebar"
                id="sidebar-collapsed-expand-btn"
              >
                <PanelLeftOpen className="w-4 h-4 text-brand-400" />
              </button>
            </div>
          )}

          {/* Current login display info */}
          <div className={`mx-3 mb-3 p-2.5 bg-slate-950/60 border border-slate-800/90 rounded-2xl ${
            isCollapsed ? 'lg:mx-2 lg:p-2 lg:flex lg:justify-center' : ''
          }`}>
            <div className={`flex items-center gap-3 ${isCollapsed ? 'lg:justify-center' : ''}`}>
              <div 
                className="w-9 h-9 rounded-full bg-brand-500/20 border border-brand-400/50 flex items-center justify-center text-brand-400 font-extrabold text-sm uppercase shrink-0"
                title={`${currentUser.nama} (${currentUser.role})`}
              >
                {currentUser.nama.substring(0, 2).toUpperCase()}
              </div>
              <div className={`overflow-hidden ${isCollapsed ? 'lg:hidden' : ''}`}>
                <p className="text-[13px] font-bold text-white truncate leading-tight">{currentUser.nama}</p>
                <p className="text-[11px] text-slate-400 font-medium truncate mt-0.5">{currentUser.role}</p>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className={`mt-1 space-y-1.5 ${isCollapsed ? 'lg:px-2 px-3' : 'px-3'}`}>
            {menuItems.map((item) => {
              const Icon = item.icon;
              const isKaryawanParent = item.id === 'karyawan';
              const isManajemenPayrollParent = item.id === 'rekap_payroll_manajemen';
              const isChildActive = activeTab === 'karyawan' || activeTab === 'karyawan_mutasi' || activeTab === 'karyawan_prestasi' || activeTab === 'karyawan_sp';
              const isActive = isKaryawanParent ? isChildActive : activeTab === item.id;
              
              if (isKaryawanParent) {
                return (
                  <div key={item.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsKaryawanMenuOpen(!isKaryawanMenuOpen);
                        if (!isChildActive) {
                          setTab('karyawan');
                        }
                      }}
                      title={item.label}
                      className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between px-3'} justify-between px-3 py-2.5 rounded-xl text-[13px] font-semibold tracking-wide transition-all cursor-pointer border relative ${
                        isActive
                          ? 'bg-brand-500/10 text-brand-400 border-brand-500/20 font-bold shadow-xs'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-brand-400' : 'text-slate-400'}`} />
                        <span className={`${isCollapsed ? 'lg:hidden' : ''} truncate`}>{item.label}</span>
                      </div>
                      <div className={`flex items-center gap-1.5 ${isCollapsed ? 'lg:hidden' : ''}`}>
                        {activeSpCount > 0 && (
                          <span className="bg-rose-500 text-white font-black text-[10px] px-1.5 py-0.5 rounded-full animate-pulse">
                            {activeSpCount}
                          </span>
                        )}
                        {expiringContractsCount > 0 && (
                          <span className="bg-amber-500 text-slate-950 font-black text-[10px] px-1.5 py-0.5 rounded-full">
                            {expiringContractsCount}
                          </span>
                        )}
                        {isKaryawanMenuOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      {isCollapsed && (activeSpCount > 0 || expiringContractsCount > 0) && (
                        <span className="hidden lg:block absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                      )}
                    </button>

                    {/* Sub-menu items for Database Karyawan */}
                    {isKaryawanMenuOpen && (
                      <div className={`${isCollapsed ? 'lg:pl-0 lg:pr-0 lg:ml-0 lg:border-l-0 lg:space-y-1' : 'pl-3.5 pr-1 py-1 space-y-1 border-l-2 border-slate-800 ml-4'} pl-3.5 pr-1 py-1 space-y-1 border-l-2 border-slate-800 ml-4`}>
                        <button
                          type="button"
                          onClick={() => {
                            setTab('karyawan');
                            setIsOpen(false);
                          }}
                          title="Data Induk Karyawan"
                          className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'gap-2.5 px-2.5'} gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            activeTab === 'karyawan'
                              ? 'bg-brand-500/20 text-brand-300 font-bold shadow-2xs'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                          }`}
                        >
                          <Users className="w-4 h-4 shrink-0" />
                          <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>Data Induk Karyawan</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTab('karyawan_mutasi');
                            setIsOpen(false);
                          }}
                          title="Mutasi & Kontrak"
                          className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between gap-2 px-2.5'} justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer relative ${
                            activeTab === 'karyawan_mutasi'
                              ? 'bg-amber-500/20 text-amber-300 font-bold shadow-2xs'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <ArrowRightLeft className="w-4 h-4 shrink-0 text-amber-400" />
                            <span className={`truncate font-semibold tracking-tight ${isCollapsed ? 'lg:hidden' : ''}`}>Mutasi & Kontrak</span>
                          </div>
                          {expiringContractsCount > 0 && (
                            <span className={`bg-amber-500/20 text-amber-400 border border-amber-500/40 font-bold text-[9.5px] px-1.5 py-0.5 rounded-full shrink-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
                              {expiringContractsCount}
                            </span>
                          )}
                        </button>

                        {hasPermission(currentUser, 'karyawan_prestasi', 'view') && (
                          <button
                            type="button"
                            onClick={() => {
                              setTab('karyawan_prestasi');
                              setIsOpen(false);
                            }}
                            title="Prestasi & Penghargaan"
                            className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between gap-2 px-2.5'} justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              activeTab === 'karyawan_prestasi'
                                ? 'bg-amber-500/20 text-amber-300 font-bold shadow-2xs'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <Award className="w-4 h-4 shrink-0 text-amber-400" />
                              <span className={`truncate font-semibold tracking-tight ${isCollapsed ? 'lg:hidden' : ''}`}>Prestasi</span>
                            </div>
                            {prestasiRecords.length > 0 && (
                              <span className={`bg-slate-800 text-slate-400 font-mono text-[9.5px] px-1.5 py-0.5 rounded-full shrink-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
                                {prestasiRecords.length}
                              </span>
                            )}
                          </button>
                        )}

                        {hasPermission(currentUser, 'karyawan_sp', 'view') && (
                          <button
                            type="button"
                            onClick={() => {
                              setTab('karyawan_sp');
                              setIsOpen(false);
                            }}
                            title="Pelanggaran & SP"
                            className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between gap-2 px-2.5'} justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              activeTab === 'karyawan_sp'
                                ? 'bg-rose-500/20 text-rose-300 font-bold shadow-2xs'
                                : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                              <span className={`truncate font-semibold tracking-tight ${isCollapsed ? 'lg:hidden' : ''}`}>Pelanggaran & SP</span>
                            </div>
                            {activeSpCount > 0 ? (
                              <span className={`bg-rose-500/20 text-rose-400 border border-rose-500/40 font-bold text-[9.5px] px-1.5 py-0.5 rounded-full shrink-0 animate-pulse ${isCollapsed ? 'lg:hidden' : ''}`}>
                                {activeSpCount} SP
                              </span>
                            ) : pelanggaranSpRecords.length > 0 ? (
                              <span className={`bg-slate-800 text-slate-400 font-mono text-[9.5px] px-1.5 py-0.5 rounded-full shrink-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
                                {pelanggaranSpRecords.length}
                              </span>
                            ) : null}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              }

              if (isManajemenPayrollParent) {
                return (
                  <div key={item.id} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsManajemenPayrollMenuOpen(!isManajemenPayrollMenuOpen);
                        if (activeTab !== 'rekap_payroll_manajemen') {
                          setTab('rekap_payroll_manajemen');
                        }
                      }}
                      title={item.label}
                      className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between px-3'} justify-between px-3 py-2.5 rounded-xl text-[13px] font-semibold tracking-wide transition-all cursor-pointer border relative ${
                        isActive
                          ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30 font-bold shadow-xs'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-indigo-400' : 'text-indigo-400/80'}`} />
                        <span className={`${isCollapsed ? 'lg:hidden' : ''} truncate`}>{item.label}</span>
                      </div>
                      <div className={`flex items-center gap-1.5 ${isCollapsed ? 'lg:hidden' : ''}`}>
                        {isManajemenPayrollMenuOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {/* Sub-menu items for Payroll Staff Manajemen */}
                    {isManajemenPayrollMenuOpen && (
                      <div className={`${isCollapsed ? 'lg:pl-0 lg:pr-0 lg:ml-0 lg:border-l-0 lg:space-y-1' : 'pl-3.5 pr-1 py-1 space-y-1 border-l-2 border-indigo-900/60 ml-4'} pl-3.5 pr-1 py-1 space-y-1 border-l-2 border-indigo-900/60 ml-4`}>
                        <button
                          type="button"
                          onClick={() => {
                            setTab('rekap_payroll_manajemen');
                            setManajemenSubTab('data_induk');
                            setIsOpen(false);
                          }}
                          title="Data Induk Staff Manajemen"
                          className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'gap-2.5 px-2.5'} gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            activeTab === 'rekap_payroll_manajemen' && manajemenSubTab === 'data_induk'
                              ? 'bg-indigo-500/20 text-indigo-300 font-bold shadow-2xs'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                          }`}
                        >
                          <Users className="w-4 h-4 shrink-0 text-indigo-400" />
                          <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>Data Induk Staff Manajemen</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTab('rekap_payroll_manajemen');
                            setManajemenSubTab('dashboard');
                            setIsOpen(false);
                          }}
                          title="Dashboard"
                          className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'gap-2.5 px-2.5'} gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            activeTab === 'rekap_payroll_manajemen' && manajemenSubTab === 'dashboard'
                              ? 'bg-indigo-500/20 text-indigo-300 font-bold shadow-2xs'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                          }`}
                        >
                          <Home className="w-4 h-4 shrink-0 text-indigo-400" />
                          <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>Dashboard</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTab('rekap_payroll_manajemen');
                            setManajemenSubTab('rekap_slip');
                            setIsOpen(false);
                          }}
                          title="Rekap & Slip Gaji"
                          className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'gap-2.5 px-2.5'} gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            activeTab === 'rekap_payroll_manajemen' && manajemenSubTab === 'rekap_slip'
                              ? 'bg-indigo-500/20 text-indigo-300 font-bold shadow-2xs'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                          }`}
                        >
                          <FileSpreadsheet className="w-4 h-4 shrink-0 text-indigo-400" />
                          <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>Rekap & Slip Gaji</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTab('rekap_payroll_manajemen');
                            setManajemenSubTab('thr');
                            setIsOpen(false);
                          }}
                          title="Pembayaran THR"
                          className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'gap-2.5 px-2.5'} gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            activeTab === 'rekap_payroll_manajemen' && manajemenSubTab === 'thr'
                              ? 'bg-indigo-500/20 text-indigo-300 font-bold shadow-2xs'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                          }`}
                        >
                          <Gift className="w-4 h-4 shrink-0 text-indigo-400" />
                          <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>Pembayaran THR</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setTab('rekap_payroll_manajemen');
                            setManajemenSubTab('pengaturan_gaji');
                            setIsOpen(false);
                          }}
                          title="Pengaturan Gaji"
                          className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'gap-2.5 px-2.5'} gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            activeTab === 'rekap_payroll_manajemen' && manajemenSubTab === 'pengaturan_gaji'
                              ? 'bg-indigo-500/20 text-indigo-300 font-bold shadow-2xs'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/40'
                          }`}
                        >
                          <DollarSign className="w-4 h-4 shrink-0 text-indigo-400" />
                          <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>Pengaturan Gaji</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setTab(item.id);
                    setIsOpen(false); // Close on mobile navigation
                  }}
                  title={item.label}
                  className={`w-full flex items-center ${isCollapsed ? 'lg:justify-center lg:px-2' : 'gap-3 px-3'} gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold tracking-wide transition-all cursor-pointer border ${
                    isActive
                      ? 'bg-brand-500/10 text-brand-400 border-brand-500/20 font-bold shadow-xs'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border-transparent'
                  }`}
                >
                  <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-brand-400' : 'text-slate-400'}`} />
                  <span className={`truncate ${isCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom panel */}
        <div className="p-3 border-t border-slate-800 space-y-2">
          {/* Collapse / Expand Action Button in Footer for All Modes */}
          <button
            type="button"
            onClick={handleToggle}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-bold border border-slate-700/70 transition-all cursor-pointer"
            title={isCollapsed ? 'Expand Sidebar Menu' : 'Collapse Sidebar Menu'}
            id="sidebar-footer-toggle-btn"
          >
            <span className="lg:hidden flex items-center gap-2">
              <PanelLeftClose className="w-4 h-4 text-brand-400" />
              <span>Tutup / Collapse Menu</span>
            </span>
            <span className="hidden lg:flex items-center gap-2">
              {isCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 text-brand-400" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 text-brand-400" />
                  <span>Collapse Sidebar</span>
                </>
              )}
            </span>
          </button>

          <button
            onClick={() => confirmDelete({
              title: 'Reset Seluruh Database Operasional?',
              message: 'Seluruh data karyawan, absensi, lembur, cuti, mutasi, prestasi, SP, dan potongan gaji akan dihapus permanen. Akun pengguna tetap dipertahankan.',
              itemName: 'Seluruh Data Operasional HRD',
              onConfirm: () => { void resetAllData(); }
            })}
            className={`w-full text-center text-xs font-bold text-slate-400 hover:text-rose-400 hover:underline py-1 cursor-pointer transition-colors ${isCollapsed ? 'lg:hidden' : ''}`}
          >
            Reset Database Sistem HR
          </button>

          <p className={`text-[10px] text-center text-slate-500 font-medium ${isCollapsed ? 'lg:hidden' : ''}`}>
            Sistem HRD v2.2.0 • © {new Date().getFullYear()}
          </p>
        </div>

      </aside>
    </>
  );
}
