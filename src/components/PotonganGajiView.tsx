import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { useApp } from './AppContext';
import { formatRupiah, isManagementOrDirector } from '../utils';
import { CurrencyInput } from './CurrencyInput';
import ExcelWorksheetSelector, {
  WorksheetInfo,
  inspectWorkbookSheets,
  getDefaultWorksheetName,
} from './ExcelWorksheetSelector';
import { 
  JenisPotonganItem, 
  EmployeePeriodDeduction, 
  PotonganKaryawanDetail, 
  Employee,
  KategoriPotonganNonPermanen
} from '../types';
import { 
  ShoppingBag, 
  Plus, 
  Search, 
  Filter, 
  Copy, 
  Trash2, 
  Edit3, 
  Download, 
  Printer, 
  Calendar, 
  ChevronLeft, 
  ChevronRight, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Layers, 
  Coins, 
  X, 
  Check, 
  Tag, 
  TrendingDown,
  Upload,
  FileSpreadsheet,
  UserPlus,
  Store
} from 'lucide-react';

interface ParsedImportDeductionRow {
  rowNum: number;
  nik: string;
  namaExcel: string;
  matchedEmployee: Employee | null;
  potonganKoperasi: number;
  koperasiIuran: number;
  potonganToko: number;
  customPotonganValues: Record<string, number>;
  totalPotongan: number;
  isValid: boolean;
  errorMsg?: string;
}

