import React, { useState, useMemo } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from './AppContext';
import { PelanggaranSpRecord, JenisSanksiSp, TingkatPelanggaran, StatusSp, Employee } from '../types';
import { formatIndonesianDate, isManagementEmployee } from '../utils';
import { 
  AlertTriangle, 
  ShieldAlert, 
  Search, 
  Plus, 
  Filter, 
  Download, 
  Printer, 
  Trash2, 
  Edit, 
  Eye, 
  X, 
  CheckCircle2, 
  Building2, 
  Briefcase, 
  Users, 
  ArrowRightLeft, 
  Calendar, 
  FileText,
  Clock,
  RotateCcw,
  AlertOctagon,
  Award,
  HelpCircle,
  FileWarning
} from 'lucide-react';

interface ManajemenSpViewProps {
  isManagementMode?: boolean;
}

export default function ManajemenSpView({ isManagementMode = false }: ManajemenSpViewProps) {
  const { 
    pelanggaranSpRecords, 
    addPelanggaranSpRecord, 
    updatePelanggaranSpRecord, 
    deletePelanggaranSpRecord, 
    batalkanSpRecord,
    employees, 
    currentUser, 
    companyProfile, 
    departments,
    setTab,
    confirmDelete
  } = useApp();

  // Filter according to management mode isolation
  const relevantEmployees = useMemo(() => {
    return employees.filter(e => isManagementMode ? isManagementEmployee(e) : !isManagementEmployee(e));
  }, [employees, isManagementMode]);

  const relevantRecords = useMemo(() => {
    return pelanggaranSpRecords.filter(r => {
      const emp = employees.find(e => e.nik === r.nik || e.id === r.employeeId);
      return isManagementMode ? isManagementEmployee(emp) : !isManagementEmployee(emp);
    });
  }, [pelanggaranSpRecords, employees, isManagementMode]);

  // Search & Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [sanksiFilter, setSanksiFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [departemenFilter, setDepartemenFilter] = useState<string>('ALL');
  const [tingkatFilter, setTingkatFilter] = useState<string>('ALL');

  // Modals state
  const [isModalAddOpen, setIsModalAddOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PelanggaranSpRecord | null>(null);
  const [previewSuratSp, setPreviewSuratSp] = useState<PelanggaranSpRecord | null>(null);
  const [modalPemutihan, setModalPemutihan] = useState<PelanggaranSpRecord | null>(null);
  const [catatanPemutihanInput, setCatatanPemutihanInput] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form State
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [jenisSanksi, setJenisSanksi] = useState<JenisSanksiSp>('Surat Peringatan Pertama (SP 1)');
  const [tingkatPelanggaran, setTingkatPelanggaran] = useState<TingkatPelanggaran>('Sedang');
  const [nomorSurat, setNomorSurat] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState(new Date().toISOString().split('T')[0]);
  const [tanggalMulai, setTanggalMulai] = useState(new Date().toISOString().split('T')[0]);
  const [tanggalSampai, setTanggalSampai] = useState('');
  const [statusSp, setStatusSp] = useState<StatusSp>('Aktif Berlaku');
  const [kronologi, setKronologi] = useState('');
  const [pasalPelanggaran, setPasalPelanggaran] = useState('');
  const [tindakanDisipliner, setTindakanDisipliner] = useState('');
  const [targetPerbaikan, setTargetPerbaikan] = useState('');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Helper to add months to date
  const addMonths = (dateStr: string, months: number) => {
    const d = new Date(dateStr);
    d.setMonth(d.getMonth() + months);
    return d.toISOString().split('T')[0];
  };

  // Open modal add
  const handleOpenAddModal = (prefillEmpId?: string) => {
    setEditingRecord(null);
    const targetEmpId = prefillEmpId || (relevantEmployees[0]?.id || employees[0]?.id || '');
    setSelectedEmpId(targetEmpId);
    setJenisSanksi('Surat Peringatan Pertama (SP 1)');
    setTingkatPelanggaran('Sedang');
    
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${new Date().getFullYear()}-${pad(new Date().getMonth() + 1)}-${pad(new Date().getDate())}`;
    setTanggalSurat(today);
    setTanggalMulai(today);
    // Masa berlaku SP sesuai regulasi umum adalah 6 bulan
    setTanggalSampai(addMonths(today, 6));
    setStatusSp('Aktif Berlaku');

    const year = new Date().getFullYear();
    const month = pad(new Date().getMonth() + 1);
    const rand = Math.floor(100 + Math.random() * 900);
    setNomorSurat(`SP1/HRD/${year}/${month}/${rand}`);
    setKronologi('Karyawan melakukan pelanggaran terhadap disiplin dan jam kerja operasional tanpa keterangan sah.');
    setPasalPelanggaran('Peraturan Perusahaan Pasal 24 Ayat (2) tentang Disiplin dan Kehadiran Kerja');
    setTindakanDisipliner('Peringatan tertulis dan pembinaan berkala selama masa berlaku sanksi 6 bulan.');
    setTargetPerbaikan('Hadir tepat waktu dan tidak mengulangi ketidakhadiran tanpa izin resmi atasan.');
    setIsModalAddOpen(true);
  };

  // Open modal edit
  const handleOpenEditModal = (rec: PelanggaranSpRecord) => {
    setEditingRecord(rec);
    setSelectedEmpId(rec.employeeId);
    setJenisSanksi(rec.jenisSanksi);
    setTingkatPelanggaran(rec.tingkatPelanggaran);
    setNomorSurat(rec.nomorSurat);
    setTanggalSurat(rec.tanggalSurat);
    setTanggalMulai(rec.tanggalBerlakuMulai);
    setTanggalSampai(rec.tanggalBerlakuSampai);
    setStatusSp(rec.statusSp);
    setKronologi(rec.kronologiPelanggaran);
    setPasalPelanggaran(rec.pasalPelanggaran || '');
    setTindakanDisipliner(rec.tindakanDisipliner || '');
    setTargetPerbaikan(rec.targetPerbaikan || '');
    setIsModalAddOpen(true);
  };

  // When changing sanksi type, auto-update standard expiry (6 months for SP1-SP3, 1 month for Teguran, etc.)
  const handleJenisSanksiChange = (val: JenisSanksiSp) => {
    setJenisSanksi(val);
    const pad = (n: number) => String(n).padStart(2, '0');
    const year = new Date().getFullYear();
    const month = pad(new Date().getMonth() + 1);
    const rand = Math.floor(100 + Math.random() * 900);

    if (val.includes('SP 1')) {
      setTingkatPelanggaran('Sedang');
      setNomorSurat(`SP1/HRD/${year}/${month}/${rand}`);
      setTanggalSampai(addMonths(tanggalMulai, 6));
    } else if (val.includes('SP 2')) {
      setTingkatPelanggaran('Sedang');
      setNomorSurat(`SP2/HRD/${year}/${month}/${rand}`);
      setTanggalSampai(addMonths(tanggalMulai, 6));
    } else if (val.includes('SP 3') || val.includes('Terakhir')) {
      setTingkatPelanggaran('Berat');
      setNomorSurat(`SP3/HRD/${year}/${month}/${rand}`);
      setTanggalSampai(addMonths(tanggalMulai, 6));
    } else if (val.includes('Teguran')) {
      setTingkatPelanggaran('Ringan');
      setNomorSurat(`ST/HRD/${year}/${month}/${rand}`);
      setTanggalSampai(addMonths(tanggalMulai, 1));
    } else if (val.includes('Skorsing')) {
      setTingkatPelanggaran('Berat');
      setNomorSurat(`SKORSING/HRD/${year}/${month}/${rand}`);
      setTanggalSampai(addMonths(tanggalMulai, 1));
    }
  };

  // Submit add or edit
  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find(e => e.id === selectedEmpId);
    if (!emp) {
      alert('Pilih karyawan terlebih dahulu!');
      return;
    }
    if (!nomorSurat.trim()) {
      alert('Nomor surat peringatan wajib diisi!');
      return;
    }
    if (!kronologi.trim()) {
      alert('Kronologi pelanggaran wajib diisi!');
      return;
    }

    if (editingRecord) {
      updatePelanggaranSpRecord({
        ...editingRecord,
        employeeId: emp.id,
        nik: emp.nik,
        nama: emp.nama,
        departemen: emp.departemen,
        jabatan: emp.jabatan,
        jenisSanksi,
        tingkatPelanggaran,
        nomorSurat: nomorSurat.trim(),
        tanggalSurat,
        tanggalBerlakuMulai: tanggalMulai,
        tanggalBerlakuSampai: tanggalSampai,
        statusSp,
        kronologiPelanggaran: kronologi.trim(),
        pasalPelanggaran: pasalPelanggaran.trim(),
        tindakanDisipliner: tindakanDisipliner.trim(),
        targetPerbaikan: targetPerbaikan.trim()
      });
      showToast(`Data sanksi ${jenisSanksi} untuk ${emp.nama} berhasil diperbarui!`);
    } else {
      addPelanggaranSpRecord({
        employeeId: emp.id,
        nik: emp.nik,
        nama: emp.nama,
        departemen: emp.departemen,
        jabatan: emp.jabatan,
        jenisSanksi,
        tingkatPelanggaran,
        nomorSurat: nomorSurat.trim(),
        tanggalSurat,
        tanggalBerlakuMulai: tanggalMulai,
        tanggalBerlakuSampai: tanggalSampai,
        statusSp,
        kronologiPelanggaran: kronologi.trim(),
        pasalPelanggaran: pasalPelanggaran.trim(),
        tindakanDisipliner: tindakanDisipliner.trim(),
        targetPerbaikan: targetPerbaikan.trim(),
        createdBy: currentUser?.nama || 'Admin HRD'
      });
      showToast(`${jenisSanksi} baru untuk ${emp.nama} (${emp.nik}) berhasil diterbitkan!`);
    }

    setIsModalAddOpen(false);
  };

  // Open modal pemutihan
  const handleOpenPemutihanModal = (rec: PelanggaranSpRecord) => {
    setModalPemutihan(rec);
    setCatatanPemutihanInput('Karyawan telah menunjukkan perbaikan perilaku, disiplin tinggi, dan menyelesaikan masa pembinaan dengan baik.');
  };

  // Submit pemutihan
  const handleConfirmPemutihan = () => {
    if (!modalPemutihan) return;
    batalkanSpRecord(modalPemutihan.id, catatanPemutihanInput);
    showToast(`Status sanksi untuk ${modalPemutihan.nama} berhasil diputihkan/dibatalkan.`);
    setModalPemutihan(null);
  };

  // Delete record with confirmation code 'hapus'
  const handleDelete = (id: string, nama: string, jenis: string) => {
    confirmDelete({
      title: `Hapus Catatan ${jenis}`,
      itemName: `${jenis} — ${nama}`,
      message: `Apakah Anda yakin ingin menghapus catatan sanksi ${jenis} untuk ${nama}? Data ini akan dihapus secara permanen dari sistem.`,
      confirmButtonText: 'Hapus Sanksi',
      dangerDetails: [
        `Karyawan: ${nama}`,
        `Jenis Sanksi: ${jenis}`,
        'Catatan pembinaan dan sanksi disipliner ini akan dihapus dari histori data karyawan.'
      ],
      onConfirm: () => {
        deletePelanggaranSpRecord(id);
        showToast(`Catatan ${jenis} telah dihapus.`);
      }
    });
  };

  // Filter records
  const filteredRecords = useMemo(() => {
    return relevantRecords.filter(rec => {
      const q = searchTerm.toLowerCase();
      const matchSearch = !searchTerm || 
        rec.nama.toLowerCase().includes(q) || 
        rec.nik.toLowerCase().includes(q) || 
        rec.nomorSurat.toLowerCase().includes(q) ||
        rec.kronologiPelanggaran.toLowerCase().includes(q) ||
        (rec.pasalPelanggaran && rec.pasalPelanggaran.toLowerCase().includes(q));

      const matchSanksi = sanksiFilter === 'ALL' || rec.jenisSanksi === sanksiFilter;
      const matchStatus = statusFilter === 'ALL' || rec.statusSp === statusFilter;
      const matchDept = departemenFilter === 'ALL' || rec.departemen === departemenFilter;
      const matchTingkat = tingkatFilter === 'ALL' || rec.tingkatPelanggaran === tingkatFilter;

      return matchSearch && matchSanksi && matchStatus && matchDept && matchTingkat;
    });
  }, [relevantRecords, searchTerm, sanksiFilter, statusFilter, departemenFilter, tingkatFilter]);

  // Statistics
  const stats = useMemo(() => {
    const totalRecords = relevantRecords.length;
    const activeSpCount = relevantRecords.filter(r => r.statusSp === 'Aktif Berlaku').length;
    const sp1Count = relevantRecords.filter(r => r.jenisSanksi.includes('SP 1') && r.statusSp === 'Aktif Berlaku').length;
    const sp2Count = relevantRecords.filter(r => r.jenisSanksi.includes('SP 2') && r.statusSp === 'Aktif Berlaku').length;
    const sp3Count = relevantRecords.filter(r => (r.jenisSanksi.includes('SP 3') || r.jenisSanksi.includes('Terakhir')) && r.statusSp === 'Aktif Berlaku').length;
    const pemutihanCount = relevantRecords.filter(r => r.statusSp === 'Dibatalkan / Pemulihan').length;

    return {
      totalRecords,
      activeSpCount,
      sp1Count,
      sp2Count,
      sp3Count,
      pemutihanCount
    };
  }, [relevantRecords]);

  // Export to Excel
  const handleExportExcel = () => {
    const dataToExport = filteredRecords.map((r, idx) => ({
      'No': idx + 1,
      'NIK': r.nik,
      'Nama Karyawan': r.nama,
      'Departemen': r.departemen,
      'Jabatan': r.jabatan,
      'Jenis Sanksi': r.jenisSanksi,
      'Tingkat Pelanggaran': r.tingkatPelanggaran,
      'Nomor Surat SP': r.nomorSurat,
      'Tanggal Terbit': formatIndonesianDate(r.tanggalSurat),
      'Masa Berlaku Mulai': formatIndonesianDate(r.tanggalBerlakuMulai),
      'Masa Berlaku Sampai': formatIndonesianDate(r.tanggalBerlakuSampai),
      'Status SP': r.statusSp,
      'Pasal Pelanggaran': r.pasalPelanggaran || '-',
      'Kronologi Kejadian': r.kronologiPelanggaran,
      'Tindakan Disipliner': r.tindakanDisipliner || '-',
      'Target Perbaikan': r.targetPerbaikan || '-',
      'Catatan Pemutihan': r.catatanPemutihan || '-',
      'Diterbitkan Oleh': r.createdBy || '-'
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 25 },
      { wch: 22 },
      { wch: 22 },
      { wch: 30 },
      { wch: 18 },
      { wch: 25 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 20 },
      { wch: 30 },
      { wch: 40 },
      { wch: 30 },
      { wch: 30 },
      { wch: 30 },
      { wch: 20 }
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Pelanggaran & SP');
    const dateStamp = new Date().toISOString().split('T')[0];
    XLSX.writeFile(workbook, `Rekap_Disiplin_SP_Karyawan_${dateStamp}.xlsx`);
    showToast(`Berhasil mengekspor ${dataToExport.length} data pelanggaran & SP ke Excel.`);
  };

  const getSanksiBadgeColor = (sanksi: string) => {
    if (sanksi.includes('SP 3') || sanksi.includes('Terakhir') || sanksi.includes('PHK')) {
      return 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 border-rose-300 dark:border-rose-700 font-black';
    }
    if (sanksi.includes('SP 2')) {
      return 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300 border-orange-300 dark:border-orange-700 font-black';
    }
    if (sanksi.includes('SP 1')) {
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-300 dark:border-amber-700 font-bold';
    }
    if (sanksi.includes('Skorsing')) {
      return 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 border-purple-300 dark:border-purple-700 font-bold';
    }
    return 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700';
  };

  const getStatusBadge = (status: StatusSp, sampai: string) => {
    const isExpired = new Date(sampai) < new Date() && status === 'Aktif Berlaku';
    if (status === 'Dibatalkan / Pemulihan') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
          Dipulihkan / Pemutihan
        </span>
      );
    }
    if (status === 'Selesai / Kedaluwarsa' || isExpired) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
          <Clock className="w-3 h-3 text-slate-400" />
          Masa Berlaku Habis
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 border border-rose-300 dark:border-rose-700 animate-pulse">
        <AlertTriangle className="w-3 h-3 text-rose-500" />
        Aktif Berlaku
      </span>
    );
  };

  return (
    <div className="space-y-6" id="manajemen-sp-view-root">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white dark:bg-slate-800 dark:text-white px-5 py-3 rounded-2xl shadow-xl border border-slate-800 dark:border-slate-700 flex items-center gap-3 transition-all animate-fade-in text-xs font-bold">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-xl">
              <FileWarning className="w-6 h-6" />
            </span>
            <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase" id="sp-view-title">
              {isManagementMode ? 'Pelanggaran & SP Manajemen' : 'Manajemen Pelanggaran & Surat Peringatan (SP1, SP2, SP3)'}
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-bold uppercase tracking-widest mt-1">
            {isManagementMode
              ? 'Penegakan tata tertib dan sanksi disipliner khusus level manajemen dan eksekutif perusahaan.'
              : 'Penegakan tata tertib perusahaan, penerbitan Surat Peringatan resmi, pemantauan masa berlaku sanksi, dan pemutihan disiplin.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
            id="export-excel-sp-btn"
          >
            <Download className="w-4 h-4" />
            Export Excel ({filteredRecords.length})
          </button>

          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
            <button
              onClick={() => handleOpenAddModal()}
              className="inline-flex items-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
              id="btn-terbitkan-sp"
            >
              <Plus className="w-4 h-4" />
              Terbitkan SP / Sanksi Baru
            </button>
          )}
        </div>
      </div>

      {/* Sub Menu Database Karyawan Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 dark:bg-slate-800/60 p-1.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80" id="sp-submenu-nav">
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
          onClick={() => setTab('karyawan_mutasi')}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/70 dark:hover:bg-slate-700/60 transition-all cursor-pointer"
          title="Buka sub menu Manajemen Mutasi Karyawan"
          id="btn-goto-mutasi-karyawan"
        >
          <ArrowRightLeft className="w-4 h-4 text-amber-500" />
          <span>Manajemen Mutasi Karyawan (Kontrak & Resign)</span>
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
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm border border-slate-200 dark:border-slate-700 cursor-default"
          id="btn-active-sp-karyawan"
        >
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <span>Pelanggaran & Manajemen SP (SP1, SP2, SP3)</span>
          {stats.activeSpCount > 0 ? (
            <span className="bg-rose-500 text-white text-[10px] font-mono px-2 py-0.5 rounded-full font-bold shadow-xs animate-pulse">
              {stats.activeSpCount} SP Aktif
            </span>
          ) : (
            <span className="bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-mono px-2 py-0.5 rounded-full">
              {pelanggaranSpRecords.length}
            </span>
          )}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5" id="sp-kpi-cards">
        <div 
          onClick={() => setStatusFilter('Aktif Berlaku')}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs cursor-pointer hover:border-rose-500 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Total SP Aktif</span>
            <span className="p-1.5 bg-rose-50 dark:bg-rose-900/30 text-rose-600 rounded-lg"><AlertTriangle className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-600 dark:text-rose-400">{stats.activeSpCount}</span>
            <span className="text-[10px] font-bold text-slate-400">Dalam Masa Sanksi</span>
          </div>
        </div>

        <div 
          onClick={() => { setSanksiFilter('Surat Peringatan Pertama (SP 1)'); setStatusFilter('Aktif Berlaku'); }}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs cursor-pointer hover:border-amber-500 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">SP 1 (Aktif)</span>
            <span className="p-1.5 bg-amber-50 dark:bg-amber-900/30 text-amber-600 rounded-lg"><Clock className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-600 dark:text-amber-400">{stats.sp1Count}</span>
            <span className="text-[10px] font-bold text-slate-400">Peringatan 1</span>
          </div>
        </div>

        <div 
          onClick={() => { setSanksiFilter('Surat Peringatan Kedua (SP 2)'); setStatusFilter('Aktif Berlaku'); }}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs cursor-pointer hover:border-orange-500 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider">SP 2 (Aktif)</span>
            <span className="p-1.5 bg-orange-50 dark:bg-orange-900/30 text-orange-600 rounded-lg"><AlertOctagon className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-orange-600 dark:text-orange-400">{stats.sp2Count}</span>
            <span className="text-[10px] font-bold text-slate-400">Peringatan 2</span>
          </div>
        </div>

        <div 
          onClick={() => { setSanksiFilter('Surat Peringatan Ketiga (SP 3 / Terakhir)'); setStatusFilter('Aktif Berlaku'); }}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs cursor-pointer hover:border-rose-600 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 uppercase tracking-wider">SP 3 / Terakhir</span>
            <span className="p-1.5 bg-rose-100 dark:bg-rose-950/60 text-rose-700 rounded-lg"><ShieldAlert className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-700 dark:text-rose-400">{stats.sp3Count}</span>
            <span className="text-[10px] font-bold text-rose-500">Tahap Kritis</span>
          </div>
        </div>

        <div 
          onClick={() => setStatusFilter('Dibatalkan / Pemulihan')}
          className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs cursor-pointer hover:border-emerald-500 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Pemulihan / Pemutihan</span>
            <span className="p-1.5 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 rounded-lg"><RotateCcw className="w-4 h-4" /></span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.pemutihanCount}</span>
            <span className="text-[10px] font-bold text-slate-400">Sanksi Dipulihkan</span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          {/* Search input */}
          <div className="relative md:col-span-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari NIK, Nama, No. Surat, Kronologi..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
            />
          </div>

          {/* Sanksi Filter */}
          <div>
            <select
              value={sanksiFilter}
              onChange={(e) => setSanksiFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-rose-500 focus:outline-none"
            >
              <option value="ALL">Semua Jenis Sanksi</option>
              <option value="Surat Peringatan Pertama (SP 1)">Surat Peringatan 1 (SP 1)</option>
              <option value="Surat Peringatan Kedua (SP 2)">Surat Peringatan 2 (SP 2)</option>
              <option value="Surat Peringatan Ketiga (SP 3 / Terakhir)">Surat Peringatan 3 / Terakhir</option>
              <option value="Teguran Lisan">Teguran Lisan</option>
              <option value="Teguran Tertulis">Teguran Tertulis</option>
              <option value="Skorsing Sementara">Skorsing Sementara</option>
            </select>
          </div>

          {/* Status SP Filter */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-rose-500 focus:outline-none"
            >
              <option value="ALL">Semua Status SP</option>
              <option value="Aktif Berlaku">Aktif Berlaku</option>
              <option value="Selesai / Kedaluwarsa">Selesai / Kedaluwarsa</option>
              <option value="Dibatalkan / Pemulihan">Dibatalkan / Pemulihan</option>
            </select>
          </div>

          {/* Tingkat Filter */}
          <div>
            <select
              value={tingkatFilter}
              onChange={(e) => setTingkatFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-rose-500 focus:outline-none"
            >
              <option value="ALL">Semua Tingkat</option>
              <option value="Ringan">Pelanggaran Ringan</option>
              <option value="Sedang">Pelanggaran Sedang</option>
              <option value="Berat">Pelanggaran Berat</option>
            </select>
          </div>

          {/* Departemen Filter */}
          <div>
            <select
              value={departemenFilter}
              onChange={(e) => setDepartemenFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-rose-500 focus:outline-none"
            >
              <option value="ALL">Semua Departemen</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>{dept}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-rose-500" />
            <h2 className="text-sm font-black uppercase text-slate-800 dark:text-white tracking-wide">
              Daftar Pelanggaran & Surat Peringatan Karyawan ({filteredRecords.length})
            </h2>
          </div>
        </div>

        {filteredRecords.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-12 h-12 mx-auto text-emerald-400 mb-3" />
            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">Tidak ada catatan pelanggaran atau SP aktif yang sesuai dengan filter.</p>
            <p className="text-xs text-slate-400 mt-1">Disiplin kerja karyawan terjaga dengan baik atau belum ada sanksi yang diterbitkan.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Karyawan</th>
                  <th className="py-3 px-4">Sanksi & Pelanggaran</th>
                  <th className="py-3 px-4">Nomor & Tanggal Surat</th>
                  <th className="py-3 px-4">Masa Berlaku (6 Bulan)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRecords.map((rec) => {
                  const emp = employees.find(e => e.id === rec.employeeId);
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
                      {/* Karyawan info */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-rose-500/15 border border-rose-400/40 text-rose-700 dark:text-rose-300 font-bold flex items-center justify-center shrink-0 overflow-hidden text-xs">
                            {emp?.facePhoto ? (
                              <img src={emp.facePhoto} alt={rec.nama} className="w-full h-full object-cover" />
                            ) : (
                              rec.nama.substring(0, 2).toUpperCase()
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white text-xs">{rec.nama}</div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5 font-mono">
                              <span>{rec.nik}</span>
                              <span>•</span>
                              <span>{rec.departemen}</span>
                            </div>
                            <div className="text-[10px] text-slate-400">{rec.jabatan}</div>
                          </div>
                        </div>
                      </td>

                      {/* Sanksi & Tingkat */}
                      <td className="py-3 px-4 max-w-xs">
                        <div>
                          <span className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] border ${getSanksiBadgeColor(rec.jenisSanksi)}`}>
                            {rec.jenisSanksi}
                          </span>
                        </div>
                        <div className="text-[10px] font-semibold text-slate-500 mt-1">
                          Tingkat: <span className="font-bold text-slate-800 dark:text-slate-200">{rec.tingkatPelanggaran}</span>
                        </div>
                        {rec.pasalPelanggaran && (
                          <div className="text-[10px] font-mono text-rose-600 dark:text-rose-400 font-bold mt-0.5">
                            {rec.pasalPelanggaran}
                          </div>
                        )}
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1 italic">
                          "{rec.kronologiPelanggaran}"
                        </p>
                      </td>

                      {/* Nomor & Tanggal Surat */}
                      <td className="py-3 px-4">
                        <div className="font-mono text-[11px] font-bold text-slate-800 dark:text-slate-200">
                          {rec.nomorSurat}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          <span>Diterbitkan: {formatIndonesianDate(rec.tanggalSurat)}</span>
                        </div>
                      </td>

                      {/* Masa Berlaku */}
                      <td className="py-3 px-4">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {formatIndonesianDate(rec.tanggalBerlakuMulai)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          s.d. <span className="font-bold text-slate-700 dark:text-slate-300">{formatIndonesianDate(rec.tanggalBerlakuSampai)}</span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3 px-4">
                        {getStatusBadge(rec.statusSp, rec.tanggalBerlakuSampai)}
                        {rec.statusSp === 'Dibatalkan / Pemulihan' && rec.catatanPemutihan && (
                          <div className="text-[9px] text-emerald-600 dark:text-emerald-400 italic mt-1 line-clamp-1">
                            "{rec.catatanPemutihan}"
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setPreviewSuratSp(rec)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/40 rounded-lg transition-colors"
                            title="Lihat & Cetak Surat Peringatan Resmi (Format Standar HR)"
                          >
                            <Printer className="w-4 h-4" />
                          </button>

                          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                            <>
                              {rec.statusSp === 'Aktif Berlaku' && (
                                <button
                                  onClick={() => handleOpenPemutihanModal(rec)}
                                  className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 rounded-lg transition-colors"
                                  title="Pemutihan / Pembatalan Sanksi (Pemulihan Nama Baik)"
                                >
                                  <RotateCcw className="w-4 h-4" />
                                </button>
                              )}

                              <button
                                onClick={() => handleOpenEditModal(rec)}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/40 rounded-lg transition-colors"
                                title="Edit Data Sanksi"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(rec.id, rec.nama, rec.jenisSanksi)}
                                className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/40 rounded-lg transition-colors"
                                title="Hapus Data Sanksi"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit SP */}
      {isModalAddOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
            <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-rose-500/10">
              <div className="flex items-center gap-2">
                <FileWarning className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                <h3 className="font-black text-base text-slate-900 dark:text-white uppercase">
                  {editingRecord ? 'Edit Data Sanksi & Surat Peringatan' : 'Penerbitan Surat Peringatan (SP) / Sanksi Disiplin'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalAddOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* Employee Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Karyawan yang Dijatuhi Sanksi *
                </label>
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  disabled={!!editingRecord}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  required
                >
                  {relevantEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.nama} ({emp.nik}) - {emp.jabatan} [{emp.departemen}]
                    </option>
                  ))}
                </select>
              </div>

              {/* Jenis Sanksi & Tingkat Pelanggaran */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Tingkat Sanksi Disiplin *
                  </label>
                  <select
                    value={jenisSanksi}
                    onChange={(e) => handleJenisSanksiChange(e.target.value as JenisSanksiSp)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  >
                    <option value="Surat Peringatan Pertama (SP 1)">Surat Peringatan Pertama (SP 1)</option>
                    <option value="Surat Peringatan Kedua (SP 2)">Surat Peringatan Kedua (SP 2)</option>
                    <option value="Surat Peringatan Ketiga (SP 3 / Terakhir)">Surat Peringatan Ketiga (SP 3 / Terakhir)</option>
                    <option value="Teguran Lisan">Teguran Lisan</option>
                    <option value="Teguran Tertulis">Teguran Tertulis</option>
                    <option value="Skorsing Sementara">Skorsing Sementara</option>
                    <option value="Pemutusan Hubungan Kerja (PHK Disipliner)">Pemutusan Hubungan Kerja (PHK)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Klasifikasi Pelanggaran *
                  </label>
                  <select
                    value={tingkatPelanggaran}
                    onChange={(e) => setTingkatPelanggaran(e.target.value as TingkatPelanggaran)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  >
                    <option value="Ringan">Pelanggaran Ringan</option>
                    <option value="Sedang">Pelanggaran Sedang</option>
                    <option value="Berat">Pelanggaran Berat</option>
                  </select>
                </div>
              </div>

              {/* Nomor Surat & Tanggal Surat */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Nomor Surat Peringatan (SP) *
                  </label>
                  <input
                    type="text"
                    value={nomorSurat}
                    onChange={(e) => setNomorSurat(e.target.value)}
                    placeholder="Contoh: SP1/HRD/2026/08/104"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-rose-600 focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Tanggal Terbit Surat *
                  </label>
                  <input
                    type="date"
                    value={tanggalSurat}
                    onChange={(e) => {
                      setTanggalSurat(e.target.value);
                      setTanggalMulai(e.target.value);
                      setTanggalSampai(addMonths(e.target.value, 6));
                    }}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Masa Berlaku (Mulai & Sampai) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Masa Berlaku Mulai *
                  </label>
                  <input
                    type="date"
                    value={tanggalMulai}
                    onChange={(e) => setTanggalMulai(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Masa Berlaku Sampai (Standar 6 Bulan) *
                  </label>
                  <input
                    type="date"
                    value={tanggalSampai}
                    onChange={(e) => setTanggalSampai(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                    required
                  />
                </div>
              </div>

              {/* Pasal Pelanggaran */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Pasal / Butir Tata Tertib yang Dilanggar
                </label>
                <input
                  type="text"
                  value={pasalPelanggaran}
                  onChange={(e) => setPasalPelanggaran(e.target.value)}
                  placeholder="Contoh: Peraturan Perusahaan Pasal 24 Ayat 2 (Ketidakhadiran Tanpa Izin)"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none font-semibold"
                />
              </div>

              {/* Kronologi Pelanggaran */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                  Uraian Kronologi Pelanggaran & Fakta Kejadian *
                </label>
                <textarea
                  rows={3}
                  value={kronologi}
                  onChange={(e) => setKronologi(e.target.value)}
                  placeholder="Tuliskan tanggal, waktu, saksi, dan detail tindakan pelanggaran yang dilakukan..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  required
                />
              </div>

              {/* Tindakan Disipliner & Target Perbaikan */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Tindakan Disipliner / Sanksi Tambahan
                  </label>
                  <textarea
                    rows={2}
                    value={tindakanDisipliner}
                    onChange={(e) => setTindakanDisipliner(e.target.value)}
                    placeholder="Contoh: Pembinaan berkala, penundaan promosi..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Target Perbaikan yang Harus Dipenuhi Karyawan
                  </label>
                  <textarea
                    rows={2}
                    value={targetPerbaikan}
                    onChange={(e) => setTargetPerbaikan(e.target.value)}
                    placeholder="Contoh: Tidak mengulangi keterlambatan selama 6 bulan ke depan..."
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Status SP selection if editing */}
              {editingRecord && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                    Status Keberlakuan Sanksi
                  </label>
                  <select
                    value={statusSp}
                    onChange={(e) => setStatusSp(e.target.value as StatusSp)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  >
                    <option value="Aktif Berlaku">Aktif Berlaku</option>
                    <option value="Selesai / Kedaluwarsa">Selesai / Kedaluwarsa</option>
                    <option value="Dibatalkan / Pemulihan">Dibatalkan / Pemulihan (Pemutihan)</option>
                  </select>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalAddOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-black uppercase tracking-wider bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
                >
                  {editingRecord ? 'Simpan Perubahan Sanksi' : 'Terbitkan & Tanda Tangani Surat Peringatan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pemutihan Sanksi */}
      {modalPemutihan && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-emerald-600">
              <span className="p-2 bg-emerald-100 dark:bg-emerald-950/60 rounded-xl">
                <RotateCcw className="w-6 h-6" />
              </span>
              <div>
                <h3 className="font-black text-sm uppercase text-slate-900 dark:text-white">
                  Pemutihan / Pembatalan Sanksi Disiplin
                </h3>
                <p className="text-[11px] text-slate-500">Pemulihan status disiplin kerja karyawan</p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-1">
              <div>Karyawan: <span className="font-bold text-slate-900 dark:text-white">{modalPemutihan.nama} ({modalPemutihan.nik})</span></div>
              <div>Sanksi: <span className="font-bold text-rose-600">{modalPemutihan.jenisSanksi}</span></div>
              <div>No. Surat: <span className="font-mono text-slate-700 dark:text-slate-300">{modalPemutihan.nomorSurat}</span></div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase mb-1">
                Catatan & Alasan Pemutihan / Pemulihan Nama Baik *
              </label>
              <textarea
                rows={3}
                value={catatanPemutihanInput}
                onChange={(e) => setCatatanPemutihanInput(e.target.value)}
                placeholder="Contoh: Karyawan telah menunjukkan kemajuan signifikan dan dedikasi luar biasa selama masa pembinaan..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalPemutihan(null)}
                className="px-4 py-2 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmPemutihan}
                className="px-5 py-2 text-xs font-black uppercase tracking-wider bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
              >
                Konfirmasi Pemutihan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cetak Surat Peringatan Resmi (Formal Indonesian HR Standard) */}
      {previewSuratSp && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden my-8 border border-slate-300 relative">
            
            {/* Action Bar (hidden on print) */}
            <div className="bg-slate-900 text-white px-6 py-3 flex items-center justify-between print:hidden">
              <div className="flex items-center gap-2">
                <FileWarning className="w-5 h-5 text-rose-400" />
                <span className="text-xs font-black uppercase tracking-wider">Format Resmi Surat Peringatan Ketenagakerjaan</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Cetak Surat SP
                </button>
                <button
                  onClick={() => setPreviewSuratSp(null)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Official Letter Document (Kop Surat & Badan Surat) */}
            <div className="p-8 md:p-12 text-slate-900 text-xs leading-relaxed bg-white font-serif">
              
              {/* Kop Surat Perusahaan */}
              <div className="border-b-2 border-slate-900 pb-4 mb-6 text-center">
                <h2 className="text-lg md:text-xl font-black uppercase tracking-wider text-slate-900 font-sans">
                  {companyProfile.namaPerusahaan || 'PT. GLOBAL INDUSTRI SEJAHTERA'}
                </h2>
                <p className="text-[11px] text-slate-600 font-sans">
                  {companyProfile.alamat || 'Kawasan Industri Modern, Jakarta - Indonesia'}
                </p>
                <p className="text-[10px] text-slate-500 font-sans">
                  Telp: {companyProfile.telepon || '(021) 555-0199'} • Email: {companyProfile.email || 'hrd@perusahaan.co.id'}
                </p>
              </div>

              {/* Title & Nomor Surat */}
              <div className="text-center mb-6">
                <h3 className="text-base font-bold uppercase underline tracking-wide">
                  {previewSuratSp.jenisSanksi.toUpperCase()}
                </h3>
                <p className="text-xs font-mono font-semibold mt-1">
                  Nomor: {previewSuratSp.nomorSurat}
                </p>
              </div>

              {/* Opening sentence */}
              <p className="mb-4">
                Surat Peringatan ini diterbitkan oleh Manajemen Perusahaan ditujukan kepada:
              </p>

              {/* Employee Particulars */}
              <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 mb-5 font-sans space-y-1.5">
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-bold text-slate-600">Nama Lengkap</span>
                  <span className="col-span-2 font-black text-slate-900">: {previewSuratSp.nama}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-bold text-slate-600">Nomor Induk Karyawan (NIK)</span>
                  <span className="col-span-2 font-mono font-bold text-slate-900">: {previewSuratSp.nik}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-bold text-slate-600">Jabatan</span>
                  <span className="col-span-2 text-slate-900">: {previewSuratSp.jabatan}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-bold text-slate-600">Departemen / Divisi</span>
                  <span className="col-span-2 text-slate-900">: {previewSuratSp.departemen}</span>
                </div>
              </div>

              {/* Dasar Penjatuhan Sanksi */}
              <div className="space-y-3 mb-5">
                <p className="font-bold">I. Dasar Pertimbangan & Fakta Pelanggaran:</p>
                <div className="pl-4 space-y-2 text-justify">
                  <p>
                    1. Bahwa Saudara/i telah melakukan tindakan yang melanggar tata tertib dan disiplin kerja perusahaan berupa:
                  </p>
                  <p className="p-3 bg-rose-50 border-l-4 border-rose-500 font-sans italic text-[11px] text-slate-800">
                    "{previewSuratSp.kronologiPelanggaran}"
                  </p>
                  {previewSuratSp.pasalPelanggaran && (
                    <p>
                      2. Tindakan tersebut bertentangan dengan ketentuan <strong>{previewSuratSp.pasalPelanggaran}</strong>.
                    </p>
                  )}
                  <p>
                    3. Berdasarkan hasil verifikasi internal dan evaluasi pimpinan divisi, pelanggaran tersebut diklasifikasikan sebagai <strong>Pelanggaran {previewSuratSp.tingkatPelanggaran}</strong>.
                  </p>
                </div>
              </div>

              {/* Sanksi dan Masa Berlaku */}
              <div className="space-y-3 mb-5">
                <p className="font-bold">II. Sanksi & Ketentuan Masa Berlaku:</p>
                <div className="pl-4 space-y-1.5 text-justify">
                  <p>
                    1. Atas pelanggaran tersebut, perusahaan memutuskan untuk menjatuhkan sanksi disiplin berupa <strong>{previewSuratSp.jenisSanksi}</strong>.
                  </p>
                  <p>
                    2. Sanksi Surat Peringatan ini berlaku selama <strong>6 (enam) bulan</strong> terhitung sejak tanggal <strong>{formatIndonesianDate(previewSuratSp.tanggalBerlakuMulai)}</strong> sampai dengan tanggal <strong>{formatIndonesianDate(previewSuratSp.tanggalBerlakuSampai)}</strong>.
                  </p>
                  {previewSuratSp.tindakanDisipliner && (
                    <p>
                      3. Konsekuensi / Sanksi Tambahan: {previewSuratSp.tindakanDisipliner}
                    </p>
                  )}
                  {previewSuratSp.targetPerbaikan && (
                    <p>
                      4. Saudara/i diwajibkan untuk memenuhi target perbaikan: <em>"{previewSuratSp.targetPerbaikan}"</em>.
                    </p>
                  )}
                  <p>
                    5. Apabila selama masa berlakunya Surat Peringatan ini Saudara/i kembali melakukan pelanggaran disiplin kerja, maka perusahaan akan mengambil tindakan disiplin yang lebih berat hingga Pemutusan Hubungan Kerja (PHK) sesuai peraturan ketenagakerjaan yang berlaku.
                  </p>
                </div>
              </div>

              {/* Closing */}
              <p className="mb-8">
                Demikian Surat Peringatan ini diterbitkan untuk diperhatikan dan dijadikan bahan evaluasi diri demi terciptanya ketertiban dan kemajuan bersama.
              </p>

              {/* Kolom Tanda Tangan */}
              <div className="grid grid-cols-2 gap-8 text-center pt-4">
                <div>
                  <p className="text-[11px]">Diterima & Dipahami Oleh,</p>
                  <p className="font-bold">Karyawan yang Bersangkutan</p>
                  <div className="h-20 flex items-end justify-center">
                    <span className="text-[10px] text-slate-400 italic">( Tanda Tangan )</span>
                  </div>
                  <div className="w-44 h-px bg-slate-800 mx-auto mt-1" />
                  <p className="font-bold text-slate-900 mt-1">{previewSuratSp.nama}</p>
                  <p className="text-[10px] text-slate-500 font-mono">NIK: {previewSuratSp.nik}</p>
                </div>

                <div>
                  <p className="text-[11px]">Diterbitkan di Jakarta pada {formatIndonesianDate(previewSuratSp.tanggalSurat)},</p>
                  <p className="font-bold">Manajemen HRD & GA</p>
                  <div className="h-20 flex items-end justify-center">
                    <span className="text-[10px] text-slate-400 italic">( Tanda Tangan & Stempel )</span>
                  </div>
                  <div className="w-44 h-px bg-slate-800 mx-auto mt-1" />
                  <p className="font-bold text-slate-900 mt-1">{previewSuratSp.createdBy || 'Manajer HRD'}</p>
                  <p className="text-[10px] text-slate-500">Human Resources Department</p>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
