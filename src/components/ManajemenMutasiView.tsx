import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from './AppContext';
import { Employee, MutationRecord, JenisMutasi } from '../types';
import { formatIndonesianDate, formatRupiah, calculateContractCountdown, calculateMasaKerja, isManagementEmployee } from '../utils';
import { 
  Search, 
  Plus, 
  Filter, 
  Calendar, 
  FileText, 
  CheckCircle2, 
  AlertTriangle, 
  AlertCircle, 
  Clock, 
  UserCheck, 
  UserX, 
  Users,
  ArrowRightLeft, 
  RefreshCw, 
  Printer, 
  Download, 
  Eye, 
  X, 
  ShieldAlert, 
  Award, 
  Briefcase, 
  Building2, 
  Tag, 
  ChevronRight, 
  Sparkles,
  Layers,
  History,
  Trash2,
  FileSpreadsheet
} from 'lucide-react';

interface ManajemenMutasiViewProps {
  isManagementMode?: boolean;
}

export default function ManajemenMutasiView({ isManagementMode = false }: ManajemenMutasiViewProps) {
  const { 
    employees, 
    currentUser, 
    companyProfile, 
    mutations, 
    perpanjangKontrak, 
    angkatKaryawanTetap, 
    prosesResignKaryawan, 
    reaktivasiKaryawan, 
    prosesMutasiInternal,
    deleteMutationRecord,
    departments,
    jabatans,
    groups,
    setTab,
    confirmDelete
  } = useApp();

  // Filter according to management mode isolation
  const relevantEmployees = useMemo(() => {
    return employees.filter(e => isManagementMode ? isManagementEmployee(e) : !isManagementEmployee(e));
  }, [employees, isManagementMode]);

  const relevantMutations = useMemo(() => {
    return mutations.filter(m => {
      const emp = employees.find(e => e.nik === m.nik);
      return isManagementMode ? isManagementEmployee(emp) : !isManagementEmployee(emp);
    });
  }, [mutations, employees, isManagementMode]);

  // Active Tab inside Mutasi Module
  const [activeTab, setActiveTab] = useState<'kontrak' | 'resign' | 'riwayat'>('kontrak');

  // Search and Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusKontrakFilter, setStatusKontrakFilter] = useState<'ALL' | 'MASIH_BERLAKU' | 'SEGERA_BERAKHIR' | 'EXPIRED'>('ALL');
  const [alasanResignFilter, setAlasanResignFilter] = useState<string>('ALL');
  const [jenisMutasiFilter, setJenisMutasiFilter] = useState<string>('ALL');
  const [departemenFilter, setDepartemenFilter] = useState<string>('ALL');

  // Modals state
  const [modalPerpanjang, setModalPerpanjang] = useState<Employee | null>(null);
  const [modalTetap, setModalTetap] = useState<Employee | null>(null);
  const [modalResign, setModalResign] = useState<Employee | null>(null);
  const [modalMutasiInternal, setModalMutasiInternal] = useState<Employee | null>(null);
  const [modalReaktivasi, setModalReaktivasi] = useState<Employee | null>(null);
  const [modalPaklaring, setModalPaklaring] = useState<Employee | null>(null);
  const [modalQuickActionOpen, setModalQuickActionOpen] = useState(false);

  // Form states for Perpanjang Kontrak
  const [mulaiBaru, setMulaiBaru] = useState('');
  const [akhirBaru, setAkhirBaru] = useState('');
  const [durasiBaru, setDurasiBaru] = useState('12 Bulan');
  const [nomorSkKontrak, setNomorSkKontrak] = useState('');
  const [alasanKontrak, setAlasanKontrak] = useState('');
  const [keteranganKontrak, setKeteranganKontrak] = useState('');

  // Form states for Angkat Tetap
  const [tanggalTetap, setTanggalTetap] = useState('');
  const [nomorSkTetap, setNomorSkTetap] = useState('');
  const [penyesuaianGaji, setPenyesuaianGaji] = useState<number | ''>('');
  const [alasanTetap, setAlasanTetap] = useState('');
  const [keteranganTetap, setKeteranganTetap] = useState('');

  // Form states for Resign
  const [tanggalResign, setTanggalResign] = useState('');
  const [alasanResign, setAlasanResign] = useState('Habis Masa Kontrak');
  const [nomorSkResign, setNomorSkResign] = useState('');
  const [keteranganResign, setKeteranganResign] = useState('');
  const [clearanceAset, setClearanceAset] = useState(true);
  const [clearanceIdCard, setClearanceIdCard] = useState(true);
  const [clearanceTugas, setClearanceTugas] = useState(true);
  const [clearanceKeuangan, setClearanceKeuangan] = useState(true);

  // Form states for Mutasi Internal
  const [newJabatan, setNewJabatan] = useState('');
  const [newDepartemen, setNewDepartemen] = useState('');
  const [newGrup, setNewGrup] = useState('');
  const [tanggalMutasi, setTanggalMutasi] = useState('');
  const [nomorSkMutasi, setNomorSkMutasi] = useState('');
  const [alasanMutasi, setAlasanMutasi] = useState('Rotasi dan Penataan Organisasi');
  const [keteranganMutasi, setKeteranganMutasi] = useState('');

  // Form states for Reaktivasi
  const [tanggalReaktivasi, setTanggalReaktivasi] = useState('');
  const [statusBaruReaktivasi, setStatusBaruReaktivasi] = useState<'Kontrak' | 'Karyawan Tetap'>('Kontrak');
  const [keteranganReaktivasi, setKeteranganReaktivasi] = useState('');

  // Success Notification toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg(null);
    }, 4000);
  };

  // Quick Durations helper
  const applyQuickDuration = (months: number, baseStartDate?: string) => {
    const start = new Date(baseStartDate || mulaiBaru || new Date().toISOString().substring(0, 10));
    if (isNaN(start.getTime())) return;
    const end = new Date(start);
    end.setMonth(end.getMonth() + months);
    end.setDate(end.getDate() - 1); // 1 day before anniversary
    
    const pad = (n: number) => String(n).padStart(2, '0');
    const endStr = `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
    setAkhirBaru(endStr);
    setDurasiBaru(`${months} Bulan`);
  };

  // Open Modal Perpanjangan Kontrak
  const openModalPerpanjang = (emp: Employee) => {
    setModalPerpanjang(emp);
    
    // Default start date = next day after old contract end date, or today
    let defaultStart = new Date().toISOString().substring(0, 10);
    if (emp.tanggalAkhirKontrak) {
      const oldEnd = new Date(emp.tanggalAkhirKontrak);
      if (!isNaN(oldEnd.getTime())) {
        oldEnd.setDate(oldEnd.getDate() + 1);
        const pad = (n: number) => String(n).padStart(2, '0');
        defaultStart = `${oldEnd.getFullYear()}-${pad(oldEnd.getMonth() + 1)}-${pad(oldEnd.getDate())}`;
      }
    }
    setMulaiBaru(defaultStart);
    
    // Default 12 months
    const start = new Date(defaultStart);
    const end = new Date(start);
    end.setMonth(end.getMonth() + 12);
    end.setDate(end.getDate() - 1);
    const pad = (n: number) => String(n).padStart(2, '0');
    setAkhirBaru(`${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`);
    setDurasiBaru('12 Bulan');

    const year = new Date().getFullYear();
    const month = pad(new Date().getMonth() + 1);
    const rand = Math.floor(100 + Math.random() * 900);
    setNomorSkKontrak(`SK-HR/PKWT/${year}/${month}/${rand}`);
    setAlasanKontrak('Perpanjangan kontrak kerja tahun berikutnya berdasarkan hasil evaluasi kerja memuaskan.');
    setKeteranganKontrak('');
  };

  // Submit Perpanjangan Kontrak
  const handleSubmitPerpanjang = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalPerpanjang) return;
    if (!mulaiBaru || !akhirBaru) {
      alert('Tanggal Mulai dan Tanggal Akhir Kontrak wajib diisi!');
      return;
    }

    perpanjangKontrak(modalPerpanjang.id, {
      mulaiBaru,
      akhirBaru,
      durasiBaru,
      nomorSk: nomorSkKontrak,
      alasan: alasanKontrak,
      keterangan: keteranganKontrak
    });

    showToast(`Kontrak karyawan ${modalPerpanjang.nama} (${modalPerpanjang.nik}) berhasil diperpanjang hingga ${formatIndonesianDate(akhirBaru)}!`);
    setModalPerpanjang(null);
  };

  // Open Modal Angkat Karyawan Tetap
  const openModalTetap = (emp: Employee) => {
    setModalTetap(emp);
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;
    setTanggalTetap(today);
    const year = new Date().getFullYear();
    const month = pad(new Date().getMonth() + 1);
    const rand = Math.floor(100 + Math.random() * 900);
    setNomorSkTetap(`SK-DIR/PKWTT/${year}/${month}/${rand}`);
    setPenyesuaianGaji(emp.gajiPokok || '');
    setAlasanTetap('Pengangkatan status menjadi Karyawan Tetap (PKWTT) atas loyalitas & pencapaian KPI sangat baik.');
    setKeteranganTetap('');
  };

  // Submit Angkat Karyawan Tetap
  const handleSubmitTetap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTetap) return;
    if (!tanggalTetap) {
      alert('Tanggal Efektif Pengangkatan Tetap wajib diisi!');
      return;
    }

    angkatKaryawanTetap(modalTetap.id, {
      tanggalEfektif: tanggalTetap,
      nomorSk: nomorSkTetap,
      alasan: alasanTetap,
      keterangan: keteranganTetap,
      penyesuaianGaji: penyesuaianGaji ? Number(penyesuaianGaji) : undefined
    });

    showToast(`Selamat! Karyawan ${modalTetap.nama} (${modalTetap.nik}) resmi diangkat menjadi Karyawan Tetap (PKWTT)!`);
    setModalTetap(null);
  };

  // Open Modal Resign
  const openModalResign = (emp: Employee) => {
    setModalResign(emp);
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;
    setTanggalResign(today);
    setAlasanResign(emp.statusPekerjaan === 'Kontrak' ? 'Habis Masa Kontrak' : 'Mendapat Pekerjaan Baru');
    const year = new Date().getFullYear();
    const month = pad(new Date().getMonth() + 1);
    const rand = Math.floor(100 + Math.random() * 900);
    setNomorSkResign(`SK-HR/PKL/${year}/${month}/${rand}`);
    setKeteranganResign('Telah menyelesaikan seluruh kewajiban administrasi dan hand-over tugas pekerjaan.');
    setClearanceAset(true);
    setClearanceIdCard(true);
    setClearanceTugas(true);
    setClearanceKeuangan(true);
  };

  // Submit Resign
  const handleSubmitResign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalResign) return;
    if (!tanggalResign) {
      alert('Tanggal Efektif Resign wajib diisi!');
      return;
    }

    prosesResignKaryawan(modalResign.id, {
      tanggalResign,
      alasanResign,
      nomorSk: nomorSkResign,
      keteranganResign,
      clearanceStatus: {
        asetDiserahkan: clearanceAset,
        idCardDikembalikan: clearanceIdCard,
        pekerjaanDiserahterimakan: clearanceTugas,
        clearanceKeuangan: clearanceKeuangan
      }
    });

    showToast(`Status karyawan ${modalResign.nama} (${modalResign.nik}) berhasil diubah menjadi Non-Aktif / Resign.`);
    setModalResign(null);
  };

  // Open Modal Mutasi Internal
  const openModalMutasiInternal = (emp: Employee) => {
    setModalMutasiInternal(emp);
    setNewJabatan(emp.jabatan);
    setNewDepartemen(emp.departemen);
    setNewGrup(emp.grup);
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;
    setTanggalMutasi(today);
    const year = new Date().getFullYear();
    const month = pad(new Date().getMonth() + 1);
    const rand = Math.floor(100 + Math.random() * 900);
    setNomorSkMutasi(`SK-HR/MUT/${year}/${month}/${rand}`);
    setAlasanMutasi('Rotasi dan Penataan Organisasi Internal');
    setKeteranganMutasi('');
  };

  // Submit Mutasi Internal
  const handleSubmitMutasiInternal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalMutasiInternal) return;
    if (!tanggalMutasi) {
      alert('Tanggal Efektif Mutasi wajib diisi!');
      return;
    }

    prosesMutasiInternal(modalMutasiInternal.id, {
      newJabatan,
      newDepartemen,
      newGrup,
      tanggalEfektif: tanggalMutasi,
      nomorSk: nomorSkMutasi,
      alasan: alasanMutasi,
      keterangan: keteranganMutasi
    });

    showToast(`Mutasi internal untuk ${modalMutasiInternal.nama} (${modalMutasiInternal.nik}) berhasil diproses!`);
    setModalMutasiInternal(null);
  };

  // Open Modal Reaktivasi
  const openModalReaktivasi = (emp: Employee) => {
    setModalReaktivasi(emp);
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;
    setTanggalReaktivasi(today);
    setStatusBaruReaktivasi(emp.statusPekerjaan === 'Karyawan Tetap' ? 'Karyawan Tetap' : 'Kontrak');
    setKeteranganReaktivasi('Karyawan dipanggil dan diaktifkan kembali bekerja di perusahaan.');
  };

  // Submit Reaktivasi
  const handleSubmitReaktivasi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalReaktivasi) return;
    if (!tanggalReaktivasi) {
      alert('Tanggal Efektif Reaktivasi wajib diisi!');
      return;
    }

    reaktivasiKaryawan(modalReaktivasi.id, {
      tanggalEfektif: tanggalReaktivasi,
      statusBaru: statusBaruReaktivasi,
      keterangan: keteranganReaktivasi
    });

    showToast(`Karyawan ${modalReaktivasi.nama} (${modalReaktivasi.nik}) berhasil diaktifkan kembali!`);
    setModalReaktivasi(null);
  };

  // Print Paklaring
  const handlePrintPaklaring = () => {
    window.print();
  };

  // Export Log Mutasi to Excel
  const handleExportMutasiExcel = () => {
    if (mutations.length === 0) {
      alert('Tidak ada riwayat mutasi untuk diekspor.');
      return;
    }

    const exportData = mutations.map((m, idx) => ({
      'No': idx + 1,
      'Tanggal Efektif': m.tanggalEfektif,
      'NIK': m.nik,
      'Nama Karyawan': m.nama,
      'Jenis Mutasi': m.jenisMutasi,
      'Status Sebelumnya': m.statusSebelumnya,
      'Status Baru': m.statusBaru,
      'Nomor SK / Surat': m.nomorSk || '-',
      'Alasan Mutasi': m.alasan || '-',
      'Keterangan': m.keterangan || '-',
      'Diproses Oleh': m.createdBy || '-',
      'Waktu Pencatatan': m.createdAt
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Mutasi');

    const todayStr = new Date().toISOString().substring(0, 10);
    XLSX.writeFile(wb, `Riwayat_Mutasi_Karyawan_${todayStr}.xlsx`);
    showToast('File Excel Riwayat Mutasi berhasil diunduh!');
  };

  // Categorize Employees
  const activeEmployees = useMemo(() => {
    return relevantEmployees.filter(e => (e.statusKaryawan || 'Aktif') === 'Aktif');
  }, [relevantEmployees]);

  const resignedEmployees = useMemo(() => {
    return relevantEmployees.filter(e => e.statusKaryawan === 'Resign');
  }, [relevantEmployees]);

  const contractEmployees = useMemo(() => {
    return activeEmployees.filter(e => e.statusPekerjaan === 'Kontrak' || e.statusPekerjaan === 'Outsourcing');
  }, [activeEmployees]);

  const permanentEmployees = useMemo(() => {
    return activeEmployees.filter(e => e.statusPekerjaan === 'Karyawan Tetap');
  }, [activeEmployees]);

  // Contract analysis & alerts
  const contractStats = useMemo(() => {
    let expiredCount = 0;
    let expiringSoonCount = 0;
    let safeCount = 0;

    contractEmployees.forEach(emp => {
      const countdown = calculateContractCountdown(emp.tanggalAkhirKontrak, emp.statusPekerjaan);
      if (countdown) {
        if (countdown.isExpired) {
          expiredCount++;
        } else if (countdown.isExpiringSoon) {
          expiringSoonCount++;
        } else {
          safeCount++;
        }
      }
    });

    return {
      total: contractEmployees.length,
      expiredCount,
      expiringSoonCount,
      safeCount
    };
  }, [contractEmployees]);

  // Filtered Contract Employees
  const filteredContracts = useMemo(() => {
    return contractEmployees.filter(emp => {
      // Search
      const searchMatch = !searchTerm || 
        emp.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
        emp.nik.toLowerCase().includes(searchTerm.toLowerCase());
      
      // Departemen
      const deptMatch = departemenFilter === 'ALL' || emp.departemen === departemenFilter;

      // Status Kontrak
      const countdown = calculateContractCountdown(emp.tanggalAkhirKontrak, emp.statusPekerjaan);
      let statusMatch = true;
      if (statusKontrakFilter === 'EXPIRED') {
        statusMatch = !!countdown && countdown.isExpired;
      } else if (statusKontrakFilter === 'SEGERA_BERAKHIR') {
        statusMatch = !!countdown && !countdown.isExpired && countdown.isExpiringSoon;
      } else if (statusKontrakFilter === 'MASIH_BERLAKU') {
        statusMatch = !!countdown && !countdown.isExpired && !countdown.isExpiringSoon;
      }

      return searchMatch && deptMatch && statusMatch;
    });
  }, [contractEmployees, searchTerm, departemenFilter, statusKontrakFilter]);

  // Filtered Resign Employees
  const filteredResigned = useMemo(() => {
    return resignedEmployees.filter(emp => {
      const searchMatch = !searchTerm || 
        emp.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
        emp.nik.toLowerCase().includes(searchTerm.toLowerCase());
      
      const deptMatch = departemenFilter === 'ALL' || emp.departemen === departemenFilter;

      const alasanMatch = alasanResignFilter === 'ALL' || emp.alasanResign === alasanResignFilter;

      return searchMatch && deptMatch && alasanMatch;
    });
  }, [resignedEmployees, searchTerm, departemenFilter, alasanResignFilter]);

  // Filtered Mutations Log
  const filteredMutations = useMemo(() => {
    return relevantMutations.filter(m => {
      const searchMatch = !searchTerm || 
        m.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
        m.nik.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (m.nomorSk && m.nomorSk.toLowerCase().includes(searchTerm.toLowerCase()));
      
      const jenisMatch = jenisMutasiFilter === 'ALL' || m.jenisMutasi === jenisMutasiFilter;

      return searchMatch && jenisMatch;
    });
  }, [relevantMutations, searchTerm, jenisMutasiFilter]);

  return (
    <div className="space-y-6" id="manajemen-mutasi-root">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-fade-in text-xs font-bold" id="mutasi-toast">
          <CheckCircle2 className="w-4.5 h-4.5 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
          <button onClick={() => setToastMsg(null)} className="ml-2 text-slate-400 hover:text-white p-0.5 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header Title & Subtitle */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase" id="mutasi-page-title">
              {isManagementMode ? 'Mutasi & Kontrak Manajemen' : 'Manajemen Mutasi Karyawan'}
            </h1>
            <span className="bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider">
              {isManagementMode ? 'Khusus Manajemen' : 'Kontrak & Resign'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1">
            {isManagementMode 
              ? 'Pengelolaan mutasi jabatan, pengangkatan eksekutif, dan perpanjangan masa kontrak level manajemen.'
              : 'Modul terpadu pengelolaan siklus hidup karyawan: monitoring & perpanjangan kontrak PKWT, pengangkatan tetap, clearance resign & paklaring.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportMutasiExcel}
            className="inline-flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
            id="export-mutasi-btn"
            title="Download Rekap Riwayat Mutasi ke Excel (.xlsx)"
          >
            <Download className="w-4.5 h-4.5" />
            Export Log Mutasi
          </button>

          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
            <button
              onClick={() => setModalQuickActionOpen(true)}
              className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
              id="btn-quick-mutasi-action"
            >
              <Plus className="w-4.5 h-4.5" />
              Proses Mutasi Baru
            </button>
          )}
        </div>
      </div>

      {/* Sub Menu Database Karyawan Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-slate-800/60 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80" id="mutasi-submenu-nav">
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
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-sm border border-slate-200 dark:border-slate-700 cursor-default"
          id="btn-active-mutasi-karyawan"
        >
          <ArrowRightLeft className="w-4 h-4 text-amber-500" />
          <span>Manajemen Mutasi Karyawan (Kontrak & Resign)</span>
          {contractStats.expiringSoonCount > 0 ? (
            <span className="bg-rose-500 text-white text-[10px] font-mono px-2 py-0.5 rounded-full animate-pulse shadow-xs font-bold">
              {contractStats.expiringSoonCount} Alert Kontrak
            </span>
          ) : (
            <span className="bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-mono px-2 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
              Sub Menu
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab('karyawan_prestasi')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Prestasi & Penghargaan Karyawan"
          id="btn-goto-prestasi-karyawan"
        >
          <Award className="w-4 h-4 text-amber-500" />
          <span>Prestasi & Penghargaan Karyawan</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('karyawan_sp')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Pelanggaran & Manajemen SP"
          id="btn-goto-sp-karyawan"
        >
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <span>Pelanggaran & Manajemen SP (SP1, SP2, SP3)</span>
        </button>
      </div>

      {/* Overview Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5" id="mutasi-kpi-cards">
        {/* Card 1: Total Kontrak */}
        <div 
          onClick={() => { setActiveTab('kontrak'); setStatusKontrakFilter('ALL'); }}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-brand-500 cursor-pointer transition-all"
          id="card-kpi-kontrak-total"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Karyawan Kontrak</span>
            <span className="p-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 rounded-lg"><Clock className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{contractStats.total}</span>
            <span className="text-[10px] font-bold text-slate-400">PKWT Aktif</span>
          </div>
        </div>

        {/* Card 2: Segera Berakhir */}
        <div 
          onClick={() => { setActiveTab('kontrak'); setStatusKontrakFilter('SEGERA_BERAKHIR'); }}
          className={`bg-white dark:bg-slate-800 p-4 rounded-xl border ${contractStats.expiringSoonCount > 0 ? 'border-amber-300 dark:border-amber-600 bg-amber-50/20' : 'border-slate-200/80 dark:border-slate-700/80'} shadow-2xs hover:border-amber-500 cursor-pointer transition-all`}
          id="card-kpi-kontrak-warning"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Segera Habis (&lt; 30 Hari)</span>
            <span className="p-1.5 bg-amber-50 dark:bg-amber-900/30 text-amber-600 rounded-lg"><AlertTriangle className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">{contractStats.expiringSoonCount}</span>
            <span className="text-[10px] font-bold text-amber-600/80">Perlu Diperpanjang</span>
          </div>
        </div>

        {/* Card 3: Expired */}
        <div 
          onClick={() => { setActiveTab('kontrak'); setStatusKontrakFilter('EXPIRED'); }}
          className={`bg-white dark:bg-slate-800 p-4 rounded-xl border ${contractStats.expiredCount > 0 ? 'border-rose-300 dark:border-rose-600 bg-rose-50/20' : 'border-slate-200/80 dark:border-slate-700/80'} shadow-2xs hover:border-rose-500 cursor-pointer transition-all`}
          id="card-kpi-kontrak-expired"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Kontrak Berakhir</span>
            <span className="p-1.5 bg-rose-50 dark:bg-rose-900/30 text-rose-600 rounded-lg"><AlertCircle className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-600 dark:text-rose-400">{contractStats.expiredCount}</span>
            <span className="text-[10px] font-bold text-rose-600/80">Jatuh Tempo</span>
          </div>
        </div>

        {/* Card 4: Resign */}
        <div 
          onClick={() => { setActiveTab('resign'); }}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs hover:border-purple-500 cursor-pointer transition-all"
          id="card-kpi-resign"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Karyawan Resign</span>
            <span className="p-1.5 bg-purple-50 dark:bg-purple-900/30 text-purple-600 rounded-lg"><UserX className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white">{resignedEmployees.length}</span>
            <span className="text-[10px] font-bold text-slate-400">Non-Aktif</span>
          </div>
        </div>

        {/* Card 5: Karyawan Tetap */}
        <div 
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs"
          id="card-kpi-tetap"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Karyawan Tetap</span>
            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-lg"><Award className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{permanentEmployees.length}</span>
            <span className="text-[10px] font-bold text-emerald-600/80">PKWTT</span>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-700 pb-2" id="mutasi-tabs-nav">
        <button
          onClick={() => { setActiveTab('kontrak'); setSearchTerm(''); }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
            activeTab === 'kontrak'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
          id="tab-kontrak-btn"
        >
          <Clock className="w-4 h-4" />
          <span>Manajemen Kontrak Kerja ({contractEmployees.length})</span>
          {contractStats.expiringSoonCount > 0 && (
            <span className="bg-amber-400 text-slate-900 px-1.5 py-0.2 rounded-full text-[10px] font-black">
              {contractStats.expiringSoonCount}
            </span>
          )}
        </button>

        <button
          onClick={() => { setActiveTab('resign'); setSearchTerm(''); }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
            activeTab === 'resign'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
          id="tab-resign-btn"
        >
          <UserX className="w-4 h-4" />
          <span>Karyawan Resign & Non-Aktif ({resignedEmployees.length})</span>
        </button>

        <button
          onClick={() => { setActiveTab('riwayat'); setSearchTerm(''); }}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
            activeTab === 'riwayat'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
          id="tab-riwayat-btn"
        >
          <History className="w-4 h-4" />
          <span>Riwayat & Log Mutasi ({mutations.length})</span>
        </button>
      </div>

      {/* Filter Bar (Semua kolom filter berlatar belakang PUTIH) */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs flex flex-col md:flex-row gap-3 justify-between items-stretch md:items-center" id="mutasi-filter-bar">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={
              activeTab === 'kontrak' 
                ? "Cari nama atau NIK karyawan kontrak..." 
                : activeTab === 'resign' 
                ? "Cari nama atau NIK karyawan resign..." 
                : "Cari riwayat mutasi berdasarkan nama, NIK, atau nomor SK..."
            }
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 pr-4 py-2 w-full text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-bold focus:outline-none focus:border-brand-500 placeholder:text-slate-400 shadow-xs"
            id="mutasi-search-input"
          />
        </div>

        {/* Tab-Specific Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Departemen Filter (Visible for all tabs) */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 shadow-xs">
            <Building2 className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={departemenFilter}
              onChange={(e) => setDepartemenFilter(e.target.value)}
              className="bg-transparent text-xs text-slate-900 dark:text-white font-bold focus:outline-none border-none pr-4 cursor-pointer"
              id="mutasi-filter-dept"
            >
              <option value="ALL">Semua Departemen</option>
              {departments.map((dept, idx) => (
                <option key={idx} value={dept}>{dept}</option>
              ))}
            </select>
          </div>

          {/* Status Kontrak Filter (Only for tab kontrak) */}
          {activeTab === 'kontrak' && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 shadow-xs">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={statusKontrakFilter}
                onChange={(e) => setStatusKontrakFilter(e.target.value as any)}
                className="bg-transparent text-xs text-slate-900 dark:text-white font-bold focus:outline-none border-none pr-4 cursor-pointer"
                id="mutasi-filter-status-kontrak"
              >
                <option value="ALL">Semua Status Kontrak</option>
                <option value="MASIH_BERLAKU">Masih Berlaku (&gt; 30 Hari)</option>
                <option value="SEGERA_BERAKHIR">Segera Berakhir (&lt; 30 Hari)</option>
                <option value="EXPIRED">Sudah Berakhir (Expired)</option>
              </select>
            </div>
          )}

          {/* Alasan Resign Filter (Only for tab resign) */}
          {activeTab === 'resign' && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 shadow-xs">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={alasanResignFilter}
                onChange={(e) => setAlasanResignFilter(e.target.value)}
                className="bg-transparent text-xs text-slate-900 dark:text-white font-bold focus:outline-none border-none pr-4 cursor-pointer"
                id="mutasi-filter-alasan-resign"
              >
                <option value="ALL">Semua Alasan Resign</option>
                <option value="Habis Masa Kontrak">Habis Masa Kontrak</option>
                <option value="Mendapat Pekerjaan Baru">Mendapat Pekerjaan Baru</option>
                <option value="Mendapat Pekerjaan Baru di Luar Kota">Mendapat Pekerjaan Baru di Luar Kota</option>
                <option value="Pindah Domisili">Pindah Domisili</option>
                <option value="Melanjutkan Studi">Melanjutkan Studi</option>
                <option value="Keluarga">Alasan Keluarga</option>
                <option value="Kesehatan">Kesehatan</option>
                <option value="Pensiun">Pensiun</option>
                <option value="PHK">PHK</option>
              </select>
            </div>
          )}

          {/* Jenis Mutasi Filter (Only for tab riwayat) */}
          {activeTab === 'riwayat' && (
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 shadow-xs">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={jenisMutasiFilter}
                onChange={(e) => setJenisMutasiFilter(e.target.value)}
                className="bg-transparent text-xs text-slate-900 dark:text-white font-bold focus:outline-none border-none pr-4 cursor-pointer"
                id="mutasi-filter-jenis-mutasi"
              >
                <option value="ALL">Semua Jenis Mutasi</option>
                <option value="Perpanjangan Kontrak">Perpanjangan Kontrak</option>
                <option value="Pengangkatan Karyawan Tetap">Pengangkatan Tetap</option>
                <option value="Resign / Pengunduran Diri">Resign / Keluar</option>
                <option value="Mutasi Jabatan">Mutasi Jabatan</option>
                <option value="Mutasi Divisi">Mutasi Divisi</option>
                <option value="Reaktivasi Karyawan">Reaktivasi Karyawan</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* TAB CONTENT 1: MANAJEMEN KONTRAK KERJA (PKWT) */}
      {activeTab === 'kontrak' && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden" id="table-kontrak-container">
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Daftar Karyawan Kontrak PKWT ({filteredContracts.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Monitoring tanggal berakhir kontrak, peringatan jatuh tempo, dan eksekusi perpanjangan kerja.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs" id="table-kontrak">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Departemen & Jabatan</th>
                  <th className="py-3 px-4">Mulai Kontrak</th>
                  <th className="py-3 px-4">Akhir Kontrak</th>
                  <th className="py-3 px-4">Durasi</th>
                  <th className="py-3 px-4">Status Sisa Waktu</th>
                  <th className="py-3 px-4 text-center">Aksi Mutasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {filteredContracts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                      Tidak ada data karyawan kontrak yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredContracts.map(emp => {
                    const countdown = calculateContractCountdown(emp.tanggalAkhirKontrak);
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center font-black text-slate-600 dark:text-slate-300 text-xs shrink-0 overflow-hidden">
                              {emp.facePhoto ? (
                                <img src={emp.facePhoto} alt={emp.nama} className="w-full h-full object-cover" />
                              ) : (
                                emp.nama.substring(0, 2).toUpperCase()
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white text-xs">{emp.nama}</div>
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{emp.nik}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{emp.jabatan}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">{emp.departemen}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-700 dark:text-slate-300">
                          {emp.tanggalMulaiKontrak ? formatIndonesianDate(emp.tanggalMulaiKontrak) : formatIndonesianDate(emp.tanggalMasuk)}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900 dark:text-white">
                          {emp.tanggalAkhirKontrak ? formatIndonesianDate(emp.tanggalAkhirKontrak) : '-'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                            {emp.durasiKontrak || 'PKWT'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {countdown?.isExpired && (
                            <div className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 px-2.5 py-1 rounded-lg text-[11px] font-black">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{countdown.statusText}</span>
                            </div>
                          )}
                          {!countdown?.isExpired && countdown?.isExpiringSoon && (
                            <div className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 px-2.5 py-1 rounded-lg text-[11px] font-black">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{countdown.statusText}</span>
                            </div>
                          )}
                          {!countdown?.isExpired && !countdown?.isExpiringSoon && countdown && (
                            <div className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-2.5 py-1 rounded-lg text-[11px] font-black">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{countdown.statusText}</span>
                            </div>
                          )}
                          {!countdown && (
                            <span className="text-slate-400 font-bold">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openModalPerpanjang(emp)}
                              className="bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white dark:bg-brand-950/50 dark:text-brand-300 dark:hover:bg-brand-600 dark:hover:text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                              title="Perpanjang Kontrak Karyawan"
                            >
                              Perpanjang
                            </button>
                            <button
                              onClick={() => openModalTetap(emp)}
                              className="bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-600 dark:hover:text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                              title="Angkat Menjadi Karyawan Tetap (PKWTT)"
                            >
                              Angkat Tetap
                            </button>
                            <button
                              onClick={() => openModalResign(emp)}
                              className="bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-600 dark:hover:text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer"
                              title="Proses Karyawan Resign / Keluar"
                            >
                              Resign
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT 2: MANAJEMEN KARYAWAN RESIGN */}
      {activeTab === 'resign' && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden" id="table-resign-container">
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Daftar Karyawan Resign & Non-Aktif ({filteredResigned.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Data mantan karyawan, verifikasi checklist clearance, cetak paklaring resmi, dan opsi reaktivasi.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs" id="table-resign">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Jabatan Terakhir</th>
                  <th className="py-3 px-4">Tanggal Masuk</th>
                  <th className="py-3 px-4">Tanggal Resign</th>
                  <th className="py-3 px-4">Alasan Resign</th>
                  <th className="py-3 px-4">Clearance Status</th>
                  <th className="py-3 px-4 text-center">Aksi Dokumen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {filteredResigned.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400 font-bold">
                      Tidak ada catatan karyawan resign yang sesuai dengan filter pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredResigned.map(emp => {
                    const cl = emp.clearanceStatus || {
                      asetDiserahkan: false,
                      idCardDikembalikan: false,
                      pekerjaanDiserahterimakan: false,
                      clearanceKeuangan: false
                    };
                    const isAllCleared = cl.asetDiserahkan && cl.idCardDikembalikan && cl.pekerjaanDiserahterimakan && cl.clearanceKeuangan;

                    return (
                      <tr key={emp.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 flex items-center justify-center font-black text-slate-500 text-xs shrink-0 grayscale">
                              {emp.nama.substring(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white text-xs">{emp.nama}</div>
                              <div className="text-[10px] font-mono text-slate-400">{emp.nik}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">{emp.jabatan}</div>
                          <div className="text-[10px] text-slate-400">{emp.departemen}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 dark:text-slate-400">
                          {formatIndonesianDate(emp.tanggalMasuk)}
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-rose-600 dark:text-rose-400">
                          {emp.tanggalResign ? formatIndonesianDate(emp.tanggalResign) : '-'}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-2 py-0.5 rounded-lg text-[10px] font-bold">
                            {emp.alasanResign || 'Resign'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {isAllCleared ? (
                            <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-0.5 rounded-md text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" /> Lengkap (4/4)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 px-2 py-0.5 rounded-md text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" /> Sebagian
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => setModalPaklaring(emp)}
                              className="bg-brand-50 text-brand-700 hover:bg-brand-600 hover:text-white dark:bg-brand-950/50 dark:text-brand-300 dark:hover:bg-brand-600 dark:hover:text-white px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1"
                              title="Lihat & Cetak Surat Paklaring (Pengalaman Kerja)"
                            >
                              <Printer className="w-3 h-3" />
                              Cetak Paklaring
                            </button>
                            <button
                              onClick={() => openModalReaktivasi(emp)}
                              className="bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1"
                              title="Reaktivasi Karyawan Kembali Bekerja"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Reaktivasi
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB CONTENT 3: RIWAYAT & LOG MUTASI */}
      {activeTab === 'riwayat' && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden" id="table-riwayat-container">
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">
                Log Riwayat Mutasi Karyawan ({filteredMutations.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                Audit trail seluruh perubahan status kerja, perpanjangan kontrak, pengangkatan PKWTT, dan rotasi divisi.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs" id="table-riwayat">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Tanggal Efektif</th>
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Jenis Mutasi</th>
                  <th className="py-3 px-4">Perubahan Status</th>
                  <th className="py-3 px-4">Nomor SK / Surat</th>
                  <th className="py-3 px-4">Alasan & Evaluasi</th>
                  <th className="py-3 px-4">Diproses Oleh</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {filteredMutations.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400 font-bold">
                      Belum ada catatan log mutasi yang tersimpan.
                    </td>
                  </tr>
                ) : (
                  filteredMutations.map(m => {
                    let badgeClass = 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300';
                    if (m.jenisMutasi === 'Pengangkatan Karyawan Tetap') {
                      badgeClass = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
                    } else if (m.jenisMutasi === 'Resign / Pengunduran Diri') {
                      badgeClass = 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
                    } else if (m.jenisMutasi === 'Mutasi Jabatan' || m.jenisMutasi === 'Mutasi Divisi') {
                      badgeClass = 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300';
                    } else if (m.jenisMutasi === 'Reaktivasi Karyawan') {
                      badgeClass = 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
                    }

                    return (
                      <tr key={m.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                          {formatIndonesianDate(m.tanggalEfektif)}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{m.nama}</div>
                          <div className="text-[10px] font-mono text-slate-400">{m.nik}</div>
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${badgeClass}`}>
                            {m.jenisMutasi}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[11px] text-slate-500 line-through">{m.statusSebelumnya}</div>
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white flex items-center gap-1 mt-0.5">
                            <ChevronRight className="w-3 h-3 text-brand-600" />
                            <span>{m.statusBaru}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                          {m.nomorSk || '-'}
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2">{m.alasan || '-'}</div>
                          {m.keterangan && <div className="text-[10px] text-slate-400 italic mt-0.5">{m.keterangan}</div>}
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">{m.createdBy || 'HR Admin'}</div>
                          <div className="text-[9px] text-slate-400 font-mono">{m.createdAt}</div>
                        </td>
                        <td className="py-3 px-4 text-center">
                          {currentUser.role === 'Admin' && (
                            <button
                              onClick={() => {
                                confirmDelete({
                                  title: 'Hapus Catatan Mutasi',
                                  itemName: `${m.jenisMutasi} — ${m.nama} (${m.nik})`,
                                  message: `Apakah Anda yakin ingin menghapus catatan riwayat "${m.jenisMutasi}" untuk karyawan ${m.nama}? Data log ini akan dihapus secara permanen.`,
                                  confirmButtonText: 'Hapus Catatan Mutasi',
                                  onConfirm: () => {
                                    deleteMutationRecord(m.id);
                                    showToast('Catatan mutasi berhasil dihapus.');
                                  }
                                });
                              }}
                              className="text-slate-400 hover:text-rose-600 p-1 transition-colors cursor-pointer"
                              title="Hapus Catatan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: PERPANJANG KONTRAK */}
      {modalPerpanjang && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-scale-up">
            <div className="p-5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                  Perpanjangan Kontrak PKWT
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  {modalPerpanjang.nama} ({modalPerpanjang.nik}) - {modalPerpanjang.jabatan}
                </p>
              </div>
              <button onClick={() => setModalPerpanjang(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPerpanjang} className="p-5 space-y-4 text-xs">
              {/* Info Kontrak Saat Ini */}
              <div className="p-3 bg-brand-50 dark:bg-brand-950/40 rounded-xl border border-brand-200 dark:border-brand-800/60">
                <div className="text-[10px] font-black uppercase text-brand-700 dark:text-brand-300">Kontrak Berjalan</div>
                <div className="mt-1 flex items-center justify-between text-slate-700 dark:text-slate-300">
                  <span>Mulai: <strong className="font-mono">{modalPerpanjang.tanggalMulaiKontrak || modalPerpanjang.tanggalMasuk}</strong></span>
                  <span>Berakhir: <strong className="font-mono text-rose-600 dark:text-rose-400">{modalPerpanjang.tanggalAkhirKontrak || '-'}</strong></span>
                  <span>Durasi: <strong>{modalPerpanjang.durasiKontrak || 'PKWT'}</strong></span>
                </div>
              </div>

              {/* Quick Duration Buttons */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5 uppercase tracking-wider text-[10px]">
                  Pilihan Durasi Cepat
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[3, 6, 12, 24].map(months => (
                    <button
                      key={months}
                      type="button"
                      onClick={() => applyQuickDuration(months)}
                      className={`py-1.5 px-2 rounded-lg font-bold text-xs border transition-all cursor-pointer ${
                        durasiBaru === `${months} Bulan`
                          ? 'bg-brand-600 text-white border-brand-600'
                          : 'bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {months} Bulan
                    </button>
                  ))}
                </div>
              </div>

              {/* Tanggal Periode Kontrak Baru */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Tanggal Mulai Baru *
                  </label>
                  <input
                    type="date"
                    required
                    value={mulaiBaru}
                    onChange={(e) => setMulaiBaru(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Tanggal Akhir Baru *
                  </label>
                  <input
                    type="date"
                    required
                    value={akhirBaru}
                    onChange={(e) => setAkhirBaru(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-brand-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Durasi & Nomor SK */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Keterangan Durasi
                  </label>
                  <input
                    type="text"
                    value={durasiBaru}
                    onChange={(e) => setDurasiBaru(e.target.value)}
                    placeholder="Contoh: 12 Bulan"
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-brand-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Nomor SK Kontrak
                  </label>
                  <input
                    type="text"
                    value={nomorSkKontrak}
                    onChange={(e) => setNomorSkKontrak(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-brand-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Alasan & Evaluasi */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Alasan & Catatan Evaluasi HR
                </label>
                <textarea
                  rows={2}
                  value={alasanKontrak}
                  onChange={(e) => setAlasanKontrak(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold border border-slate-300 rounded-xl p-3 text-xs shadow-xs focus:border-brand-500 focus:outline-none"
                  placeholder="Catatan evaluasi kinerja sebelum perpanjangan..."
                />
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalPerpanjang(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  Simpan Perpanjangan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ANGKAT KARYAWAN TETAP (PKWTT) */}
      {modalTetap && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-scale-up">
            <div className="p-5 bg-emerald-50 dark:bg-emerald-950/80 border-b border-emerald-200 dark:border-emerald-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-emerald-900 dark:text-emerald-200 uppercase tracking-tight flex items-center gap-2">
                  <Award className="w-5 h-5 text-emerald-600" />
                  Pengangkatan Karyawan Tetap (PKWTT)
                </h3>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-0.5">
                  {modalTetap.nama} ({modalTetap.nik}) - {modalTetap.jabatan}
                </p>
              </div>
              <button onClick={() => setModalTetap(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitTetap} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                Pengangkatan ini akan menghapus batasan akhir masa kontrak dan mengubah status kerja menjadi <strong>Karyawan Tetap (PKWTT)</strong> secara permanen di sistem.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Tanggal Efektif Pengangkatan *
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalTetap}
                    onChange={(e) => setTanggalTetap(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Nomor SK Direksi
                  </label>
                  <input
                    type="text"
                    value={nomorSkTetap}
                    onChange={(e) => setNomorSkTetap(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-emerald-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Penyesuaian Gaji Pokok (Opsional)
                </label>
                <input
                  type="number"
                  value={penyesuaianGaji}
                  onChange={(e) => setPenyesuaianGaji(e.target.value ? Number(e.target.value) : '')}
                  placeholder={`Gaji saat ini: ${formatRupiah(modalTetap.gajiPokok || 0)}`}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-emerald-500 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Alasan & Pertimbangan Pengangkatan
                </label>
                <textarea
                  rows={2}
                  value={alasanTetap}
                  onChange={(e) => setAlasanTetap(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold border border-slate-300 rounded-xl p-3 text-xs shadow-xs focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalTetap(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  Konfirmasi Angkat Tetap
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: PROSES KARYAWAN RESIGN */}
      {modalResign && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-scale-up">
            <div className="p-5 bg-rose-50 dark:bg-rose-950/80 border-b border-rose-200 dark:border-rose-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-rose-900 dark:text-rose-200 uppercase tracking-tight flex items-center gap-2">
                  <UserX className="w-5 h-5 text-rose-600" />
                  Proses Pengunduran Diri / Resign
                </h3>
                <p className="text-xs text-rose-700 dark:text-rose-400 font-medium mt-0.5">
                  {modalResign.nama} ({modalResign.nik}) - {modalResign.jabatan}
                </p>
              </div>
              <button onClick={() => setModalResign(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitResign} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Tanggal Efektif Resign *
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalResign}
                    onChange={(e) => setTanggalResign(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-rose-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Kategori Alasan Resign
                  </label>
                  <select
                    value={alasanResign}
                    onChange={(e) => setAlasanResign(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-rose-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Habis Masa Kontrak">Habis Masa Kontrak</option>
                    <option value="Mendapat Pekerjaan Baru">Mendapat Pekerjaan Baru</option>
                    <option value="Mendapat Pekerjaan Baru di Luar Kota">Mendapat Pekerjaan Baru di Luar Kota</option>
                    <option value="Pindah Domisili">Pindah Domisili</option>
                    <option value="Melanjutkan Studi">Melanjutkan Studi</option>
                    <option value="Alasan Keluarga">Alasan Keluarga</option>
                    <option value="Kesehatan">Kesehatan</option>
                    <option value="Pensiun">Pensiun</option>
                    <option value="PHK">PHK (Pemutusan Hubungan Kerja)</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Nomor Surat Keterangan Kerja (Paklaring)
                </label>
                <input
                  type="text"
                  value={nomorSkResign}
                  onChange={(e) => setNomorSkResign(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-rose-500 focus:outline-none font-mono"
                />
              </div>

              {/* Checklist Clearance */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[10px] mb-2.5">
                  Checklist Exit Clearance & Serah Terima Aset
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearanceAset}
                      onChange={(e) => setClearanceAset(e.target.checked)}
                      className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Pengembalian Laptop / Peralatan Kerja / Mesin</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearanceIdCard}
                      onChange={(e) => setClearanceIdCard(e.target.checked)}
                      className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Pengembalian ID Card, Kunci Loker & Seragam Kerja</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearanceTugas}
                      onChange={(e) => setClearanceTugas(e.target.checked)}
                      className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Hand-over & Serah Terima Tanggung Jawab Tugas Pekerjaan</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={clearanceKeuangan}
                      onChange={(e) => setClearanceKeuangan(e.target.checked)}
                      className="rounded text-brand-600 focus:ring-brand-500 w-4 h-4"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">Penyelesaian Hak Keuangan, Kasbon, & Bebas Tanggungan Koperasi</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Catatan Serah Terima / Keterangan
                </label>
                <textarea
                  rows={2}
                  value={keteranganResign}
                  onChange={(e) => setKeteranganResign(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold border border-slate-300 rounded-xl p-3 text-xs shadow-xs focus:border-rose-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalResign(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  Konfirmasi Resign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: MUTASI INTERNAL (JABATAN & DIVISI) */}
      {modalMutasiInternal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-scale-up">
            <div className="p-5 bg-purple-50 dark:bg-purple-950/80 border-b border-purple-200 dark:border-purple-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-purple-900 dark:text-purple-200 uppercase tracking-tight flex items-center gap-2">
                  <ArrowRightLeft className="w-5 h-5 text-purple-600" />
                  Mutasi / Rotasi Jabatan & Departemen
                </h3>
                <p className="text-xs text-purple-700 dark:text-purple-400 font-medium mt-0.5">
                  {modalMutasiInternal.nama} ({modalMutasiInternal.nik})
                </p>
              </div>
              <button onClick={() => setModalMutasiInternal(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitMutasiInternal} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Departemen Baru *
                  </label>
                  <select
                    value={newDepartemen}
                    onChange={(e) => setNewDepartemen(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-purple-500 focus:outline-none cursor-pointer"
                  >
                    {departments.map((dept, idx) => (
                      <option key={idx} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Jabatan Baru *
                  </label>
                  <select
                    value={newJabatan}
                    onChange={(e) => setNewJabatan(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-purple-500 focus:outline-none cursor-pointer"
                  >
                    {jabatans.map((jab, idx) => (
                      <option key={idx} value={jab}>{jab}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Grup Kerja Baru
                  </label>
                  <select
                    value={newGrup}
                    onChange={(e) => setNewGrup(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-purple-500 focus:outline-none cursor-pointer"
                  >
                    {groups.map((grp, idx) => (
                      <option key={idx} value={grp}>{grp}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Tanggal Efektif Mutasi *
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalMutasi}
                    onChange={(e) => setTanggalMutasi(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-purple-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Nomor SK Mutasi
                </label>
                <input
                  type="text"
                  value={nomorSkMutasi}
                  onChange={(e) => setNomorSkMutasi(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-purple-500 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Alasan Rotasi / Promosi / Demosi
                </label>
                <input
                  type="text"
                  value={alasanMutasi}
                  onChange={(e) => setAlasanMutasi(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-purple-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalMutasiInternal(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  Simpan Mutasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: REAKTIVASI KARYAWAN */}
      {modalReaktivasi && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-scale-up">
            <div className="p-5 bg-amber-50 dark:bg-amber-950/80 border-b border-amber-200 dark:border-amber-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-amber-900 dark:text-amber-200 uppercase tracking-tight flex items-center gap-2">
                  <RefreshCw className="w-5 h-5 text-amber-600" />
                  Reaktivasi Karyawan Kembali Bekerja
                </h3>
                <p className="text-xs text-amber-700 dark:text-amber-400 font-medium mt-0.5">
                  {modalReaktivasi.nama} ({modalReaktivasi.nik})
                </p>
              </div>
              <button onClick={() => setModalReaktivasi(null)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReaktivasi} className="p-5 space-y-4 text-xs">
              <div className="p-3 bg-amber-50/60 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-800 text-slate-700 dark:text-slate-300">
                Aksi ini akan mengubah status mantan karyawan dari <strong>Resign / Non-Aktif</strong> kembali menjadi <strong>Karyawan Aktif</strong> dan membersihkan status pengunduran diri.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Tanggal Efektif Mulai Bekerja Kembali *
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalReaktivasi}
                    onChange={(e) => setTanggalReaktivasi(e.target.value)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                    Status Pekerjaan Baru
                  </label>
                  <select
                    value={statusBaruReaktivasi}
                    onChange={(e) => setStatusBaruReaktivasi(e.target.value as any)}
                    className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-bold border border-slate-300 rounded-xl px-3 py-2 text-xs shadow-xs focus:border-amber-500 focus:outline-none cursor-pointer"
                  >
                    <option value="Kontrak">Kontrak (PKWT)</option>
                    <option value="Karyawan Tetap">Karyawan Tetap (PKWTT)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1 uppercase tracking-wider text-[10px]">
                  Catatan / Keterangan Reaktivasi
                </label>
                <textarea
                  rows={2}
                  value={keteranganReaktivasi}
                  onChange={(e) => setKeteranganReaktivasi(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold border border-slate-300 rounded-xl p-3 text-xs shadow-xs focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setModalReaktivasi(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  Aktifkan Kembali
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: CETAK SURAT PENGALAMAN KERJA (PAKLARING) */}
      {modalPaklaring && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8">
            <div className="p-4 bg-slate-100 border-b border-slate-200 flex items-center justify-between no-print">
              <div className="font-black text-sm text-slate-800 uppercase flex items-center gap-2">
                <FileText className="w-4 h-4 text-brand-600" />
                Preview Surat Keterangan Kerja (Paklaring)
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handlePrintPaklaring}
                  className="bg-brand-600 hover:bg-brand-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Cetak / Print
                </button>
                <button onClick={() => setModalPaklaring(null)} className="text-slate-400 hover:text-slate-600 p-1">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Formal Certificate Body */}
            <div className="p-8 sm:p-12 space-y-6 font-serif leading-relaxed text-slate-800" id="print-paklaring-content">
              {/* Kop Surat */}
              <div className="text-center border-b-2 border-slate-900 pb-4">
                <h2 className="text-xl font-bold uppercase tracking-wider text-slate-950 font-sans">
                  {companyProfile.namaPerusahaan || 'Sistem Manajemen HRD'}
                </h2>
                <p className="text-xs text-slate-600 font-sans mt-0.5">
                  {companyProfile.alamat || '-'}
                </p>
                <p className="text-xs text-slate-600 font-sans">
                  Telp: {companyProfile.telepon || '-'} | Email: {companyProfile.email || '-'}
                </p>
              </div>

              {/* Judul Surat */}
              <div className="text-center pt-2">
                <h3 className="text-base font-bold underline tracking-wide uppercase font-sans">
                  SURAT KETERANGAN PENGALAMAN KERJA
                </h3>
                <p className="text-xs font-mono text-slate-600 mt-0.5">
                  Nomor: {modalPaklaring.suratKeputusanMutasi || 'SK-HR/PKL/2026/08/024'}
                </p>
              </div>

              {/* Isi Surat */}
              <div className="text-xs space-y-3 font-sans text-justify">
                <p>
                  Yang bertanda tangan di bawah ini menerangkan bahwa:
                </p>

                <div className="pl-6 space-y-1.5 font-sans">
                  <div className="grid grid-cols-4">
                    <span className="font-semibold text-slate-600">Nama</span>
                    <span className="col-span-3 font-bold text-slate-900">: {modalPaklaring.nama}</span>
                  </div>
                  <div className="grid grid-cols-4">
                    <span className="font-semibold text-slate-600">Nomor Induk (NIK)</span>
                    <span className="col-span-3 font-mono font-bold text-slate-900">: {modalPaklaring.nik}</span>
                  </div>
                  <div className="grid grid-cols-4">
                    <span className="font-semibold text-slate-600">Jabatan Terakhir</span>
                    <span className="col-span-3 font-bold text-slate-900">: {modalPaklaring.jabatan}</span>
                  </div>
                  <div className="grid grid-cols-4">
                    <span className="font-semibold text-slate-600">Departemen / Divisi</span>
                    <span className="col-span-3 text-slate-900">: {modalPaklaring.departemen}</span>
                  </div>
                  <div className="grid grid-cols-4">
                    <span className="font-semibold text-slate-600">Masa Kerja</span>
                    <span className="col-span-3 font-mono text-slate-900">
                      : {formatIndonesianDate(modalPaklaring.tanggalMasuk)} s/d {modalPaklaring.tanggalResign ? formatIndonesianDate(modalPaklaring.tanggalResign) : formatIndonesianDate(new Date().toISOString().substring(0, 10))} ({calculateMasaKerja(modalPaklaring.tanggalMasuk, modalPaklaring.tanggalResign)})
                    </span>
                  </div>
                </div>

                <p className="pt-2">
                  Benar bahwa yang bersangkutan pernah bekerja pada <strong>{companyProfile.namaPerusahaan || 'Sistem Manajemen HRD'}</strong> dengan menunjukkan dedikasi, integritas, dan loyalitas yang sangat baik bagi kemajuan perusahaan.
                </p>

                <p>
                  Selama masa kerja, yang bersangkutan telah menyelesaikan seluruh kewajiban administrasi, serah terima tugas, dan pertanggungjawaban fasilitas perusahaan dengan tertib.
                </p>

                <p>
                  Surat keterangan ini diterbitkan atas permohonan yang bersangkutan untuk dipergunakan sebagaimana mestinya. Kami mengucapkan terima kasih atas sumbangsih tenaga dan pikiran yang telah diberikan, serta mendoakan kesuksesan dalam karir selanjutnya.
                </p>
              </div>

              {/* Tanda Tangan */}
              <div className="pt-6 flex justify-end font-sans">
                <div className="text-center w-56 text-xs">
                  <p className="text-slate-600">
                    Karanganyar, {formatIndonesianDate(modalPaklaring.tanggalResign || new Date().toISOString().substring(0, 10))}
                  </p>
                  <p className="font-bold text-slate-900 mt-1">
                    {companyProfile.namaPerusahaan || 'Sistem Manajemen HRD'}
                  </p>
                  <div className="h-20 flex items-center justify-center">
                    <span className="border-b border-dashed border-slate-300 w-32"></span>
                  </div>
                  <p className="font-bold underline text-slate-900 uppercase">
                    {currentUser.nama || '-'}
                  </p>
                  <p className="text-[11px] text-slate-500 font-semibold">
                    HR & GA Department Head
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: QUICK MUTASI ACTION SELECTOR */}
      {modalQuickActionOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-700 shadow-2xl p-6 animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-black text-sm text-slate-900 dark:text-white uppercase tracking-wider">
                Pilih Jenis Tindakan Mutasi
              </h3>
              <button onClick={() => setModalQuickActionOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-2.5">
              <button
                onClick={() => {
                  setModalQuickActionOpen(false);
                  setActiveTab('kontrak');
                  if (contractEmployees.length > 0) {
                    openModalPerpanjang(contractEmployees[0]);
                  } else {
                    alert('Tidak ada karyawan berstatus kontrak untuk diperpanjang.');
                  }
                }}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-brand-500 hover:bg-brand-50/50 dark:hover:bg-brand-950/30 transition-all flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 flex items-center justify-center">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-brand-600">Perpanjang Kontrak PKWT</div>
                    <div className="text-[11px] text-slate-500">Perbarui masa kerja karyawan kontrak</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-brand-600" />
              </button>

              <button
                onClick={() => {
                  setModalQuickActionOpen(false);
                  setActiveTab('kontrak');
                  if (contractEmployees.length > 0) {
                    openModalTetap(contractEmployees[0]);
                  } else {
                    alert('Tidak ada karyawan berstatus kontrak untuk diangkat.');
                  }
                }}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 transition-all flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 flex items-center justify-center">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-emerald-600">Pengangkatan Karyawan Tetap</div>
                    <div className="text-[11px] text-slate-500">Angkat karyawan kontrak menjadi PKWTT</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
              </button>

              <button
                onClick={() => {
                  setModalQuickActionOpen(false);
                  setActiveTab('kontrak');
                  if (activeEmployees.length > 0) {
                    openModalMutasiInternal(activeEmployees[0]);
                  }
                }}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-purple-500 hover:bg-purple-50/50 dark:hover:bg-purple-950/30 transition-all flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 flex items-center justify-center">
                    <ArrowRightLeft className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-purple-600">Mutasi / Rotasi Jabatan & Divisi</div>
                    <div className="text-[11px] text-slate-500">Pindahkan karyawan ke unit / jabatan baru</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600" />
              </button>

              <button
                onClick={() => {
                  setModalQuickActionOpen(false);
                  setActiveTab('resign');
                  if (activeEmployees.length > 0) {
                    openModalResign(activeEmployees[0]);
                  }
                }}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-rose-500 hover:bg-rose-50/50 dark:hover:bg-rose-950/30 transition-all flex items-center justify-between cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 flex items-center justify-center">
                    <UserX className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900 dark:text-white group-hover:text-rose-600">Proses Resign & Clearance</div>
                    <div className="text-[11px] text-slate-500">Catat pengunduran diri & serah terima aset</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-rose-600" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