export default function PotonganGajiView() {
  const { 
    employees, 
    currentUser, 
    companyProfile, 
    workSchedule,
    jenisPotonganList, 
    addJenisPotongan, 
    updateJenisPotongan, 
    deleteJenisPotongan, 
    periodDeductions, 
    saveEmployeePeriodDeduction, 
    saveBulkPeriodDeductions, 
    deleteEmployeePeriodDeduction,
    deleteBulkPeriodDeductions,
    copyDeductionsFromPreviousPeriod,
    getDeductionForEmployeeAndPeriod,
    confirmDelete
  } = useApp();

  // Selected NIKs for Bulk Delete / Select All feature
  const [selectedNiks, setSelectedNiks] = useState<string[]>([]);

  // Active period state (Year and Month)
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(6); // 1-12 (default 6 = Juni)

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const currentPeriodKey = useMemo(() => {
    return `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  }, [selectedYear, selectedMonth]);

  const currentPeriodLabel = useMemo(() => {
    return `${monthNames[selectedMonth - 1]} ${selectedYear}`;
  }, [selectedYear, selectedMonth, monthNames]);

  // Previous period helper
  const previousPeriodInfo = useMemo(() => {
    let prevYear = selectedYear;
    let prevMonth = selectedMonth - 1;
    if (prevMonth === 0) {
      prevMonth = 12;
      prevYear -= 1;
    }
    const key = `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
    const label = `${monthNames[prevMonth - 1]} ${prevYear}`;
    return { key, label, year: prevYear, month: prevMonth };
  }, [selectedYear, selectedMonth, monthNames]);

  // Cut-off description based on company cutoff settings
  const cutoffStartDay = workSchedule?.periodeCutoff?.tanggalMulaiCutoff ?? 26;
  const cutoffEndDay = workSchedule?.periodeCutoff?.tanggalTutupBuku ?? 25;

  const cutoffDateRangeLabel = useMemo(() => {
    const prevMonthName = monthNames[previousPeriodInfo.month - 1];
    const currMonthName = monthNames[selectedMonth - 1];
    return `Periode Cut-Off: ${cutoffStartDay} ${prevMonthName} s/d ${cutoffEndDay} ${currMonthName} ${selectedYear} (Tutup Buku)`;
  }, [selectedMonth, selectedYear, previousPeriodInfo, cutoffStartDay, cutoffEndDay, monthNames]);

  // Navigate periods
  const handlePrevPeriod = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear(selectedYear - 1);
    } else {
      setSelectedMonth(selectedMonth - 1);
    }
  };

  const handleNextPeriod = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear(selectedYear + 1);
    } else {
      setSelectedMonth(selectedMonth + 1);
    }
  };

  // Search & Filter
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'HAS_DEDUCTION' | 'ZERO' | 'INHERITED' | 'EXPLICIT'>('ALL');

  // Modals state
  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [employeeDeductionForm, setEmployeeDeductionForm] = useState<EmployeePeriodDeduction | null>(null);

  // Manual Add Employee Deduction Modal
  const [isManualAddOpen, setIsManualAddOpen] = useState(false);
  const [manualSelectedNik, setManualSelectedNik] = useState<string>('');
  const [manualPotonganKoperasi, setManualPotonganKoperasi] = useState<number>(0);
  const [manualKoperasiIuran, setManualKoperasiIuran] = useState<number>(0);
  const [manualPotonganToko, setManualPotonganToko] = useState<number>(0);
  const [manualCatatan, setManualCatatan] = useState<string>('');

  // Import Excel Modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importWorkbook, setImportWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [importSheetsInfo, setImportSheetsInfo] = useState<WorksheetInfo[]>([]);
  const [selectedImportSheet, setSelectedImportSheet] = useState<string>('');
  const [parsedImportRows, setParsedImportRows] = useState<ParsedImportDeductionRow[]>([]);
  const [isDraggingImport, setIsDraggingImport] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetImportExcelState = () => {
    setImportFileName('');
    setImportWorkbook(null);
    setImportSheetsInfo([]);
    setSelectedImportSheet('');
    setParsedImportRows([]);
  };

  const [isMasterModalOpen, setIsMasterModalOpen] = useState(false);
  const [newJenisForm, setNewJenisForm] = useState<Partial<JenisPotonganItem>>({
    kode: '',
    nama: '',
    kategori: 'Koperasi',
    deskripsi: '',
    isActive: true
  });
  const [editingJenisId, setEditingJenisId] = useState<string | null>(null);

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setNotificationMsg(msg);
    setTimeout(() => {
      setNotificationMsg(null);
    }, 4000);
  };

  // Active employees list (excluding Directors & Management - isolated to Payroll Staff Manajemen)
  const activeEmployees = useMemo(() => {
    return employees.filter(emp => (emp.statusKaryawan || 'Aktif') === 'Aktif' && !isManagementOrDirector(emp.jabatan, emp));
  }, [employees]);

  // Extract unique departments for filter
  const departments = useMemo(() => {
    const set = new Set<string>();
    activeEmployees.forEach(e => {
      if (e.departemen) set.add(e.departemen);
    });
    return Array.from(set);
  }, [activeEmployees]);

  // Custom extra deduction types added beyond the 3 default headers (POTONGAN KOPERASI, KOPERASI IURAN, POTONGAN TOKO)
  const customExtraJenisList = useMemo(() => {
    const coreIds = new Set(['belanja_koperasi', 'iuran_koperasi', 'kasbon_toko', 'potongan_koperasi', 'potongan_toko']);
    return jenisPotonganList.filter(j => {
      if (!j.isActive) return false;
      if (coreIds.has(j.id)) return false;
      const low = j.nama.toLowerCase().trim();
      if (low === 'potongan koperasi' || low === 'potongan belanja koperasi' || low === 'koperasi iuran' || low === 'potongan iuran / tabungan koperasi' || low === 'potongan toko' || low === 'potongan kasbon / toko') {
        return false;
      }
      return true;
    });
  }, [jenisPotonganList]);

  // Calculate resolved deductions for each employee for the current period
  // Following user's rule: "jika tidak ada perubahan maka masih mengikuti nilai potongan yang sudah diatur sebelumnya"
  const employeeDeductionRows = useMemo(() => {
    return activeEmployees.map(emp => {
      const { deduction, isInherited, inheritedFromPeriodKey } = getDeductionForEmployeeAndPeriod(emp.nik, currentPeriodKey);
      
      let total = 0;
      let potonganKoperasi = 0;
      let koperasiIuran = 0;
      let potonganToko = 0;
      let lainnya = 0;
      const customBreakdown: Record<string, number> = {};
      const items = deduction?.items || [];

      items.forEach(it => {
        const nom = Number(it.nominal) || 0;
        total += nom;
        const lowName = (it.jenisPotonganNama || '').toLowerCase();
        const jId = it.jenisPotonganId || '';

        if (jId === 'iuran_koperasi' || lowName.includes('iuran') || lowName.includes('tabungan')) {
          koperasiIuran += nom;
        } else if (jId === 'kasbon_toko' || jId === 'potongan_toko' || lowName.includes('toko') || lowName.includes('kasbon')) {
          potonganToko += nom;
        } else if (jId === 'belanja_koperasi' || jId === 'potongan_koperasi' || jId === 'pinjaman_koperasi' || lowName.includes('koperasi') || lowName.includes('belanja')) {
          potonganKoperasi += nom;
        } else {
          lainnya += nom;
          customBreakdown[jId] = (customBreakdown[jId] || 0) + nom;
        }
      });

      return {
        emp,
        deduction,
        isInherited,
        inheritedFromPeriodKey,
        isExplicitThisPeriod: !!deduction && !isInherited && deduction.periodeKey === currentPeriodKey,
        items,
        total,
        potonganKoperasi,
        koperasiIuran,
        potonganToko,
        lainnya,
        customBreakdown,
        hasDeduction: total > 0
      };
    });
  }, [activeEmployees, currentPeriodKey, getDeductionForEmployeeAndPeriod]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    return employeeDeductionRows.filter(row => {
      const matchSearch = row.emp.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          row.emp.nik.toLowerCase().includes(searchTerm.toLowerCase());
      const matchDept = deptFilter === 'ALL' || row.emp.departemen === deptFilter;

      let matchStatus = true;
      if (statusFilter === 'HAS_DEDUCTION') {
        matchStatus = row.hasDeduction;
      } else if (statusFilter === 'ZERO') {
        matchStatus = !row.hasDeduction;
      } else if (statusFilter === 'INHERITED') {
        matchStatus = row.isInherited && row.hasDeduction;
      } else if (statusFilter === 'EXPLICIT') {
        matchStatus = row.isExplicitThisPeriod;
      }

      return matchSearch && matchDept && matchStatus;
    });
  }, [employeeDeductionRows, searchTerm, deptFilter, statusFilter]);

  // Aggregate statistics for the KPI widgets
  const stats = useMemo(() => {
    let grandTotal = 0;
    let totalPotonganKoperasi = 0;
    let totalKoperasiIuran = 0;
    let totalPotonganToko = 0;
    let totalLainnya = 0;
    let countEmployeesWithDeductions = 0;
    let countInherited = 0;
    let countExplicit = 0;

    employeeDeductionRows.forEach(r => {
      grandTotal += r.total;
      totalPotonganKoperasi += r.potonganKoperasi;
      totalKoperasiIuran += r.koperasiIuran;
      totalPotonganToko += r.potonganToko;
      totalLainnya += r.lainnya;
      if (r.hasDeduction) countEmployeesWithDeductions++;
      if (r.isInherited && r.hasDeduction) countInherited++;
      if (r.isExplicitThisPeriod && r.hasDeduction) countExplicit++;
    });

    return {
      grandTotal,
      totalPotonganKoperasi,
      totalKoperasiIuran,
      totalPotonganToko,
      totalLainnya,
      countEmployeesWithDeductions,
      totalEmployees: employeeDeductionRows.length,
      countInherited,
      countExplicit
    };
  }, [employeeDeductionRows]);

  // Open Edit Modal for Employee
  const handleOpenEditModal = (emp: Employee) => {
    setSelectedEmployee(emp);
    const resolved = employeeDeductionRows.find(r => r.emp.nik === emp.nik);
    
    if (resolved?.deduction && resolved.deduction.items.length > 0) {
      // Ensure the 3 default headers are easy to edit if user opens modal
      setEmployeeDeductionForm({
        id: `${currentPeriodKey}_${emp.nik}`,
        periodeKey: currentPeriodKey,
        periodeNama: currentPeriodLabel,
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        departemen: emp.departemen,
        items: resolved.deduction.items.map(it => ({ ...it, id: `det-${Date.now()}-${Math.random().toString(36).substring(2, 6)}` })),
        totalPotongan: resolved.total,
        catatan: resolved.deduction.catatan || '',
      });
    } else {
      // Default 3 headers: POTONGAN KOPERASI, KOPERASI IURAN, POTONGAN TOKO
      setEmployeeDeductionForm({
        id: `${currentPeriodKey}_${emp.nik}`,
        periodeKey: currentPeriodKey,
        periodeNama: currentPeriodLabel,
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        departemen: emp.departemen,
        items: [
          {
            id: `det-${Date.now()}-1`,
            jenisPotonganId: 'belanja_koperasi',
            jenisPotonganNama: 'Potongan Koperasi',
            nominal: 0,
            keterangan: 'Potongan Koperasi'
          },
          {
            id: `det-${Date.now()}-2`,
            jenisPotonganId: 'iuran_koperasi',
            jenisPotonganNama: 'Koperasi Iuran',
            nominal: 0,
            keterangan: 'Koperasi Iuran'
          },
          {
            id: `det-${Date.now()}-3`,
            jenisPotonganId: 'kasbon_toko',
            jenisPotonganNama: 'Potongan Toko',
            nominal: 0,
            keterangan: 'Potongan Toko'
          }
        ],
        totalPotongan: 0,
        catatan: ''
      });
    }
    setIsEmployeeModalOpen(true);
  };

  // Open Quick Manual Add Modal
  const handleOpenManualAddModal = () => {
    const firstEmp = activeEmployees[0];
    setManualSelectedNik(firstEmp?.nik || '');
    if (firstEmp) {
      const row = employeeDeductionRows.find(r => r.emp.nik === firstEmp.nik);
      setManualPotonganKoperasi(row?.potonganKoperasi || 0);
      setManualKoperasiIuran(row?.koperasiIuran || 0);
      setManualPotonganToko(row?.potonganToko || 0);
      setManualCatatan(row?.deduction?.catatan || '');
    } else {
      setManualPotonganKoperasi(0);
      setManualKoperasiIuran(0);
      setManualPotonganToko(0);
      setManualCatatan('');
    }
    setIsManualAddOpen(true);
  };

  const handleSelectManualEmployee = (nik: string) => {
    setManualSelectedNik(nik);
    const row = employeeDeductionRows.find(r => r.emp.nik === nik);
    setManualPotonganKoperasi(row?.potonganKoperasi || 0);
    setManualKoperasiIuran(row?.koperasiIuran || 0);
    setManualPotonganToko(row?.potonganToko || 0);
    setManualCatatan(row?.deduction?.catatan || '');
  };

  const handleSaveManualQuick = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = activeEmployees.find(x => x.nik === manualSelectedNik);
    if (!emp) {
      alert('Pilih karyawan terlebih dahulu.');
      return;
    }

    const items: PotonganKaryawanDetail[] = [];
    if (manualPotonganKoperasi > 0) {
      items.push({
        id: `det-${Date.now()}-kop`,
        jenisPotonganId: 'belanja_koperasi',
        jenisPotonganNama: 'Potongan Koperasi',
        nominal: Number(manualPotonganKoperasi) || 0,
        keterangan: 'Potongan Koperasi'
      });
    }
    if (manualKoperasiIuran > 0) {
      items.push({
        id: `det-${Date.now()}-iur`,
        jenisPotonganId: 'iuran_koperasi',
        jenisPotonganNama: 'Koperasi Iuran',
        nominal: Number(manualKoperasiIuran) || 0,
        keterangan: 'Koperasi Iuran'
      });
    }
    if (manualPotonganToko > 0) {
      items.push({
        id: `det-${Date.now()}-tok`,
        jenisPotonganId: 'kasbon_toko',
        jenisPotonganNama: 'Potongan Toko',
        nominal: Number(manualPotonganToko) || 0,
        keterangan: 'Potongan Toko'
      });
    }

    const total = (Number(manualPotonganKoperasi) || 0) + (Number(manualKoperasiIuran) || 0) + (Number(manualPotonganToko) || 0);

    saveEmployeePeriodDeduction({
      id: `${currentPeriodKey}_${emp.nik}`,
      periodeKey: currentPeriodKey,
      periodeNama: currentPeriodLabel,
      nik: emp.nik,
      nama: emp.nama,
      jabatan: emp.jabatan,
      departemen: emp.departemen,
      items,
      totalPotongan: total,
      catatan: manualCatatan || 'Diatur manual'
    });

    setIsManualAddOpen(false);
    showNotification(`Potongan untuk ${emp.nama} (${emp.nik}) periode ${currentPeriodLabel} berhasil disimpan!`);
  };

  // Add Item Line to employee form
  const handleAddItemToForm = () => {
    if (!employeeDeductionForm) return;
    const defaultJenis = jenisPotonganList.find(p => p.isActive) || {
      id: 'belanja_koperasi',
      nama: 'Potongan Koperasi'
    };
    const newItem: PotonganKaryawanDetail = {
      id: `det-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      jenisPotonganId: defaultJenis.id,
      jenisPotonganNama: defaultJenis.nama,
      nominal: 0,
      keterangan: ''
    };
    const newItems = [...employeeDeductionForm.items, newItem];
    const newTotal = newItems.reduce((acc, curr) => acc + (Number(curr.nominal) || 0), 0);
    setEmployeeDeductionForm({
      ...employeeDeductionForm,
      items: newItems,
      totalPotongan: newTotal
    });
  };

  // Remove Item Line
  const handleRemoveItemFromForm = (itemId: string) => {
    if (!employeeDeductionForm) return;
    const newItems = employeeDeductionForm.items.filter(it => it.id !== itemId);
    const newTotal = newItems.reduce((acc, curr) => acc + (Number(curr.nominal) || 0), 0);
    setEmployeeDeductionForm({
      ...employeeDeductionForm,
      items: newItems,
      totalPotongan: newTotal
    });
  };

  // Update line item in form
  const handleUpdateItemLine = (itemId: string, field: keyof PotonganKaryawanDetail, value: any) => {
    if (!employeeDeductionForm) return;
    const newItems = employeeDeductionForm.items.map(it => {
      if (it.id !== itemId) return it;
      const updated = { ...it, [field]: value };
      if (field === 'jenisPotonganId') {
        const foundJenis = jenisPotonganList.find(j => j.id === value);
        if (foundJenis) {
          updated.jenisPotonganNama = foundJenis.nama;
        } else if (value === 'belanja_koperasi') {
          updated.jenisPotonganNama = 'Potongan Koperasi';
        } else if (value === 'iuran_koperasi') {
          updated.jenisPotonganNama = 'Koperasi Iuran';
        } else if (value === 'kasbon_toko') {
          updated.jenisPotonganNama = 'Potongan Toko';
        }
      }
      return updated;
    });
    const newTotal = newItems.reduce((acc, curr) => acc + (Number(curr.nominal) || 0), 0);
    setEmployeeDeductionForm({
      ...employeeDeductionForm,
      items: newItems,
      totalPotongan: newTotal
    });
  };

  // Save employee deduction
  const handleSaveEmployeeDeduction = () => {
    if (!employeeDeductionForm) return;
    const validItems = employeeDeductionForm.items.filter(it => (Number(it.nominal) || 0) > 0 || it.keterangan?.trim());
    const finalRecord: EmployeePeriodDeduction = {
      ...employeeDeductionForm,
      items: validItems,
      totalPotongan: validItems.reduce((s, it) => s + (Number(it.nominal) || 0), 0)
    };

    saveEmployeePeriodDeduction(finalRecord);
    setIsEmployeeModalOpen(false);
    showNotification(`Potongan gaji untuk ${finalRecord.nama} periode ${currentPeriodLabel} berhasil disimpan!`);
  };

  // Copy from previous month for single employee
  const handleCopySingleFromPrevious = (emp: Employee) => {
    const prevResolved = getDeductionForEmployeeAndPeriod(emp.nik, previousPeriodInfo.key);
    if (!prevResolved.deduction || prevResolved.deduction.items.length === 0) {
      alert(`Tidak ada data potongan pada periode sebelumnya (${previousPeriodInfo.label}) untuk karyawan ini.`);
      return;
    }
    const copiedRecord: EmployeePeriodDeduction = {
      ...prevResolved.deduction,
      id: `${currentPeriodKey}_${emp.nik}`,
      periodeKey: currentPeriodKey,
      periodeNama: currentPeriodLabel,
      items: prevResolved.deduction.items.map(it => ({ ...it, id: `det-${Date.now()}-${Math.random().toString(36).substring(2, 6)}` })),
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.nama
    };
    saveEmployeePeriodDeduction(copiedRecord);
    showNotification(`Potongan ${emp.nama} berhasil disalin dari periode ${previousPeriodInfo.label}.`);
  };

  // Selection helpers for Select All & Mass Delete
  const isAllSelected = filteredRows.length > 0 && selectedNiks.length === filteredRows.length;
  const isIndeterminate = selectedNiks.length > 0 && selectedNiks.length < filteredRows.length;

  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedNiks([]);
    } else {
      setSelectedNiks(filteredRows.map(r => r.emp.nik));
    }
  };

  const handleToggleSelectRow = (nik: string) => {
    setSelectedNiks(prev => 
      prev.includes(nik) ? prev.filter(n => n !== nik) : [...prev, nik]
    );
  };

  // Mass Delete (Hapus Masal) using confirmation code 'hapus'
  const handleBulkDeleteSelected = () => {
    if (selectedNiks.length === 0) return;

    confirmDelete({
      title: 'Hapus Masal Potongan Karyawan',
      itemName: `${selectedNiks.length} Karyawan Terpilih (Periode ${currentPeriodLabel})`,
      message: `Apakah Anda yakin ingin menghapus / mengosongkan potongan untuk ${selectedNiks.length} karyawan terpilih pada periode ${currentPeriodLabel}? Seluruh potongan koperasi, iuran, dan toko mereka akan dikosongkan (Rp 0).`,
      confirmButtonText: `Hapus Masal (${selectedNiks.length})`,
      dangerDetails: [
        `Jumlah karyawan yang diproses: ${selectedNiks.length} orang`,
        `Periode pemotongan: ${currentPeriodLabel} (Tutup Buku)`,
        'Seluruh item potongan (koperasi, iuran, toko) akan diset ke Rp 0,00'
      ],
      onConfirm: () => {
        deleteBulkPeriodDeductions(selectedNiks, currentPeriodKey);
        showNotification(`Berhasil menghapus masal data potongan untuk ${selectedNiks.length} karyawan terpilih pada periode ${currentPeriodLabel}!`);
        setSelectedNiks([]);
      }
    });
  };

  // Delete / Reset for single employee with code 'hapus' confirmation
  const handleResetSingleToZero = (emp: Employee) => {
    confirmDelete({
      title: 'Hapus Potongan Karyawan',
      itemName: `${emp.nama} (NIK: ${emp.nik}) - Periode ${currentPeriodLabel}`,
      message: `Apakah Anda yakin ingin menghapus data potongan gaji untuk ${emp.nama} pada periode ${currentPeriodLabel}? Seluruh potongan karyawan ini akan dikosongkan menjadi Rp 0.`,
      confirmButtonText: 'Ya, Kosongkan (Rp 0)',
      onConfirm: () => {
        const zeroRecord: EmployeePeriodDeduction = {
          id: `${currentPeriodKey}_${emp.nik}`,
          periodeKey: currentPeriodKey,
          periodeNama: currentPeriodLabel,
          nik: emp.nik,
          nama: emp.nama,
          jabatan: emp.jabatan,
          departemen: emp.departemen,
          items: [],
          totalPotongan: 0,
          catatan: 'Dihapus / Dikosongkan (Rp 0) untuk periode ini',
          updatedAt: new Date().toISOString(),
          updatedBy: currentUser.nama
        };
        saveEmployeePeriodDeduction(zeroRecord);
        showNotification(`Potongan ${emp.nama} (${emp.nik}) berhasil dihapus / dikosongkan (Rp 0) untuk periode ${currentPeriodLabel}.`);
        setSelectedNiks(prev => prev.filter(n => n !== emp.nik));
      }
    });
  };

  // Delete single Jenis Potongan from Master List with code 'hapus' confirmation
  const handleDeleteJenisItem = (jp: JenisPotonganItem) => {
    confirmDelete({
      title: 'Hapus Jenis Potongan Master',
      itemName: `${jp.nama} (Kode: ${jp.kode})`,
      message: `Apakah Anda yakin ingin menghapus jenis potongan "${jp.nama}" dari daftar master?`,
      confirmButtonText: 'Hapus Jenis Potongan',
      onConfirm: () => {
        if (editingJenisId === jp.id) {
          setEditingJenisId(null);
          setNewJenisForm({ kode: '', nama: '', kategori: 'Koperasi', deskripsi: '', isActive: true });
        }
        deleteJenisPotongan(jp.id);
        showNotification(`Jenis potongan "${jp.nama}" (${jp.kode}) berhasil dihapus dari daftar.`);
      }
    });
  };

  // Delete all Jenis Potongan from Master List with code 'hapus' confirmation
  const handleDeleteAllJenis = () => {
    if (jenisPotonganList.length === 0) return;
    confirmDelete({
      title: 'Hapus Semua Jenis Potongan Master',
      itemName: `${jenisPotonganList.length} Kategori Potongan Master`,
      message: 'Apakah Anda yakin ingin menghapus seluruh daftar jenis potongan yang ada di sistem?',
      confirmButtonText: 'Hapus Seluruh Daftar',
      onConfirm: () => {
        setEditingJenisId(null);
        jenisPotonganList.forEach(jp => {
          deleteJenisPotongan(jp.id);
        });
        showNotification('Seluruh daftar jenis potongan berhasil dihapus.');
      }
    });
  };

  // Batch copy all from previous period
  const handleBatchCopyFromPrevious = () => {
    const countCopied = copyDeductionsFromPreviousPeriod(previousPeriodInfo.key, currentPeriodKey, currentPeriodLabel);
    if (countCopied === 0) {
      alert(`Tidak ada data potongan yang tersimpan pada periode sebelumnya (${previousPeriodInfo.label}) untuk disalin.`);
    } else {
      showNotification(`Berhasil menyalin pengaturan potongan dari ${previousPeriodInfo.label} untuk ${countCopied} karyawan ke periode ${currentPeriodLabel}.`);
    }
  };

  // Save or update master deduction category
  const handleSaveNewJenis = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newJenisForm.nama?.trim()) {
      alert('Nama jenis potongan wajib diisi.');
      return;
    }
    if (editingJenisId) {
      const existing = jenisPotonganList.find(j => j.id === editingJenisId);
      if (existing) {
        updateJenisPotongan({
          ...existing,
          kode: newJenisForm.kode?.trim() || existing.kode,
          nama: newJenisForm.nama.trim(),
          kategori: (newJenisForm.kategori as KategoriPotonganNonPermanen) || existing.kategori,
          deskripsi: newJenisForm.deskripsi?.trim() || ''
        });
        showNotification(`Jenis potongan "${newJenisForm.nama.trim()}" berhasil diperbarui.`);
      }
      setEditingJenisId(null);
    } else {
      const kodeAuto = newJenisForm.kode?.trim() || `POT-${Date.now().toString().slice(-4)}`;
      addJenisPotongan({
        kode: kodeAuto,
        nama: newJenisForm.nama.trim(),
        kategori: (newJenisForm.kategori as KategoriPotonganNonPermanen) || 'Koperasi',
        deskripsi: newJenisForm.deskripsi?.trim() || '',
        isDefault: false,
        isActive: true
      });
      showNotification('Jenis potongan baru berhasil ditambahkan ke daftar potongan.');
    }
    setNewJenisForm({
      kode: '',
      nama: '',
      kategori: 'Koperasi',
      deskripsi: '',
      isActive: true
    });
  };

  // Reset default 3 jenis potongan if user wants to restore standard headers
  const handleRestoreDefaultJenis = () => {
    const defaults: Omit<JenisPotonganItem, 'id'>[] = [
      {
        kode: 'POT-KOP-01',
        nama: 'Potongan Koperasi',
        kategori: 'Koperasi',
        deskripsi: 'Potongan koperasi karyawan (belanja / pinjaman / tagihan koperasi)',
        isDefault: true,
        isActive: true
      },
      {
        kode: 'POT-KOP-02',
        nama: 'Koperasi Iuran',
        kategori: 'Iuran',
        deskripsi: 'Iuran wajib & simpanan anggota Koperasi Karyawan',
        isDefault: true,
        isActive: true
      },
      {
        kode: 'POT-TOK-01',
        nama: 'Potongan Toko',
        kategori: 'Kasbon',
        deskripsi: 'Potongan belanja toko / warung mitra perusahaan',
        isDefault: true,
        isActive: true
      }
    ];
    defaults.forEach(d => {
      const exists = jenisPotonganList.some(j => j.nama.toLowerCase() === d.nama.toLowerCase());
      if (!exists) {
        addJenisPotongan(d);
      }
    });
    showNotification('Daftar jenis potongan default (Potongan Koperasi, Koperasi Iuran, Potongan Toko) telah dipastikan tersedia.');
  };

  // =========================================================
  // EXCEL IMPORT & TEMPLATE HANDLERS
  // Header: NIK | NAMA KARYAWAN | POTONGAN KOPERASI | KOPERASI IURAN | POTONGAN TOKO
  // =========================================================
  const parseNumericCell = (val: any): number => {
    if (val === undefined || val === null || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : Math.round(val);
    const str = String(val).trim();
    if (!str || str === '-') return 0;
    // Remove Rp, spaces
    let cleaned = str.replace(/[Rp\s]/gi, '');
    // Handle Indonesian format 150.000,00 vs standard 150000
    if (cleaned.includes('.') && cleaned.includes(',')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else if (cleaned.includes('.')) {
      const parts = cleaned.split('.');
      if (parts[parts.length - 1].length === 3) {
        cleaned = cleaned.replace(/\./g, '');
      }
    } else if (cleaned.includes(',')) {
      const parts = cleaned.split(',');
      if (parts[parts.length - 1].length === 3) {
        cleaned = cleaned.replace(/,/g, '');
      } else {
        cleaned = cleaned.replace(',', '.');
      }
    }
    const num = parseFloat(cleaned.replace(/[^0-9.-]/g, ''));
    return isNaN(num) ? 0 : Math.round(num);
  };

  const handleDownloadTemplateExcel = () => {
    // Prepare rows with current active employees so user can immediately fill or import
    const customHeaders = customExtraJenisList.map(j => j.nama.toUpperCase());
    const headers = [
      'NIK',
      'NAMA KARYAWAN',
      'POTONGAN KOPERASI',
      'KOPERASI IURAN',
      'POTONGAN TOKO',
      ...customHeaders
    ];

    const dataRows = employeeDeductionRows.map(r => {
      const rowObj: Record<string, any> = {
        'NIK': r.emp.nik,
        'NAMA KARYAWAN': r.emp.nama,
        'POTONGAN KOPERASI': r.potonganKoperasi || 0,
        'KOPERASI IURAN': r.koperasiIuran || 0,
        'POTONGAN TOKO': r.potonganToko || 0,
      };
      customExtraJenisList.forEach(j => {
        rowObj[j.nama.toUpperCase()] = r.customBreakdown[j.id] || 0;
      });
      return rowObj;
    });

    // If no active employees yet, provide 1 blank header row without demo data
    if (dataRows.length === 0) {
      const emptyRow: Record<string, any> = {
        'NIK': '',
        'NAMA KARYAWAN': '',
        'POTONGAN KOPERASI': 0,
        'KOPERASI IURAN': 0,
        'POTONGAN TOKO': 0
      };
      customExtraJenisList.forEach(j => {
        emptyRow[j.nama.toUpperCase()] = 0;
      });
      dataRows.push(emptyRow);
    }

    const ws = XLSX.utils.json_to_sheet(dataRows, { header: headers });
    ws['!cols'] = [
      { wch: 16 }, // NIK
      { wch: 28 }, // NAMA KARYAWAN
      { wch: 22 }, // POTONGAN KOPERASI
      { wch: 20 }, // KOPERASI IURAN
      { wch: 20 }, // POTONGAN TOKO
      ...customExtraJenisList.map(() => ({ wch: 20 }))
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Potongan Karyawan');
    XLSX.writeFile(wb, `Template_Potongan_Karyawan_${currentPeriodKey}.xlsx`);
  };

  const parsePotonganWorksheet = (wb: XLSX.WorkBook, wsname: string) => {
    const ws = wb.Sheets[wsname];
    if (!ws) {
      setParsedImportRows([]);
      return;
    }
    const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });

    const parsed: ParsedImportDeductionRow[] = [];

        rawJson.forEach((rawRow, idx) => {
          // Normalize keys (trim & uppercase)
          const normMap: Record<string, any> = {};
          Object.keys(rawRow).forEach(k => {
            const cleanKey = k.trim().toUpperCase().replace(/\s+/g, ' ');
            normMap[cleanKey] = rawRow[k];
          });

          const rawNik = String(
            normMap['NIK'] ?? 
            normMap['NO. INDUK'] ?? 
            normMap['NO INDUK'] ?? 
            normMap['ID KARYAWAN'] ?? 
            ''
          ).trim();

          const rawNama = String(
            normMap['NAMA KARYAWAN'] ?? 
            normMap['NAMA'] ?? 
            normMap['NAMA LENGKAP'] ?? 
            ''
          ).trim();

          // Skip completely empty rows
          if (!rawNik && !rawNama) return;

          const potKoperasi = parseNumericCell(
            normMap['POTONGAN KOPERASI'] ?? 
            normMap['BELANJA KOPERASI'] ?? 
            normMap['POTONGAN BELANJA KOPERASI'] ?? 
            normMap['KOPERASI'] ?? 
            0
          );

          const kopIuran = parseNumericCell(
            normMap['KOPERASI IURAN'] ?? 
            normMap['IURAN KOPERASI'] ?? 
            normMap['IURAN / TABUNGAN'] ?? 
            normMap['POTONGAN IURAN KOPERASI'] ?? 
            normMap['IURAN'] ?? 
            0
          );

          const potToko = parseNumericCell(
            normMap['POTONGAN TOKO'] ?? 
            normMap['KASBON TOKO'] ?? 
            normMap['TOKO'] ?? 
            normMap['POTONGAN KASBON / TOKO'] ?? 
            0
          );

          // Also check any custom deduction columns
          const customVals: Record<string, number> = {};
          let customSum = 0;
          customExtraJenisList.forEach(cj => {
            const colVal = parseNumericCell(normMap[cj.nama.toUpperCase().trim()]);
            if (colVal > 0) {
              customVals[cj.id] = colVal;
              customSum += colVal;
            }
          });

          // Match employee by NIK first, or fallback by exact Name
          let matchedEmp = activeEmployees.find(
            e => e.nik.trim().toLowerCase() === rawNik.toLowerCase()
          ) || null;

          if (!matchedEmp && rawNama) {
            matchedEmp = activeEmployees.find(
              e => e.nama.trim().toLowerCase() === rawNama.toLowerCase()
            ) || null;
          }

          const totalPot = potKoperasi + kopIuran + potToko + customSum;

          let isValid = true;
          let errorMsg: string | undefined;

          if (!matchedEmp) {
            isValid = false;
            errorMsg = `Karyawan dengan NIK "${rawNik || '-'}" / Nama "${rawNama || '-'}" tidak ditemukan pada Data Induk Karyawan Aktif`;
          }

          parsed.push({
            rowNum: idx + 2,
            nik: matchedEmp ? matchedEmp.nik : rawNik,
            namaExcel: rawNama || (matchedEmp?.nama ?? '-'),
            matchedEmployee: matchedEmp,
            potonganKoperasi: potKoperasi,
            koperasiIuran: kopIuran,
            potonganToko: potToko,
            customPotonganValues: customVals,
            totalPotongan: totalPot,
            isValid,
            errorMsg
          });
        });

        setParsedImportRows(parsed);
  };

  const handleSelectImportSheet = (sheetName: string) => {
    setSelectedImportSheet(sheetName);
    if (importWorkbook) {
      parsePotonganWorksheet(importWorkbook, sheetName);
    }
  };

  const processExcelFile = (file: File) => {
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        const wb = XLSX.read(buffer, { type: 'array' });
        const identifiedSheets = inspectWorkbookSheets(wb);
        const defaultSheet = getDefaultWorksheetName(identifiedSheets);

        setImportWorkbook(wb);
        setImportSheetsInfo(identifiedSheets);
        setSelectedImportSheet(defaultSheet);

        if (defaultSheet) {
          parsePotonganWorksheet(wb, defaultSheet);
        } else {
          setParsedImportRows([]);
        }
      } catch (err) {
        console.error(err);
        alert('Gagal membaca file Excel. Pastikan format file .xlsx, .xls, atau .csv sesuai template.');
        resetImportExcelState();
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleConfirmImportExcel = () => {
    const validRows = parsedImportRows.filter(r => r.isValid && r.matchedEmployee);
    if (validRows.length === 0) {
      alert('Tidak ada baris data karyawan yang valid untuk diimpor.');
      return;
    }

    const deductionsToSave: EmployeePeriodDeduction[] = validRows.map(row => {
      const emp = row.matchedEmployee!;
      const items: PotonganKaryawanDetail[] = [];

      if (row.potonganKoperasi > 0) {
        items.push({
          id: `det-${Date.now()}-${emp.nik}-kop`,
          jenisPotonganId: 'belanja_koperasi',
          jenisPotonganNama: 'Potongan Koperasi',
          nominal: row.potonganKoperasi,
          keterangan: 'Import Excel - Potongan Koperasi'
        });
      }

      if (row.koperasiIuran > 0) {
        items.push({
          id: `det-${Date.now()}-${emp.nik}-iur`,
          jenisPotonganId: 'iuran_koperasi',
          jenisPotonganNama: 'Koperasi Iuran',
          nominal: row.koperasiIuran,
          keterangan: 'Import Excel - Koperasi Iuran'
        });
      }

      if (row.potonganToko > 0) {
        items.push({
          id: `det-${Date.now()}-${emp.nik}-tok`,
          jenisPotonganId: 'kasbon_toko',
          jenisPotonganNama: 'Potongan Toko',
          nominal: row.potonganToko,
          keterangan: 'Import Excel - Potongan Toko'
        });
      }

      Object.entries(row.customPotonganValues).forEach(([jId, nom]) => {
        const numVal = Number(nom) || 0;
        if (numVal > 0) {
          const foundJ = jenisPotonganList.find(x => x.id === jId);
          items.push({
            id: `det-${Date.now()}-${emp.nik}-${jId}`,
            jenisPotonganId: jId,
            jenisPotonganNama: foundJ?.nama || 'Potongan Lainnya',
            nominal: numVal,
            keterangan: `Import Excel - ${foundJ?.nama || 'Potongan'}`
          });
        }
      });

      return {
        id: `${currentPeriodKey}_${emp.nik}`,
        periodeKey: currentPeriodKey,
        periodeNama: currentPeriodLabel,
        nik: emp.nik,
        nama: emp.nama,
        jabatan: emp.jabatan,
        departemen: emp.departemen,
        items,
        totalPotongan: row.totalPotongan,
        catatan: `Diimpor dari Excel (${importFileName}${selectedImportSheet ? ` - Sheet: ${selectedImportSheet}` : ''})`,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.nama
      };
    });

    saveBulkPeriodDeductions(deductionsToSave);
    setIsImportModalOpen(false);
    resetImportExcelState();
    showNotification(`Berhasil mengimpor daftar potongan untuk ${deductionsToSave.length} karyawan pada periode ${currentPeriodLabel}!`);
  };

  // Export to Excel (.xlsx) matching the exact headers
  const handleExportExcel = () => {
    const customHeaders = customExtraJenisList.map(j => j.nama.toUpperCase());
    const headers = [
      'NIK',
      'NAMA KARYAWAN',
      'POTONGAN KOPERASI',
      'KOPERASI IURAN',
      'POTONGAN TOKO',
      ...customHeaders,
      'TOTAL POTONGAN',
      'STATUS SUMBER DATA'
    ];

    const rows = filteredRows.map(r => {
      const statusDesc = r.isExplicitThisPeriod 
        ? 'Ditetapkan Khusus Bulan Ini' 
        : (r.isInherited && r.total > 0 ? `Otomatis Mengikuti ${r.inheritedFromPeriodKey}` : 'Rp 0 (Nihil)');

      const rowObj: Record<string, any> = {
        'NIK': r.emp.nik,
        'NAMA KARYAWAN': r.emp.nama,
        'POTONGAN KOPERASI': r.potonganKoperasi,
        'KOPERASI IURAN': r.koperasiIuran,
        'POTONGAN TOKO': r.potonganToko,
      };
      customExtraJenisList.forEach(j => {
        rowObj[j.nama.toUpperCase()] = r.customBreakdown[j.id] || 0;
      });
      rowObj['TOTAL POTONGAN'] = r.total;
      rowObj['STATUS SUMBER DATA'] = statusDesc;
      return rowObj;
    });

    const ws = XLSX.utils.json_to_sheet(rows, { header: headers });
    ws['!cols'] = [
      { wch: 16 },
      { wch: 28 },
      { wch: 22 },
      { wch: 20 },
      { wch: 20 },
      ...customExtraJenisList.map(() => ({ wch: 20 })),
      { wch: 20 },
      { wch: 28 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap Potongan');
    XLSX.writeFile(wb, `Daftar_Potongan_Non_Permanen_${currentPeriodKey}.xlsx`);
  };

  return (
    <div className="space-y-6" id="potongan-gaji-view-root">
      
      {/* Toast Notification Banner */}
      {notificationMsg && (
        <div className="bg-emerald-500 text-white font-medium px-4 py-2.5 rounded-xl shadow-lg flex items-center justify-between text-xs animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-white" />
            <span>{notificationMsg}</span>
          </div>
          <button onClick={() => setNotificationMsg(null)} className="p-1 hover:bg-emerald-600 rounded">
            <X className="w-3.5 h-3.5 text-white" />
          </button>
        </div>
      )}

      {/* Main Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-brand-500/10 text-brand-500 rounded-xl border border-brand-500/20">
              <ShoppingBag className="w-6 h-6 text-brand-500" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
                Potongan Gaji Non-Permanen & Koperasi
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pengaturan potongan bulanan (Potongan Koperasi, Koperasi Iuran, Potongan Toko, dll.) yang diterapkan per periode tutup buku gaji.
              </p>
            </div>
          </div>
        </div>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleOpenManualAddModal}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-brand-500 hover:bg-brand-600 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Tambah / Atur Manual</span>
          </button>

          <button
            onClick={() => {
              setParsedImportRows([]);
              setImportFileName('');
              setIsImportModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Excel Potongan</span>
          </button>

          <button
            onClick={() => setIsMasterModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 rounded-xl shadow-2xs transition-all cursor-pointer"
          >
            <Tag className="w-3.5 h-3.5 text-brand-500" />
            <span>Kelola Daftar Potongan</span>
          </button>

          <button
            onClick={() => setIsPrintModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 rounded-xl shadow-2xs transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-blue-500" />
            <span>Cetak Rekap</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/60 rounded-xl shadow-2xs transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-500" />
            <span>Ekspor Excel</span>
          </button>
        </div>
      </div>

      {/* Period Selector Card & Status bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          
          {/* Month & Year Navigation */}
          <div className="flex items-center gap-3">
            <button
              onClick={handlePrevPeriod}
              title={`Ke ${previousPeriodInfo.label}`}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-all cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2">
              <div className="p-2 bg-brand-500/10 text-brand-600 dark:text-brand-400 rounded-lg">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-black text-slate-900 dark:text-white">
                    {currentPeriodLabel}
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                    Periode Gaji
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  {cutoffDateRangeLabel}
                </p>
              </div>
            </div>

            <button
              onClick={handleNextPeriod}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-all cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Period Selector Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {monthNames.map((m, idx) => (
                <option key={idx + 1} value={idx + 1}>
                  Bulan {m}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="px-3 py-1.5 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {[2024, 2025, 2026, 2027, 2028].map(y => (
                <option key={y} value={y}>
                  Tahun {y}
                </option>
              ))}
            </select>

            {/* Batch Copy Button */}
            <button
              onClick={handleBatchCopyFromPrevious}
              title={`Salin semua pengaturan potongan dari ${previousPeriodInfo.label}`}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/80 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-xl transition-all cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Salin Dari {previousPeriodInfo.label}</span>
            </button>
          </div>

        </div>

        {/* Informational banner about automatic continuity */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 text-brand-500 animate-spin-slow" />
            <span>
              <strong>Aturan Sistem:</strong> Jika karyawan belum diatur khusus pada bulan ini, nominal potongan akan <strong>otomatis mengikuti nilai periode sebelumnya</strong> tanpa perlu entri ulang.
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span>Khusus Bulan Ini: <strong>{stats.countExplicit}</strong></span>
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              <span>Mengikuti Bulan Lalu: <strong>{stats.countInherited}</strong></span>
            </span>
          </div>
        </div>
      </div>

      {/* KPI Statistic Cards matching the new headers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        
        {/* Card 1: Total Potongan */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Potongan Periode
            </span>
            <div className="p-1.5 bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 rounded-lg">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-black text-rose-600 dark:text-rose-400 tracking-tight">
            {formatRupiah(stats.grandTotal)}
          </div>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
            Dipotong dari {stats.countEmployeesWithDeductions} dari {stats.totalEmployees} karyawan aktif
          </p>
        </div>

        {/* Card 2: POTONGAN KOPERASI */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Potongan Koperasi
            </span>
            <div className="p-1.5 bg-brand-500/10 text-brand-600 dark:text-brand-400 rounded-lg">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-lg font-black text-slate-900 dark:text-white tracking-tight">
            {formatRupiah(stats.totalPotonganKoperasi)}
          </div>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
            Total Potongan Koperasi karyawan
          </p>
        </div>

        {/* Card 3: KOPERASI IURAN */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Koperasi Iuran
            </span>
            <div className="p-1.5 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-lg">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-lg font-black text-slate-900 dark:text-white tracking-tight">
            {formatRupiah(stats.totalKoperasiIuran)}
          </div>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
            Iuran wajib & simpanan anggota koperasi
          </p>
        </div>

        {/* Card 4: POTONGAN TOKO */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Potongan Toko {stats.totalLainnya > 0 ? '& Lainnya' : ''}
            </span>
            <div className="p-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 rounded-lg">
              <Store className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-lg font-black text-slate-900 dark:text-white tracking-tight">
            {formatRupiah(stats.totalPotonganToko + stats.totalLainnya)}
          </div>
          <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
            Potongan belanja toko / mitra perusahaan
          </p>
        </div>

      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 shadow-2xs flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          
          {/* Search Box */}
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari NIK atau Nama Karyawan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          {/* Department Filter */}
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="ALL">Semua Departemen / Divisi</option>
              {departments.map((d, i) => (
                <option key={i} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="ALL">Semua Status (Seluruh Karyawan)</option>
            <option value="HAS_DEDUCTION">Ada Potongan (&gt; Rp 0)</option>
            <option value="ZERO">Rp 0 (Tidak Ada Potongan)</option>
            <option value="EXPLICIT">Khusus Bulan Ini (Tersimpan Baru)</option>
            <option value="INHERITED">Otomatis Mengikuti Bulan Lalu</option>
          </select>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 font-medium shrink-0">
          Menampilkan <strong className="text-slate-800 dark:text-white">{filteredRows.length}</strong> karyawan
        </div>
      </div>

      {/* Floating / Sticky Bulk Action Bar for Mass Delete */}
      {selectedNiks.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/70 border-2 border-rose-400 dark:border-rose-800 rounded-2xl p-3.5 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="flex items-center gap-3">
            <span className="p-2 bg-rose-600 text-white rounded-xl shadow-xs">
              <Trash2 className="w-4 h-4" />
            </span>
            <div>
              <div className="text-xs font-black text-rose-900 dark:text-rose-200 uppercase tracking-wide flex items-center gap-2">
                <span>Fitur Hapus Masal Terpilih</span>
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-mono font-bold">
                  {selectedNiks.length} Karyawan Terpilih
                </span>
              </div>
              <p className="text-[11px] text-rose-700 dark:text-rose-300 font-medium mt-0.5">
                Potongan seluruh karyawan terpilih akan dikosongkan (Rp 0,00) untuk periode <strong>{currentPeriodLabel}</strong>.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={() => setSelectedNiks([])}
              className="px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-all cursor-pointer"
            >
              Batalkan Pilihan
            </button>
            <button
              type="button"
              onClick={handleBulkDeleteSelected}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-black uppercase tracking-wider text-white bg-rose-600 hover:bg-rose-700 active:scale-95 rounded-xl shadow-md transition-all cursor-pointer"
              id="btn-hapus-masal-potongan"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Masal ({selectedNiks.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Table of Employees adjusted to exact headers:
          Select All | NIK | NAMA KARYAWAN | POTONGAN KOPERASI | KOPERASI IURAN | POTONGAN TOKO (+ any custom added jenis) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = isIndeterminate;
                    }}
                    onChange={handleToggleSelectAll}
                    title="Pilih Semua (Select All)"
                    className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 cursor-pointer accent-brand-600"
                  />
                </th>
                <th className="py-3 px-3.5 w-10 text-center">No</th>
                <th className="py-3 px-3.5 min-w-[110px]">NIK</th>
                <th className="py-3 px-3.5 min-w-[200px]">NAMA KARYAWAN</th>
                <th className="py-3 px-3.5 min-w-[145px] text-right">POTONGAN KOPERASI</th>
                <th className="py-3 px-3.5 min-w-[135px] text-right">KOPERASI IURAN</th>
                <th className="py-3 px-3.5 min-w-[135px] text-right">POTONGAN TOKO</th>
                {customExtraJenisList.map(cj => (
                  <th key={cj.id} className="py-3 px-3.5 min-w-[135px] text-right">
                    {cj.nama.toUpperCase()}
                  </th>
                ))}
                <th className="py-3 px-3.5 min-w-[145px] text-right font-black text-slate-900 dark:text-white">
                  TOTAL POTONGAN
                </th>
                <th className="py-3 px-3.5 min-w-[150px] text-center">Status Sumber Data</th>
                <th className="py-3 px-3.5 min-w-[140px] text-center">Aksi Manual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10 + customExtraJenisList.length} className="py-12 text-center text-slate-400">
                    <ShoppingBag className="w-10 h-10 mx-auto mb-2 opacity-30" />
                    <p className="font-semibold">Tidak ada karyawan yang sesuai filter atau pencarian</p>
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => {
                  const hasKop = row.potonganKoperasi > 0;
                  const hasIuran = row.koperasiIuran > 0;
                  const hasToko = row.potonganToko > 0;
                  const isRowSelected = selectedNiks.includes(row.emp.nik);

                  return (
                    <tr 
                      key={row.emp.id || row.emp.nik}
                      className={`transition-colors ${
                        isRowSelected 
                          ? 'bg-rose-50/70 dark:bg-rose-950/30' 
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Selection Checkbox */}
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isRowSelected}
                          onChange={() => handleToggleSelectRow(row.emp.nik)}
                          className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 cursor-pointer accent-brand-600"
                        />
                      </td>

                      {/* No */}
                      <td className="py-3 px-3.5 text-center text-slate-400 font-mono">
                        {idx + 1}
                      </td>

                      {/* NIK */}
                      <td className="py-3 px-3.5 font-mono font-bold text-slate-800 dark:text-slate-200">
                        {row.emp.nik}
                      </td>

                      {/* NAMA KARYAWAN */}
                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 font-bold flex items-center justify-center text-xs shrink-0">
                            {row.emp.nama.substring(0, 2).toUpperCase()}
                          </div>
                          <div className="overflow-hidden">
                            <p className="font-bold text-slate-900 dark:text-white truncate">
                              {row.emp.nama}
                            </p>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              <span>{row.emp.jabatan}</span>
                              {row.emp.departemen && (
                                <>
                                  <span>•</span>
                                  <span>{row.emp.departemen}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* POTONGAN KOPERASI */}
                      <td className="py-3 px-3.5 text-right font-mono">
                        {hasKop ? (
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {formatRupiah(row.potonganKoperasi)}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600">Rp 0,00</span>
                        )}
                      </td>

                      {/* KOPERASI IURAN */}
                      <td className="py-3 px-3.5 text-right font-mono">
                        {hasIuran ? (
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(row.koperasiIuran)}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600">Rp 0,00</span>
                        )}
                      </td>

                      {/* POTONGAN TOKO */}
                      <td className="py-3 px-3.5 text-right font-mono">
                        {hasToko ? (
                          <span className="font-bold text-amber-700 dark:text-amber-400">
                            {formatRupiah(row.potonganToko)}
                          </span>
                        ) : (
                          <span className="text-slate-400 dark:text-slate-600">Rp 0,00</span>
                        )}
                      </td>

                      {/* Custom Extra Columns */}
                      {customExtraJenisList.map(cj => {
                        const val = row.customBreakdown[cj.id] || 0;
                        return (
                          <td key={cj.id} className="py-3 px-3.5 text-right font-mono">
                            {val > 0 ? (
                              <span className="font-bold text-purple-700 dark:text-purple-400">
                                {formatRupiah(val)}
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-600">Rp 0,00</span>
                            )}
                          </td>
                        );
                      })}

                      {/* TOTAL POTONGAN */}
                      <td className="py-3 px-3.5 text-right font-mono">
                        <span className={`text-sm font-black ${
                          row.total > 0 
                            ? 'text-rose-600 dark:text-rose-400' 
                            : 'text-slate-400 dark:text-slate-600'
                        }`}>
                          {formatRupiah(row.total)}
                        </span>
                        {row.items.length > 0 && (
                          <p className="text-[9.5px] text-slate-400 font-normal font-sans">
                            {row.items.length} item rincian
                          </p>
                        )}
                      </td>

                      {/* Status Sumber Data */}
                      <td className="py-3 px-3.5 text-center">
                        {row.isExplicitThisPeriod ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            <span>Khusus Bulan Ini</span>
                          </span>
                        ) : row.isInherited && row.total > 0 ? (
                          <span 
                            title={`Nilai ini otomatis terbawa dari periode ${row.inheritedFromPeriodKey}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
                          >
                            <RefreshCw className="w-3 h-3 text-amber-500" />
                            <span>Ikuti Bulan Lalu</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500">
                            Rp 0 (Nihil)
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          
                          {/* Edit / Tambah Rincian Button */}
                          <button
                            onClick={() => handleOpenEditModal(row.emp)}
                            title="Tambah atau ubah rincian potongan karyawan ini secara manual"
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-brand-600 dark:text-brand-400 bg-brand-500/10 hover:bg-brand-500/20 border border-brand-500/30 rounded-lg transition-all cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Atur</span>
                          </button>

                          {/* Quick single-employee copy from previous */}
                          <button
                            onClick={() => handleCopySingleFromPrevious(row.emp)}
                            title={`Salin dari ${previousPeriodInfo.label}`}
                            className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          {/* Hapus / Reset to 0 */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleResetSingleToZero(row.emp);
                            }}
                            title="Hapus / Kosongkan potongan karyawan ini menjadi Rp 0"
                            className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-800 rounded-lg transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>

                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filteredRows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-t-2 border-slate-200 dark:border-slate-700 font-black text-xs text-slate-900 dark:text-white">
                  <td colSpan={3} className="py-3 px-3.5 text-right uppercase tracking-wider">
                    Total Rekapitulasi ({filteredRows.length} Karyawan):
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono">
                    {formatRupiah(filteredRows.reduce((s, r) => s + r.potonganKoperasi, 0))}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {formatRupiah(filteredRows.reduce((s, r) => s + r.koperasiIuran, 0))}
                  </td>
                  <td className="py-3 px-3.5 text-right font-mono text-amber-700 dark:text-amber-400">
                    {formatRupiah(filteredRows.reduce((s, r) => s + r.potonganToko, 0))}
                  </td>
                  {customExtraJenisList.map(cj => (
                    <td key={cj.id} className="py-3 px-3.5 text-right font-mono text-purple-700 dark:text-purple-400">
                      {formatRupiah(filteredRows.reduce((s, r) => s + (r.customBreakdown[cj.id] || 0), 0))}
                    </td>
                  ))}
                  <td className="py-3 px-3.5 text-right font-mono text-rose-600 dark:text-rose-400">
                    {formatRupiah(filteredRows.reduce((s, r) => s + r.total, 0))}
                  </td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL IMPORT EXCEL DAFTAR POTONGAN KARYAWAN               */}
      {/* Header: NIK | NAMA KARYAWAN | POTONGAN KOPERASI | KOPERASI IURAN | POTONGAN TOKO */}
      {/* ========================================================= */}
      {isImportModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            
            {/* Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white uppercase">
                    Import Excel Daftar Potongan Karyawan ({currentPeriodLabel})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Format Header Wajib: <strong className="font-mono text-slate-700 dark:text-slate-200">NIK | NAMA KARYAWAN | POTONGAN KOPERASI | KOPERASI IURAN | POTONGAN TOKO</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsImportModalOpen(false);
                  resetImportExcelState();
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              
              {/* Template Download & Format Info Box */}
              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Unduh Template Excel Daftar Potongan Karyawan
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Template sudah otomatis berisi daftar NIK & Nama Karyawan aktif beserta kolom header standar: <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">NIK | NAMA KARYAWAN | POTONGAN KOPERASI | KOPERASI IURAN | POTONGAN TOKO</span>.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplateExcel}
                  className="shrink-0 flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 rounded-xl transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Template Excel (.xlsx)</span>
                </button>
              </div>

              {/* File Dropzone */}
              <div
                onDragOver={(e) => { e.preventDefault(); setIsDraggingImport(true); }}
                onDragLeave={() => setIsDraggingImport(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingImport(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) processExcelFile(f);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all cursor-pointer ${
                  isDraggingImport
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-slate-300 dark:border-slate-700 hover:border-brand-500 hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) processExcelFile(f);
                    e.target.value = '';
                  }}
                />
                <Upload className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {importFileName ? `File Terpilih: ${importFileName}` : 'Klik atau seret file Excel (.xlsx, .xls, .csv) ke sini'}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Kolom yang dibaca: NIK | NAMA KARYAWAN | POTONGAN KOPERASI | KOPERASI IURAN | POTONGAN TOKO
                </p>
              </div>

              {/* Worksheet Identification & Selector */}
              {importSheetsInfo.length > 0 && (
                <ExcelWorksheetSelector
                  fileName={importFileName}
                  sheets={importSheetsInfo}
                  selectedSheet={selectedImportSheet}
                  onSelectSheet={handleSelectImportSheet}
                  accentColor="emerald"
                  onResetFile={resetImportExcelState}
                />
              )}

              {/* Preview Table */}
              {parsedImportRows.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase">
                      Pratinjau Data Import ({parsedImportRows.filter(r => r.isValid).length} Valid dari {parsedImportRows.length} Baris)
                      {selectedImportSheet && (
                        <span className="ml-2 font-mono text-emerald-600 dark:text-emerald-400">
                          [Sheet: {selectedImportSheet}]
                        </span>
                      )}
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      Periode Target: <strong className="text-brand-600 dark:text-brand-400">{currentPeriodLabel}</strong>
                    </span>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 uppercase">
                        <tr>
                          <th className="py-2.5 px-3">Baris</th>
                          <th className="py-2.5 px-3">NIK</th>
                          <th className="py-2.5 px-3">NAMA KARYAWAN</th>
                          <th className="py-2.5 px-3 text-right">POTONGAN KOPERASI</th>
                          <th className="py-2.5 px-3 text-right">KOPERASI IURAN</th>
                          <th className="py-2.5 px-3 text-right">POTONGAN TOKO</th>
                          <th className="py-2.5 px-3 text-right">TOTAL</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {parsedImportRows.map((r, i) => (
                          <tr key={i} className={r.isValid ? 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30' : 'bg-rose-50/50 dark:bg-rose-950/20'}>
                            <td className="py-2 px-3 font-mono text-slate-400">#{r.rowNum}</td>
                            <td className="py-2 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">{r.nik || '-'}</td>
                            <td className="py-2 px-3 font-bold text-slate-900 dark:text-white">
                              {r.matchedEmployee ? r.matchedEmployee.nama : r.namaExcel}
                            </td>
                            <td className="py-2 px-3 text-right font-mono">{formatRupiah(r.potonganKoperasi)}</td>
                            <td className="py-2 px-3 text-right font-mono text-emerald-600 dark:text-emerald-400">{formatRupiah(r.koperasiIuran)}</td>
                            <td className="py-2 px-3 text-right font-mono text-amber-600 dark:text-amber-400">{formatRupiah(r.potonganToko)}</td>
                            <td className="py-2 px-3 text-right font-mono font-black text-rose-600 dark:text-rose-400">{formatRupiah(r.totalPotongan)}</td>
                            <td className="py-2 px-3 text-center">
                              {r.isValid ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" /> Valid
                                </span>
                              ) : (
                                <span title={r.errorMsg} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-400">
                                  <AlertCircle className="w-3 h-3" /> {r.errorMsg || 'Tidak Valid'}
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setIsImportModalOpen(false);
                  resetImportExcelState();
                }}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-all"
              >
                Batal
              </button>

              <button
                type="button"
                disabled={parsedImportRows.filter(r => r.isValid).length === 0}
                onClick={handleConfirmImportExcel}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Proses Import ({parsedImportRows.filter(r => r.isValid).length} Karyawan)</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL TAMBAH / ATUR POTONGAN MANUAL CEPAT                 */}
      {/* ========================================================= */}
      {isManualAddOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-brand-500/10 text-brand-600 dark:text-brand-400 rounded-xl">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Tambah / Atur Potongan Karyawan Manual
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Periode {currentPeriodLabel}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsManualAddOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveManualQuick} className="p-5 space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 uppercase">
                  Pilih Karyawan (NIK - Nama Karyawan)
                </label>
                <select
                  value={manualSelectedNik}
                  onChange={(e) => handleSelectManualEmployee(e.target.value)}
                  className="w-full p-2.5 text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  {activeEmployees.map(emp => (
                    <option key={emp.id} value={emp.nik}>
                      {emp.nik} — {emp.nama} ({emp.jabatan})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                    Potongan Koperasi (Rp)
                  </label>
                  <CurrencyInput
                    value={manualPotonganKoperasi}
                    onChange={(val) => setManualPotonganKoperasi(val)}
                    placeholder="0"
                    className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                    Koperasi Iuran (Rp)
                  </label>
                  <CurrencyInput
                    value={manualKoperasiIuran}
                    onChange={(val) => setManualKoperasiIuran(val)}
                    placeholder="0"
                    className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-emerald-700 dark:text-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                    Potongan Toko (Rp)
                  </label>
                  <CurrencyInput
                    value={manualPotonganToko}
                    onChange={(val) => setManualPotonganToko(val)}
                    placeholder="0"
                    className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-amber-700 dark:text-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                  Keterangan / Catatan (Opsional)
                </label>
                <input
                  type="text"
                  value={manualCatatan}
                  onChange={(e) => setManualCatatan(e.target.value)}
                  placeholder="Misal: Potongan bulan berjalan..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-center justify-between">
                <span className="text-xs font-bold text-rose-900 dark:text-rose-200">
                  Total Potongan Karyawan:
                </span>
                <span className="text-base font-black font-mono text-rose-600 dark:text-rose-400">
                  {formatRupiah((Number(manualPotonganKoperasi) || 0) + (Number(manualKoperasiIuran) || 0) + (Number(manualPotonganToko) || 0))}
                </span>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsManualAddOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-brand-500 hover:bg-brand-600 rounded-xl shadow-md cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  <span>Simpan Potongan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 1: ATUR RINCIAN POTONGAN KARYAWAN                   */}
      {/* ========================================================= */}
      {isEmployeeModalOpen && employeeDeductionForm && selectedEmployee && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            
            {/* Header */}
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold text-sm">
                  {selectedEmployee.nama.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Atur Potongan: {selectedEmployee.nama}
                  </h3>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-semibold">{selectedEmployee.nik}</span>
                    <span>•</span>
                    <span>{selectedEmployee.jabatan}</span>
                    <span>•</span>
                    <span className="font-bold text-brand-600 dark:text-brand-400">{currentPeriodLabel}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setIsEmployeeModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              
              {/* Quick actions row */}
              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-600 dark:text-slate-300 font-medium">
                  Rincian Baris Potongan Bulan Ini:
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const prev = getDeductionForEmployeeAndPeriod(selectedEmployee.nik, previousPeriodInfo.key);
                      if (prev.deduction) {
                        setEmployeeDeductionForm({
                          ...employeeDeductionForm,
                          items: prev.deduction.items.map(it => ({ ...it, id: `det-${Date.now()}-${Math.random().toString(36).substring(2, 6)}` })),
                          totalPotongan: prev.deduction.totalPotongan
                        });
                      } else {
                        alert('Tidak ada data bulan sebelumnya untuk disalin.');
                      }
                    }}
                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Muat dari {previousPeriodInfo.label}</span>
                  </button>

                  <span className="text-slate-300 dark:text-slate-700">•</span>

                  <button
                    type="button"
                    onClick={() => {
                      setEmployeeDeductionForm({
                        ...employeeDeductionForm,
                        items: [],
                        totalPotongan: 0
                      });
                    }}
                    className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    Hapus Semua Baris
                  </button>
                </div>
              </div>

              {/* Items List */}
              <div className="space-y-3">
                {employeeDeductionForm.items.length === 0 ? (
                  <div className="p-6 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-slate-400 text-xs">
                    <p className="font-semibold">Belum ada baris potongan untuk karyawan ini.</p>
                    <p className="text-[11px] mt-1">Klik tombol di bawah untuk menambahkan Potongan Koperasi, Koperasi Iuran, atau Potongan Toko.</p>
                  </div>
                ) : (
                  employeeDeductionForm.items.map((item, idx) => (
                    <div 
                      key={item.id}
                      className="p-3 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-400 font-mono">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItemFromForm(item.id)}
                          className="text-rose-500 hover:text-rose-600 p-1 text-xs font-medium flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus Baris</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        
                        {/* Select Category */}
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                            Jenis Potongan
                          </label>
                          <select
                            value={item.jenisPotonganId}
                            onChange={(e) => handleUpdateItemLine(item.id, 'jenisPotonganId', e.target.value)}
                            className="w-full p-2 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                          >
                            {jenisPotonganList.filter(j => j.isActive).map(j => (
                              <option key={j.id} value={j.id}>
                                [{j.kode}] {j.nama} ({j.kategori})
                              </option>
                            ))}
                            {/* Fallback options if master list was emptied */}
                            {!jenisPotonganList.some(j => j.id === 'belanja_koperasi') && (
                              <option value="belanja_koperasi">[POT-KOP-01] Potongan Koperasi</option>
                            )}
                            {!jenisPotonganList.some(j => j.id === 'iuran_koperasi') && (
                              <option value="iuran_koperasi">[POT-KOP-02] Koperasi Iuran</option>
                            )}
                            {!jenisPotonganList.some(j => j.id === 'kasbon_toko') && (
                              <option value="kasbon_toko">[POT-TOK-01] Potongan Toko</option>
                            )}
                          </select>
                        </div>

                        {/* Nominal Currency Input */}
                        <div>
                          <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                            Nominal Potongan (Rp)
                          </label>
                          <CurrencyInput
                            value={item.nominal || 0}
                            onChange={(val) => handleUpdateItemLine(item.id, 'nominal', val)}
                            placeholder="0"
                            className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-rose-600 dark:text-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-500"
                          />
                        </div>

                      </div>

                      {/* Description / Receipt No */}
                      <div>
                        <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1 uppercase">
                          Keterangan / Nomor Nota
                        </label>
                        <input
                          type="text"
                          placeholder="Misal: Potongan Koperasi, Koperasi Iuran, atau Potongan Toko"
                          value={item.keterangan || ''}
                          onChange={(e) => handleUpdateItemLine(item.id, 'keterangan', e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Add item button */}
              <button
                type="button"
                onClick={handleAddItemToForm}
                className="w-full py-2.5 px-3 border border-dashed border-brand-500/40 text-brand-600 dark:text-brand-400 hover:bg-brand-500/10 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Baris Potongan Manual</span>
              </button>

              {/* Notes */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Catatan Internal HR / Koperasi (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={employeeDeductionForm.catatan || ''}
                  onChange={(e) => setEmployeeDeductionForm({ ...employeeDeductionForm, catatan: e.target.value })}
                  placeholder="Catatan tambahan untuk slip gaji..."
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              {/* Live Summary Bar */}
              <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-rose-900 dark:text-rose-200">
                    Total Potongan Non-Permanen Periode Ini:
                  </span>
                  <p className="text-[10px] text-rose-700 dark:text-rose-400">
                    Akan otomatis memotong slip gaji pada tutup buku {currentPeriodLabel}
                  </p>
                </div>
                <div className="text-xl font-black text-rose-600 dark:text-rose-400 font-mono">
                  {formatRupiah(employeeDeductionForm.totalPotongan)}
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsEmployeeModalOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-all"
              >
                Batal
              </button>

              <button
                type="button"
                onClick={handleSaveEmployeeDeduction}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-brand-500 hover:bg-brand-600 rounded-xl shadow-md transition-all cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Simpan Potongan Periode Ini</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: MASTER KELOLA DAFTAR POTONGAN (TAMBAH & HAPUS)   */}
      {/* ========================================================= */}
      {isMasterModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-brand-500/10 text-brand-600 dark:text-brand-400 rounded-xl">
                  <Tag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    Kelola Daftar Potongan Non-Permanen
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Default sesuai header: Potongan Koperasi, Koperasi Iuran, Potongan Toko. Bisa ditambah & dihapus manual.
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsMasterModalOpen(false);
                  setEditingJenisId(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              
              {/* Form Tambah / Edit Manual */}
              <form onSubmit={handleSaveNewJenis} className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-brand-500" />
                    <span>{editingJenisId ? 'Ubah Jenis Potongan' : 'Tambah Jenis Potongan Baru'}</span>
                  </h4>
                  {editingJenisId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingJenisId(null);
                        setNewJenisForm({ kode: '', nama: '', kategori: 'Koperasi', deskripsi: '', isActive: true });
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-700"
                    >
                      Batal Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Kode (Opsional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. POT-KOP-04"
                      value={newJenisForm.kode || ''}
                      onChange={(e) => setNewJenisForm({ ...newJenisForm, kode: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Nama Kolom / Jenis Potongan *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Potongan Koperasi, Koperasi Iuran, Potongan Toko"
                      value={newJenisForm.nama || ''}
                      onChange={(e) => setNewJenisForm({ ...newJenisForm, nama: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Kategori
                    </label>
                    <select
                      value={newJenisForm.kategori}
                      onChange={(e) => setNewJenisForm({ ...newJenisForm, kategori: e.target.value as any })}
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    >
                      <option value="Koperasi">Koperasi</option>
                      <option value="Iuran">Iuran</option>
                      <option value="Kasbon">Toko / Kasbon</option>
                      <option value="Tabungan">Tabungan / Simpanan</option>
                      <option value="Lainnya">Lainnya</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400 mb-1">
                      Deskripsi / Penjelasan
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Potongan toko mitra / koperasi..."
                      value={newJenisForm.deskripsi || ''}
                      onChange={(e) => setNewJenisForm({ ...newJenisForm, deskripsi: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex justify-between items-center pt-1">
                  <button
                    type="button"
                    onClick={handleRestoreDefaultJenis}
                    className="text-[11px] font-bold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
                  >
                    + Muat Default (Potongan Koperasi, Koperasi Iuran, Potongan Toko)
                  </button>

                  <button
                    type="submit"
                    className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-brand-500 hover:bg-brand-600 rounded-lg transition-all cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingJenisId ? 'Simpan Perubahan' : 'Tambahkan Potongan'}</span>
                  </button>
                </div>
              </form>

              {/* Table Daftar Jenis Potongan */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                    Daftar Jenis Potongan Tersedia ({jenisPotonganList.length})
                  </h4>
                  {jenisPotonganList.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteAllJenis();
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-800 rounded-lg transition-all cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus Semua Daftar</span>
                    </button>
                  )}
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[10.5px] font-bold text-slate-400 uppercase">
                        <th className="py-2.5 px-3">Kode</th>
                        <th className="py-2.5 px-3">Nama Potongan</th>
                        <th className="py-2.5 px-3">Kategori</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {jenisPotonganList.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            Daftar jenis potongan kosong. Klik "+ Muat Default" atau tambahkan secara manual di atas.
                          </td>
                        </tr>
                      ) : (
                        jenisPotonganList.map((jp) => (
                          <tr key={jp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-600 dark:text-slate-300">
                              {jp.kode}
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-slate-900 dark:text-white">{jp.nama}</p>
                              {jp.deskripsi && (
                                <p className="text-[10px] text-slate-400">{jp.deskripsi}</p>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {jp.kategori}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <button
                                type="button"
                                onClick={() => updateJenisPotongan({ ...jp, isActive: !jp.isActive })}
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition-all ${
                                  jp.isActive 
                                    ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                                }`}
                              >
                                {jp.isActive ? 'Aktif' : 'Non-Aktif'}
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  title="Edit Jenis Potongan"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setEditingJenisId(jp.id);
                                    setNewJenisForm({
                                      kode: jp.kode,
                                      nama: jp.nama,
                                      kategori: jp.kategori,
                                      deskripsi: jp.deskripsi || '',
                                      isActive: jp.isActive
                                    });
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-brand-600 dark:text-brand-400 bg-brand-500/10 hover:bg-brand-500 hover:text-white border border-brand-500/30 rounded-lg transition-all cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  title="Hapus Jenis Potongan"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteJenisItem(jp);
                                  }}
                                  className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-800 rounded-lg transition-all cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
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

            <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsMasterModalOpen(false);
                  setEditingJenisId(null);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-800 hover:bg-slate-700 rounded-xl"
              >
                Tutup
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: CETAK REKAPITULASI RESMI KOPERASI (PRINT LAYOUT) */}
      {/* ========================================================= */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            
            {/* Header Dialog */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between no-print">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Laporan Rekapitulasi Potongan Gaji Non-Permanen & Koperasi
                </h3>
                <p className="text-xs text-slate-500">
                  Pratinjau siap cetak untuk diserahkan ke Bendahara Koperasi & Penggajian
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-brand-500 hover:bg-brand-600 rounded-xl shadow-md transition-all cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Dokumen Sekarang</span>
                </button>
                <button
                  onClick={() => setIsPrintModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Content Area */}
            <div className="p-8 overflow-y-auto flex-1 bg-white text-slate-900 text-xs font-sans print:p-0">
              
              {/* Header Surat / Laporan */}
              <div className="border-b-2 border-slate-900 pb-3 mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-black tracking-tight uppercase">
                    {companyProfile.namaPerusahaan || 'PT. KARANGANYAR MAKMUR SEJAHTERA'}
                  </h2>
                  <p className="text-[11px] font-bold text-slate-700 uppercase tracking-widest">
                    KOPERASI KARYAWAN & DEPARTEMEN PENGGAJIAN
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {companyProfile.alamat} • Telp: {companyProfile.telepon}
                  </p>
                </div>
                <div className="text-right">
                  <div className="px-3 py-1 bg-slate-100 border border-slate-300 rounded font-mono font-bold text-xs uppercase">
                    PERIODE: {currentPeriodLabel}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {cutoffDateRangeLabel}
                  </p>
                </div>
              </div>

              {/* Title */}
              <div className="text-center my-4">
                <h3 className="text-sm font-black uppercase underline decoration-2">
                  DAFTAR REKAPITULASI POTONGAN NON-PERMANEN KARYAWAN
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Lampiran Perhitungan Gaji & Tutup Buku Periode {currentPeriodLabel}
                </p>
              </div>

              {/* Table with matching headers */}
              <table className="w-full text-left border border-slate-300 border-collapse text-[10.5px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 font-bold uppercase text-[10px]">
                    <th className="p-2 border-r border-slate-300 w-8 text-center">NO</th>
                    <th className="p-2 border-r border-slate-300">NIK</th>
                    <th className="p-2 border-r border-slate-300">NAMA KARYAWAN</th>
                    <th className="p-2 border-r border-slate-300 text-right">POTONGAN KOPERASI</th>
                    <th className="p-2 border-r border-slate-300 text-right">KOPERASI IURAN</th>
                    <th className="p-2 border-r border-slate-300 text-right">POTONGAN TOKO</th>
                    <th className="p-2 text-right">TOTAL POTONGAN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {employeeDeductionRows
                    .filter(r => r.total > 0)
                    .map((r, i) => (
                      <tr key={r.emp.nik} className="hover:bg-slate-50">
                        <td className="p-2 border-r border-slate-300 text-center font-mono">{i + 1}</td>
                        <td className="p-2 border-r border-slate-300 font-mono font-bold">{r.emp.nik}</td>
                        <td className="p-2 border-r border-slate-300 font-bold">{r.emp.nama}</td>
                        <td className="p-2 border-r border-slate-300 text-right font-mono">
                          {r.potonganKoperasi > 0 ? formatRupiah(r.potonganKoperasi) : '-'}
                        </td>
                        <td className="p-2 border-r border-slate-300 text-right font-mono">
                          {r.koperasiIuran > 0 ? formatRupiah(r.koperasiIuran) : '-'}
                        </td>
                        <td className="p-2 border-r border-slate-300 text-right font-mono">
                          {(r.potonganToko + r.lainnya) > 0 
                            ? formatRupiah(r.potonganToko + r.lainnya) 
                            : '-'}
                        </td>
                        <td className="p-2 text-right font-mono font-black text-rose-700">
                          {formatRupiah(r.total)}
                        </td>
                      </tr>
                    ))}
                  
                  {/* Total Summary Row */}
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                    <td colSpan={3} className="p-2.5 text-center uppercase tracking-wider">
                      TOTAL PEMOTONGAN GAJI ({stats.countEmployeesWithDeductions} Karyawan)
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      {formatRupiah(stats.totalPotonganKoperasi)}
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      {formatRupiah(stats.totalKoperasiIuran)}
                    </td>
                    <td className="p-2.5 text-right font-mono">
                      {formatRupiah(stats.totalPotonganToko + stats.totalLainnya)}
                    </td>
                    <td className="p-2.5 text-right font-mono text-xs font-black text-rose-800">
                      {formatRupiah(stats.grandTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Tanda Tangan Pengesahan */}
              <div className="grid grid-cols-3 gap-6 mt-12 text-center text-xs">
                <div>
                  <p className="font-semibold text-slate-500">Dibuat Oleh:</p>
                  <p className="font-bold text-slate-800 mt-0.5">Admin Payroll / HRD</p>
                  <div className="h-16"></div>
                  <p className="font-bold underline uppercase">{currentUser.nama}</p>
                  <p className="text-[10px] text-slate-400">{currentUser.role}</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-500">Diperiksa Oleh:</p>
                  <p className="font-bold text-slate-800 mt-0.5">Pengurus Koperasi Karyawan</p>
                  <div className="h-16"></div>
                  <p className="font-bold underline uppercase">________________________</p>
                  <p className="text-[10px] text-slate-400">Ketua / Bendahara Koperasi</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-500">Disetujui Oleh:</p>
                  <p className="font-bold text-slate-800 mt-0.5">HR & Finance Manager</p>
                  <div className="h-16"></div>
                  <p className="font-bold underline uppercase">________________________</p>
                  <p className="text-[10px] text-slate-400">Manager Keuangan & HRD</p>
                </div>
              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
