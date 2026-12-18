/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AppProvider, useApp } from './components/AppContext';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import DashboardView from './components/DashboardView';
import PersonalDashboardView from './components/PersonalDashboardView';
import KaryawanView from './components/KaryawanView';
import PresensiView from './components/PresensiView';
import AbsensiView from './components/AbsensiView';
import PayrollConfigView from './components/PayrollConfigView';
import RekapPayrollView from './components/RekapPayrollView';
import PotonganGajiView from './components/PotonganGajiView';
import RekapPayrollManajemenView from './components/RekapPayrollManajemenView';
import SettingsView from './components/SettingsView';
import LoginView from './components/LoginView';
import CalendarView from './components/CalendarView';
import LemburView from './components/LemburView';
import CutiView from './components/CutiView';
import ThrView from './components/ThrView';
import ManajemenMutasiView from './components/ManajemenMutasiView';
import ManajemenPrestasiView from './components/ManajemenPrestasiView';
import ManajemenSpView from './components/ManajemenSpView';
import { hasPermission } from './permissions';
import { motion, AnimatePresence } from 'motion/react';

function DashboardLayout() {
  const { activeTab, currentUser } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleToggleSidebar = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      setSidebarCollapsed(prev => !prev);
    } else {
      setSidebarOpen(prev => !prev);
    }
  };

  // Helper to render the active view with granular permission checks
  const renderActiveView = () => {
    // Check view permission for requested activeTab
    const canViewTab = hasPermission(currentUser, activeTab, 'view');
    
    if (!canViewTab) {
      // Fallback to first available view
      if (hasPermission(currentUser, 'dashboard_personal', 'view')) {
        return <PersonalDashboardView />;
      }
      if (hasPermission(currentUser, 'dashboard', 'view')) {
        return <DashboardView />;
      }
      return <PresensiView />;
    }

    switch (activeTab) {
      case 'dashboard':
        return <DashboardView />;
      case 'dashboard_personal':
        return <PersonalDashboardView />;
      case 'presensi':
        return <PresensiView />;
      case 'karyawan':
        return <KaryawanView />;
      case 'karyawan_mutasi':
        return <ManajemenMutasiView />;
      case 'karyawan_prestasi':
        return <ManajemenPrestasiView />;
      case 'karyawan_sp':
        return <ManajemenSpView />;
      case 'absensi':
        return <AbsensiView />;
      case 'lembur':
        return <LemburView />;
      case 'cuti':
        return <CutiView />;
      case 'calendar_nasional':
        return <CalendarView />;
      case 'payroll_config':
        return <PayrollConfigView />;
      case 'potongan_gaji':
        return <PotonganGajiView />;
      case 'rekap_payroll':
        return <RekapPayrollView />;
      case 'thr':
        return <ThrView />;
      case 'rekap_payroll_manajemen':
        return <RekapPayrollManajemenView />;
      case 'settings':
        return <SettingsView />;
      default:
        return hasPermission(currentUser, 'dashboard', 'view') ? <DashboardView /> : <PersonalDashboardView />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex font-sans overflow-x-hidden" id="app-layout-wrapper">
      
      {/* Sidebar Panel */}
      <Sidebar 
        isOpen={sidebarOpen} 
        setIsOpen={setSidebarOpen} 
        isCollapsed={sidebarCollapsed}
        setIsCollapsed={setSidebarCollapsed}
        onToggleSidebar={handleToggleSidebar}
      />
      
      {/* Main Content Area */}
      <div className={`flex-1 min-w-0 flex flex-col min-h-screen transition-all duration-300 ${
        sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-72'
      }`}>
        
        {/* Topbar Navigation Header */}
        <Topbar 
          onToggleSidebar={handleToggleSidebar} 
          isSidebarOpen={sidebarOpen}
          isSidebarCollapsed={sidebarCollapsed}
        />
        
        {/* Page Content Stage with animations */}
        <main className="flex-1 p-2.5 sm:p-3.5 max-w-[1600px] w-full mx-auto min-w-0" id="page-content-wrapper">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="h-full min-w-0"
            >
              {renderActiveView()}
            </motion.div>
          </AnimatePresence>
        </main>
        
      </div>
    </div>
  );
}

function MainAppContent() {
  const { isAuthenticated } = useApp();

  if (!isAuthenticated) {
    return <LoginView />;
  }

  return <DashboardLayout />;
}

export default function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}

