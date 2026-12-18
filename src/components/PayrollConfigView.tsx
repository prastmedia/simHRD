import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from './AppContext';
import { Employee } from '../types';
import { formatRupiah } from '../utils';
import { CurrencyInput } from './CurrencyInput';
import { 
  Search, 
  DollarSign, 
  Check, 
  Calculator, 
  X, 
  Plus, 
  Trash2, 
  CheckCircle2,
  Users,
  Sliders,
  User,
  Zap,
  ArrowRight,
  ArrowLeft,
  Layers,
  ShieldCheck,
  Building2,
  FileText,
  Lock,
  Unlock,
  Edit3,
  MinusCircle
} from 'lucide-react';
import { isManagementOrDirector } from '../utils';

export default function PayrollConfigView() {
  const { employees: allEmployees, updateEmployee, updateEmployeesBulk, currentUser, payrollParameters, updatePayrollParameters, selectedPayrollEmpId } = useApp();

  // Exclude Staff Manajemen (confidential, managed separately in Payroll Staff Manajemen -> Pengaturan Gaji)
  const employees = useMemo(() => {
    return allEmployees.filter(emp => !isManagementOrDirector(emp.jabatan, emp));
  }, [allEmployees]);

  // Primary Navigation Tabs
  const [activeTab, setActiveTab] = useState<'per_karyawan' | 'penerapan_massal' | 'modul_bpjs'>('per_karyawan');

  // ==========================================
  // TAB 1: PENGATURAN GAJI PER KARYAWAN STATE
  // ==========================================
  const [selectedEmpId, setSelectedEmpId] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [jabatanFilter, setJabatanFilter] = useState('ALL');

  const uniqueJabatans = useMemo(() => {
    return Array.from(new Set(employees.map(emp => emp.jabatan)));
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    return employees.filter(emp => {
      const matchesSearch = emp.nama.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            emp.nik.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesJabatan = jabatanFilter === 'ALL' || emp.jabatan === jabatanFilter;
      return matchesSearch && matchesJabatan;
    });
  }, [employees, searchTerm, jabatanFilter]);

  // Sync selected employee when selectedPayrollEmpId changes or on initial load
  useEffect(() => {
    if (selectedPayrollEmpId && employees.length > 0) {
      const targetEmp = employees.find(e => e.id === selectedPayrollEmpId || e.nik === selectedPayrollEmpId);
      if (targetEmp) {
        setSelectedEmpId(targetEmp.id);
        setActiveTab('per_karyawan');
        return;
      }
    }
    if (employees.length > 0 && (!selectedEmpId || !employees.some(e => e.id === selectedEmpId))) {
      setSelectedEmpId(employees[0].id);
    }
  }, [selectedPayrollEmpId, employees]);

  const selectedEmployee = useMemo(() => {
    return employees.find(e => e.id === selectedEmpId) || employees[0] || null;
  }, [employees, selectedEmpId]);

  // Form State for Active Selected Employee
  // Modul 1: Gaji Pokok
  const [tipeGajiPokok, setTipeGajiPokok] = useState<'Bulanan' | 'Harian' | 'Borongan'>('Bulanan');
  const [gajiPokokInput, setGajiPokokInput] = useState<number>(0);

  // Modul 2: Komponen Gaji Tambahan (Melekat Default) -> Default: Tunjangan Kehadiran 65.000, Insentif Tambahan 35.000
  const [tunjanganKehadiranInput, setTunjanganKehadiranInput] = useState<number>(65000);
  const [tunjanganEkstraInput, setTunjanganEkstraInput] = useState<number>(35000);

  // Modul 3: Komponen Lain Manual & Tunjangan Jabatan -> Kosongkan semua nominal (default 0)
  const [tunjanganJabatanInput, setTunjanganJabatanInput] = useState<number>(0);
  const [tunjanganPrestasiInput, setTunjanganPrestasiInput] = useState<number>(0);
  const [tunjanganSkillInput, setTunjanganSkillInput] = useState<number>(0);
  const [tunjanganLainInput, setTunjanganLainInput] = useState<number>(0);

  // Custom Manual Components list per employee
  const [customManualList, setCustomManualList] = useState<{ id: string; name: string; type: 'tambahan' | 'potongan'; amount: number }[]>([]);

  // Add Manual Component Form
  const [newCompName, setNewCompName] = useState('');
  const [newCompType, setNewCompType] = useState<'tambahan' | 'potongan'>('tambahan');
  const [newCompAmount, setNewCompAmount] = useState<number>(0);
  const [showAddCompForm, setShowAddCompForm] = useState(false);

  // Modul BPJS Checklist per employee
  const [enableEmpBpjsKetap, setEnableEmpBpjsKetap] = useState(true);
  const [empBpjsKetapNominal, setEmpBpjsKetapNominal] = useState<number>(51000);
  const [enableEmpBpjsKes, setEnableEmpBpjsKes] = useState(true);
  const [empBpjsKesNominal, setEmpBpjsKesNominal] = useState<number>(25500);

  // Per-employee category enablement & nominals for BPJS Ketenagakerjaan (Synced with Sub-Modul BPJS)
  const [empJhtEnabled, setEmpJhtEnabled] = useState<boolean>(true);
  const [empJhtNominal, setEmpJhtNominal] = useState<number>(30000);

  const [empJkkEnabled, setEmpJkkEnabled] = useState<boolean>(true);
  const [empJkkNominal, setEmpJkkNominal] = useState<number>(6000);

  const [empJkmEnabled, setEmpJkmEnabled] = useState<boolean>(true);
  const [empJkmNominal, setEmpJkmNominal] = useState<number>(7500);

  const [empJpEnabled, setEmpJpEnabled] = useState<boolean>(true);
  const [empJpNominal, setEmpJpNominal] = useState<number>(7500);

  const [empJkpEnabled, setEmpJkpEnabled] = useState<boolean>(false);
  const [empJkpNominal, setEmpJkpNominal] = useState<number>(0);

  // Accumulated total for BPJS Ketenagakerjaan
  const calculatedEmpKetapTotal = useMemo(() => {
    if (!enableEmpBpjsKetap) return 0;
    let total = 0;
    if (empJhtEnabled) total += empJhtNominal;
    if (empJkkEnabled) total += empJkkNominal;
    if (empJkmEnabled) total += empJkmNominal;
    if (empJpEnabled) total += empJpNominal;
    if (empJkpEnabled) total += empJkpNominal;
    return total;
  }, [enableEmpBpjsKetap, empJhtEnabled, empJhtNominal, empJkkEnabled, empJkkNominal, empJkmEnabled, empJkmNominal, empJpEnabled, empJpNominal, empJkpEnabled, empJkpNominal]);

  const [isFormLocked, setIsFormLocked] = useState<boolean>(true);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [isEmpSuccessOpen, setIsEmpSuccessOpen] = useState(false);
  const [savedEmpDetails, setSavedEmpDetails] = useState<{ 
    nama: string; 
    nik: string; 
    jabatan: string; 
    gajiPokok: number; 
    tipeGajiPokok: string; 
    totalStandardTunjangan: number;
    totalTambahanManual: number;
    totalPenambahan: number;
    totalBpjs: number;
    totalPotonganManual: number;
    totalAllPotongan: number;
    totalGajiBersih: number;
  } | null>(null);

  // Live Payroll Calculation Memoized Hooks
  const totalStandardTunjangan = useMemo(() => {
    return (tunjanganKehadiranInput || 0) + 
           (tunjanganEkstraInput || 0) + 
           (tunjanganJabatanInput || 0) + 
           (tunjanganPrestasiInput || 0) + 
           (tunjanganSkillInput || 0) + 
           (tunjanganLainInput || 0);
  }, [tunjanganKehadiranInput, tunjanganEkstraInput, tunjanganJabatanInput, tunjanganPrestasiInput, tunjanganSkillInput, tunjanganLainInput]);

  const totalManualTambahan = useMemo(() => {
    return customManualList
      .filter(c => c.type === 'tambahan')
      .reduce((acc, curr) => acc + (curr.amount || 0), 0);
  }, [customManualList]);

  const totalManualPotongan = useMemo(() => {
    return customManualList
      .filter(c => c.type === 'potongan')
      .reduce((acc, curr) => acc + (curr.amount || 0), 0);
  }, [customManualList]);

  const baseGajiPokokBulanan = useMemo(() => {
    if (tipeGajiPokok === 'Harian' || tipeGajiPokok === 'Borongan') {
      return (gajiPokokInput || 0) * 25;
    }
    return (gajiPokokInput || 0);
  }, [tipeGajiPokok, gajiPokokInput]);

  const totalPenambahanGaji = useMemo(() => {
    return baseGajiPokokBulanan + totalStandardTunjangan + totalManualTambahan;
  }, [baseGajiPokokBulanan, totalStandardTunjangan, totalManualTambahan]);

  const totalBpjsDeductions = useMemo(() => {
    const bpjsKetap = enableEmpBpjsKetap ? calculatedEmpKetapTotal : 0;
    const bpjsKes = enableEmpBpjsKes ? empBpjsKesNominal : 0;
    return bpjsKetap + bpjsKes;
  }, [enableEmpBpjsKetap, calculatedEmpKetapTotal, enableEmpBpjsKes, empBpjsKesNominal]);

  const totalAllPotongan = useMemo(() => {
    return totalBpjsDeductions + totalManualPotongan;
  }, [totalBpjsDeductions, totalManualPotongan]);

  const totalGajiBersihCalculated = useMemo(() => {
    return totalPenambahanGaji - totalAllPotongan;
  }, [totalPenambahanGaji, totalAllPotongan]);

  // Sync Form State when selectedEmployee changes
  useEffect(() => {
    if (selectedEmployee) {
      setTipeGajiPokok(selectedEmployee.tipeGajiPokok || 'Bulanan');
      setGajiPokokInput(selectedEmployee.gajiPokok || 0);

      // Default Melekat: Tunjangan Kehadiran 65.000 & Insentif Tambahan 35.000
      setTunjanganKehadiranInput(selectedEmployee.tunjanganKehadiran ?? payrollParameters.insentifKehadiran ?? 65000);
      setTunjanganEkstraInput(selectedEmployee.tunjanganEkstra ?? payrollParameters.insentifTambahan ?? 35000);

      // Kosongkan nominal di Modul 3 jika belum pernah diset khusus
      setTunjanganJabatanInput(selectedEmployee.tunjanganJabatan || 0);
      setTunjanganPrestasiInput(selectedEmployee.tunjanganPrestasi || 0);
      setTunjanganSkillInput((selectedEmployee as any).tunjanganSkill || 0);
      setTunjanganLainInput(selectedEmployee.tunjanganLain || 0);

      // BPJS employee fields
      const isBpjsKetapActive = selectedEmployee.potonganBpjsKetenagakerjaan === undefined || selectedEmployee.potonganBpjsKetenagakerjaan > 0;
      setEnableEmpBpjsKetap(isBpjsKetapActive);
      setEmpBpjsKetapNominal(selectedEmployee.potonganBpjsKetenagakerjaan !== undefined ? selectedEmployee.potonganBpjsKetenagakerjaan : (payrollParameters.potonganBpjsKetenagakerjaan || 51000));

      const isBpjsKesActive = selectedEmployee.potonganBpjsKesehatan === undefined || selectedEmployee.potonganBpjsKesehatan > 0;
      setEnableEmpBpjsKes(isBpjsKesActive);
      setEmpBpjsKesNominal(selectedEmployee.potonganBpjsKesehatan !== undefined ? selectedEmployee.potonganBpjsKesehatan : (payrollParameters.potonganBpjsKesehatan || 25500));

      // Sync category breakdown from customValues or Sub-Modul BPJS defaults
      const cv = selectedEmployee.customValues || {};
      setEmpJhtEnabled(cv.empJhtEnabled !== undefined ? cv.empJhtEnabled === 1 : (payrollParameters.bpjsKetenagakerjaan_jht_enabled ?? true));
      setEmpJhtNominal(cv.empJhtNominal !== undefined ? Number(cv.empJhtNominal) : (payrollParameters.bpjs_jht_nominal ?? (payrollParameters.potonganBpjsKetenagakerjaan ? Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.58) : 30000)));

      setEmpJkkEnabled(cv.empJkkEnabled !== undefined ? cv.empJkkEnabled === 1 : (payrollParameters.bpjsKetenagakerjaan_jkk_enabled ?? true));
      setEmpJkkNominal(cv.empJkkNominal !== undefined ? Number(cv.empJkkNominal) : (payrollParameters.bpjs_jkk_nominal ?? (payrollParameters.potonganBpjsKetenagakerjaan ? Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.12) : 6000)));

      setEmpJkmEnabled(cv.empJkmEnabled !== undefined ? cv.empJkmEnabled === 1 : (payrollParameters.bpjsKetenagakerjaan_jkm_enabled ?? true));
      setEmpJkmNominal(cv.empJkmNominal !== undefined ? Number(cv.empJkmNominal) : (payrollParameters.bpjs_jkm_nominal ?? (payrollParameters.potonganBpjsKetenagakerjaan ? Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.15) : 7500)));

      setEmpJpEnabled(cv.empJpEnabled !== undefined ? cv.empJpEnabled === 1 : (payrollParameters.bpjsKetenagakerjaan_jp_enabled ?? true));
      setEmpJpNominal(cv.empJpNominal !== undefined ? Number(cv.empJpNominal) : (payrollParameters.bpjs_jp_nominal ?? (payrollParameters.potonganBpjsKetenagakerjaan ? Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.15) : 7500)));

      setEmpJkpEnabled(cv.empJkpEnabled !== undefined ? cv.empJkpEnabled === 1 : (payrollParameters.bpjsKetenagakerjaan_jkp_enabled ?? false));
      setEmpJkpNominal(cv.empJkpNominal !== undefined ? Number(cv.empJkpNominal) : (payrollParameters.bpjs_jkp_nominal ?? 0));

      if (selectedEmployee.customManualComponents && selectedEmployee.customManualComponents.length > 0) {
        setCustomManualList(selectedEmployee.customManualComponents);
      } else {
        setCustomManualList([]);
      }
      setSaveSuccessMsg('');
      setIsFormLocked(true); // Default locked upon selecting employee
    }
  }, [selectedEmployee, payrollParameters]);

  const handleResetEmpBpjsToGlobalDefaults = () => {
    setEmpJhtEnabled(payrollParameters.bpjsKetenagakerjaan_jht_enabled ?? true);
    setEmpJhtNominal(payrollParameters.bpjs_jht_nominal ?? 30000);

    setEmpJkkEnabled(payrollParameters.bpjsKetenagakerjaan_jkk_enabled ?? true);
    setEmpJkkNominal(payrollParameters.bpjs_jkk_nominal ?? 6000);

    setEmpJkmEnabled(payrollParameters.bpjsKetenagakerjaan_jkm_enabled ?? true);
    setEmpJkmNominal(payrollParameters.bpjs_jkm_nominal ?? 7500);

    setEmpJpEnabled(payrollParameters.bpjsKetenagakerjaan_jp_enabled ?? true);
    setEmpJpNominal(payrollParameters.bpjs_jp_nominal ?? 7500);

    setEmpJkpEnabled(payrollParameters.bpjsKetenagakerjaan_jkp_enabled ?? false);
    setEmpJkpNominal(payrollParameters.bpjs_jkp_nominal ?? 0);
  };

  const handleAddManualComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompName.trim()) {
      alert('Nama komponen tidak boleh kosong!');
      return;
    }
    const newId = `comp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setCustomManualList(prev => [...prev, {
      id: newId,
      name: newCompName.trim(),
      type: newCompType,
      amount: newCompAmount
    }]);
    setNewCompName('');
    setNewCompAmount(0);
    setShowAddCompForm(false);
  };

  const handleRemoveManualComponent = (id: string) => {
    setCustomManualList(prev => prev.filter(c => c.id !== id));
  };

  const handleUpdateManualComponentAmount = (id: string, amount: number) => {
    setCustomManualList(prev => prev.map(c => c.id === id ? { ...c, amount } : c));
  };

  const handleUpdateManualComponentType = (id: string, type: 'tambahan' | 'potongan') => {
    setCustomManualList(prev => prev.map(c => c.id === id ? { ...c, type } : c));
  };

  const handleSaveEmployeePayroll = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) return;

    if (currentUser.role !== 'Admin' && currentUser.role !== 'Manajer' && currentUser.role !== 'Direktur') {
      alert('Akses Ditolak: Hanya Admin, Manajer, atau Direktur yang dapat mengubah pengaturan gaji!');
      return;
    }

    const updatedEmp: Employee = {
      ...selectedEmployee,
      tipeGajiPokok,
      gajiPokok: gajiPokokInput,
      tunjanganKehadiran: tunjanganKehadiranInput,
      tunjanganEkstra: tunjanganEkstraInput,
      tunjanganJabatan: tunjanganJabatanInput,
      tunjanganPrestasi: tunjanganPrestasiInput,
      tunjanganSkill: tunjanganSkillInput,
      tunjanganLain: tunjanganLainInput,
      potonganBpjsKetenagakerjaan: enableEmpBpjsKetap ? calculatedEmpKetapTotal : 0,
      potonganBpjsKesehatan: enableEmpBpjsKes ? empBpjsKesNominal : 0,
      customManualComponents: customManualList,
      customValues: {
        ...(selectedEmployee.customValues || {}),
        tunjanganSkill: tunjanganSkillInput,
        empJhtEnabled: empJhtEnabled ? 1 : 0,
        empJhtNominal,
        empJkkEnabled: empJkkEnabled ? 1 : 0,
        empJkkNominal,
        empJkmEnabled: empJkmEnabled ? 1 : 0,
        empJkmNominal,
        empJpEnabled: empJpEnabled ? 1 : 0,
        empJpNominal,
        empJkpEnabled: empJkpEnabled ? 1 : 0,
        empJkpNominal,
        ...customManualList.reduce((acc, curr) => ({ ...acc, [curr.id]: curr.amount }), {})
      }
    };

    updateEmployee(updatedEmp);
    setIsFormLocked(true); // Lock form after successful save!

    setSaveSuccessMsg(`Pengaturan Gaji untuk ${selectedEmployee.nama} berhasil disimpan!`);
    setTimeout(() => setSaveSuccessMsg(''), 4000);

    setSavedEmpDetails({
      nama: selectedEmployee.nama,
      nik: selectedEmployee.nik,
      jabatan: selectedEmployee.jabatan,
      gajiPokok: gajiPokokInput,
      tipeGajiPokok,
      totalStandardTunjangan,
      totalTambahanManual: totalManualTambahan,
      totalPenambahan: totalPenambahanGaji,
      totalBpjs: totalBpjsDeductions,
      totalPotonganManual: totalManualPotongan,
      totalAllPotongan,
      totalGajiBersih: totalGajiBersihCalculated
    });
    setIsEmpSuccessOpen(true);
  };

  const handleNextEmployee = () => {
    if (!selectedEmployee || filteredEmployees.length === 0) return;
    const currentIndex = filteredEmployees.findIndex(e => e.id === selectedEmployee.id);
    const nextIndex = (currentIndex + 1) % filteredEmployees.length;
    setSelectedEmpId(filteredEmployees[nextIndex].id);
  };

  const handlePrevEmployee = () => {
    if (!selectedEmployee || filteredEmployees.length === 0) return;
    const currentIndex = filteredEmployees.findIndex(e => e.id === selectedEmployee.id);
    const prevIndex = (currentIndex - 1 + filteredEmployees.length) % filteredEmployees.length;
    setSelectedEmpId(filteredEmployees[prevIndex].id);
  };

  // ==========================================
  // TAB 2: PENERAPAN MASSAL (BULK APPLY) STATE
  // ==========================================
  const [massTargetJabatan, setMassTargetJabatan] = useState('ALL');
  const [massTargetStatus, setMassTargetStatus] = useState('ALL');

  const [enableMassGajiPokok, setEnableMassGajiPokok] = useState(false);
  const [massTipeGajiPokok, setMassTipeGajiPokok] = useState<'Bulanan' | 'Harian' | 'Borongan'>('Bulanan');
  const [massGajiPokokNominal, setMassGajiPokokNominal] = useState<number>(4500000);

  const [enableMassInsentif, setEnableMassInsentif] = useState(false);
  const [massKehadiran, setMassKehadiran] = useState<number>(65000);
  const [massEkstra, setMassEkstra] = useState<number>(35000);

  const [enableMassBpjs, setEnableMassBpjs] = useState(false);
  const [massEnableBpjsKetap, setMassEnableBpjsKetap] = useState(true);
  const [massBpjsKetapNominal, setMassBpjsKetapNominal] = useState<number>(51000);
  const [massEnableBpjsKes, setMassEnableBpjsKes] = useState(true);
  const [massBpjsKesNominal, setMassBpjsKesNominal] = useState<number>(25500);

  // Custom Popups / Modals State
  const [isMassConfirmOpen, setIsMassConfirmOpen] = useState(false);
  const [isMassSuccessOpen, setIsMassSuccessOpen] = useState(false);
  const [isBpjsSuccessOpen, setIsBpjsSuccessOpen] = useState(false);
  const [isMassErrorOpen, setIsMassErrorOpen] = useState(false);
  const [massErrorMessage, setMassErrorMessage] = useState('');
  const [isBpjsErrorOpen, setIsBpjsErrorOpen] = useState(false);
  const [bpjsErrorMessage, setBpjsErrorMessage] = useState('');

  const massTargetEmployees = useMemo(() => {
    return employees.filter(e => {
      const matchJabatan = massTargetJabatan === 'ALL' || e.jabatan === massTargetJabatan;
      const matchStatus = massTargetStatus === 'ALL' || e.statusPekerjaan === massTargetStatus;
      return matchJabatan && matchStatus;
    });
  }, [employees, massTargetJabatan, massTargetStatus]);

  const handleApplyMassSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Manajer' && currentUser.role !== 'Direktur') {
      setMassErrorMessage('Akses Ditolak: Hanya Admin, Manajer, atau Direktur yang dapat melakukan penerapan massal!');
      setIsMassErrorOpen(true);
      return;
    }

    if (!enableMassGajiPokok && !enableMassInsentif && !enableMassBpjs) {
      setMassErrorMessage('Silakan pilih setidaknya satu modul yang ingin diterapkan secara massal!');
      setIsMassErrorOpen(true);
      return;
    }

    if (massTargetEmployees.length === 0) {
      setMassErrorMessage('Tidak ada karyawan yang cocok dengan kriteria filter target!');
      setIsMassErrorOpen(true);
      return;
    }

    // Open custom overlay modal for confirm
    setIsMassConfirmOpen(true);
  };

  const executeMassSettings = () => {
    setIsMassConfirmOpen(false);

    const updatedList = employees.map(emp => {
      const isTarget = (massTargetJabatan === 'ALL' || emp.jabatan === massTargetJabatan) &&
                       (massTargetStatus === 'ALL' || emp.statusPekerjaan === massTargetStatus);

      if (!isTarget) return emp;

      const copyEmp: Employee = { ...emp };

      if (enableMassGajiPokok) {
        copyEmp.tipeGajiPokok = massTipeGajiPokok;
        copyEmp.gajiPokok = massGajiPokokNominal;
      }

      if (enableMassInsentif) {
        copyEmp.tunjanganKehadiran = massKehadiran;
        copyEmp.tunjanganEkstra = massEkstra;
      }

      if (enableMassBpjs) {
        copyEmp.potonganBpjsKetenagakerjaan = massEnableBpjsKetap ? massBpjsKetapNominal : 0;
        copyEmp.potonganBpjsKesehatan = massEnableBpjsKes ? massBpjsKesNominal : 0;
      }

      return copyEmp;
    });

    updateEmployeesBulk(updatedList);
    setIsMassSuccessOpen(true);
  };

  // =========================================================================
  // TAB 3: MODUL BPJS KESEHATAN DAN KETENAGAKERJAAN STATE (MANUAL NOMINAL + CHECKLIST)
  // =========================================================================
  const [bpjsKetapEnable, setBpjsKetapEnable] = useState<boolean>(true);
  
  // Program Checklists
  const [jhtEnabled, setJhtEnabled] = useState<boolean>(true);
  const [jhtNominal, setJhtNominal] = useState<number>(30000);

  const [jkkEnabled, setJkkEnabled] = useState<boolean>(true);
  const [jkkNominal, setJkkNominal] = useState<number>(6000);

  const [jkmEnabled, setJkmEnabled] = useState<boolean>(true);
  const [jkmNominal, setJkmNominal] = useState<number>(7500);

  const [jpEnabled, setJpEnabled] = useState<boolean>(true);
  const [jpNominal, setJpNominal] = useState<number>(7500);

  const [jkpEnabled, setJkpEnabled] = useState<boolean>(false);
  const [jkpNominal, setJkpNominal] = useState<number>(0);

  // Computed Total BPJS Ketenagakerjaan Manual
  const totalBpjsKetapNominal = useMemo(() => {
    if (!bpjsKetapEnable) return 0;
    let total = 0;
    if (jhtEnabled) total += jhtNominal;
    if (jkkEnabled) total += jkkNominal;
    if (jkmEnabled) total += jkmNominal;
    if (jpEnabled) total += jpNominal;
    if (jkpEnabled) total += jkpNominal;
    return total;
  }, [bpjsKetapEnable, jhtEnabled, jhtNominal, jkkEnabled, jkkNominal, jkmEnabled, jkmNominal, jpEnabled, jpNominal, jkpEnabled, jkpNominal]);

  // BPJS Kesehatan State
  const [bpjsKesEnable, setBpjsKesEnable] = useState<boolean>(true);
  const [bpjsKesNominal, setBpjsKesNominal] = useState<number>(25500);

  // Sync state from payrollParameters on load
  useEffect(() => {
    setJhtEnabled(payrollParameters.bpjsKetenagakerjaan_jht_enabled ?? true);
    setJkkEnabled(payrollParameters.bpjsKetenagakerjaan_jkk_enabled ?? true);
    setJkmEnabled(payrollParameters.bpjsKetenagakerjaan_jkm_enabled ?? true);
    setJpEnabled(payrollParameters.bpjsKetenagakerjaan_jp_enabled ?? true);
    setJkpEnabled(payrollParameters.bpjsKetenagakerjaan_jkp_enabled ?? false);

    setBpjsKetapEnable(payrollParameters.bpjsKetenagakerjaan_enabled ?? true);
    setBpjsKesEnable(payrollParameters.bpjsKesehatan_enabled ?? true);

    // Prioritize individual manual nominals stored in the database
    if (payrollParameters.bpjs_jht_nominal !== undefined) {
      setJhtNominal(payrollParameters.bpjs_jht_nominal);
    } else if (payrollParameters.potonganBpjsKetenagakerjaan > 0) {
      setJhtNominal(Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.58));
    } else {
      setJhtNominal(30000);
    }

    if (payrollParameters.bpjs_jkk_nominal !== undefined) {
      setJkkNominal(payrollParameters.bpjs_jkk_nominal);
    } else if (payrollParameters.potonganBpjsKetenagakerjaan > 0) {
      setJkkNominal(Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.12));
    } else {
      setJkkNominal(6000);
    }

    if (payrollParameters.bpjs_jkm_nominal !== undefined) {
      setJkmNominal(payrollParameters.bpjs_jkm_nominal);
    } else if (payrollParameters.potonganBpjsKetenagakerjaan > 0) {
      setJkmNominal(Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.15));
    } else {
      setJkmNominal(7500);
    }

    if (payrollParameters.bpjs_jp_nominal !== undefined) {
      setJpNominal(payrollParameters.bpjs_jp_nominal);
    } else if (payrollParameters.potonganBpjsKetenagakerjaan > 0) {
      setJpNominal(Math.round(payrollParameters.potonganBpjsKetenagakerjaan * 0.15));
    } else {
      setJpNominal(7500);
    }

    if (payrollParameters.bpjs_jkp_nominal !== undefined) {
      setJkpNominal(payrollParameters.bpjs_jkp_nominal);
    } else {
      setJkpNominal(0);
    }

    if (payrollParameters.bpjs_kes_nominal !== undefined) {
      setBpjsKesNominal(payrollParameters.bpjs_kes_nominal);
    } else if (payrollParameters.potonganBpjsKesehatan !== undefined && payrollParameters.potonganBpjsKesehatan > 0) {
      setBpjsKesNominal(payrollParameters.potonganBpjsKesehatan);
    } else {
      setBpjsKesNominal(25500);
    }
  }, [payrollParameters]);

  // Auto-sync accumulated BPJS values from Tab 3 (Modul BPJS) to Tab 2 (Penerapan Massal)
  useEffect(() => {
    setMassBpjsKetapNominal(totalBpjsKetapNominal);
  }, [totalBpjsKetapNominal]);

  useEffect(() => {
    setMassBpjsKesNominal(bpjsKesEnable ? bpjsKesNominal : 0);
  }, [bpjsKesEnable, bpjsKesNominal]);

  const handleSaveBpjsParameters = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser.role !== 'Admin' && currentUser.role !== 'Direktur' && currentUser.role !== 'Manajer') {
      setBpjsErrorMessage('Akses Ditolak: Anda tidak memiliki akses untuk mengubah parameter BPJS!');
      setIsBpjsErrorOpen(true);
      return;
    }

    const updatedParams = {
      ...payrollParameters,
      potonganBpjsKetenagakerjaan: bpjsKetapEnable ? totalBpjsKetapNominal : 0,
      potonganBpjsKesehatan: bpjsKesEnable ? bpjsKesNominal : 0,
      bpjsKetenagakerjaan_enabled: bpjsKetapEnable,
      bpjsKesehatan_enabled: bpjsKesEnable,
      bpjs_kes_nominal: bpjsKesNominal,
      bpjsKetenagakerjaan_jht_enabled: jhtEnabled,
      bpjsKetenagakerjaan_jkk_enabled: jkkEnabled,
      bpjsKetenagakerjaan_jkm_enabled: jkmEnabled,
      bpjsKetenagakerjaan_jp_enabled: jpEnabled,
      bpjsKetenagakerjaan_jkp_enabled: jkpEnabled,
      bpjs_jht_nominal: jhtNominal,
      bpjs_jkk_nominal: jkkNominal,
      bpjs_jkm_nominal: jkmNominal,
      bpjs_jp_nominal: jpNominal,
      bpjs_jkp_nominal: jkpNominal,
    };

    updatePayrollParameters(updatedParams);
    setIsBpjsSuccessOpen(true);
  };

  return (
    <div className="space-y-4" id="payroll-config-view-root">
      
      {/* Header & View Navigation Tabs */}
      <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white uppercase flex items-center gap-2.5">
              <div className="p-2 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-xl">
                <Calculator className="w-6 h-6" />
              </div>
              Pengaturan Gaji Karyawan
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Atur struktur gaji pokok (Harian, Bulanan, Borongan), tunjangan default (Kehadiran & Ekstra), komponen manual, serta iuran BPJS Kesehatan & Ketenagakerjaan.
            </p>
          </div>
        </div>

        {/* Navigation Tabs Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/80">
          <button
            type="button"
            onClick={() => setActiveTab('per_karyawan')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'per_karyawan'
                ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/30'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Pengaturan Per Karyawan</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
              activeTab === 'per_karyawan' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
            }`}>
              {employees.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('penerapan_massal')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'penerapan_massal'
                ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/30'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Penerapan Massal Ke Semua Karyawan</span>
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              Bulk Tool
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('modul_bpjs')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'modul_bpjs'
                ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-500/30'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Modul BPJS Kesehatan & Ketenagakerjaan</span>
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: PENGATURAN GAJI PER KARYAWAN                                       */}
      {/* ========================================================================= */}
      {activeTab === 'per_karyawan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          
          {/* LEFT SIDEBAR: KARYAWAN SELECTION PANEL */}
          <div className="lg:col-span-4 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-3 h-fit">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2.5">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-500" />
                Pilih Nama Karyawan
              </h2>
              {searchTerm.trim() !== '' || jabatanFilter !== 'ALL' ? (
                <span className="text-[10px] font-mono font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                  {filteredEmployees.length} Ditemukan
                </span>
              ) : (
                <span className="text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full">
                  {employees.length} Total
                </span>
              )}
            </div>

            {/* Filter Controls */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari Nama / NIK Karyawan..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-8 pr-8 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 placeholder:text-slate-400 shadow-xs"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5 rounded-full cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={jabatanFilter}
                onChange={(e) => setJabatanFilter(e.target.value)}
                className="w-full p-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-xs"
              >
                <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Jabatan ({employees.length} Karyawan)</option>
                {uniqueJabatans.map(j => (
                  <option key={j} value={j} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{j}</option>
                ))}
              </select>
            </div>

            {/* Employee Selection List or Helper Prompt */}
            {searchTerm.trim() !== '' || jabatanFilter !== 'ALL' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1 pt-1">
                  <span>Hasil Pencarian:</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400">{filteredEmployees.length} Orang</span>
                </div>

                <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEmployees.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                      Tidak ada karyawan yang ditemukan sesuai kata kunci pencarian.
                    </div>
                  ) : (
                    filteredEmployees.map(emp => {
                      const isSelected = emp.id === selectedEmpId;
                      return (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => setSelectedEmpId(emp.id)}
                          className={`w-full text-left p-2.5 rounded-xl transition-all cursor-pointer flex items-center justify-between gap-3 ${
                            isSelected 
                              ? 'bg-emerald-500/10 border-2 border-emerald-500 text-slate-900 dark:text-white font-bold shadow-xs' 
                              : 'hover:bg-slate-50 dark:hover:bg-slate-700/50 border border-transparent text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 overflow-hidden">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs uppercase shrink-0 ${
                              isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                            }`}>
                              {emp.nama.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="overflow-hidden">
                              <p className="text-xs font-bold truncate leading-snug">{emp.nama}</p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">{emp.nik} • {emp.jabatan}</p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 block">
                              {formatRupiah(emp.gajiPokok)}
                            </span>
                            <span className="text-[9px] text-slate-400 capitalize block">
                              {emp.tipeGajiPokok || 'Bulanan'}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              /* When search input is empty & filter is ALL */
              <div className="space-y-3 pt-1">
                {selectedEmployee ? (
                  <div className="p-3.5 bg-emerald-500/5 dark:bg-emerald-950/30 rounded-2xl border border-emerald-500/20 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Karyawan Terpilih Saat Ini
                      </span>
                      <span className="text-[9px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full uppercase">
                        Aktif
                      </span>
                    </div>

                    <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800">
                      <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-black text-sm uppercase shrink-0">
                        {selectedEmployee.nama.substring(0, 2).toUpperCase()}
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-black text-slate-900 dark:text-white truncate">{selectedEmployee.nama}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                          NIK: {selectedEmployee.nik} • {selectedEmployee.jabatan}
                        </p>
                        <p className="text-[10px] font-mono font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">
                          Gaji Pokok: {formatRupiah(selectedEmployee.gajiPokok)} ({selectedEmployee.tipeGajiPokok || 'Bulanan'})
                        </p>
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed italic">
                      💡 Ketik nama atau NIK karyawan pada kolom pencarian di atas untuk memilih atau mengganti karyawan lain.
                    </p>
                  </div>
                ) : (
                  <div className="p-6 text-center space-y-2 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                    <Search className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      Pencarian Karyawan
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                      Ketik nama atau NIK karyawan pada kolom pencarian di atas untuk memunculkan daftar karyawan.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT CONTENT: SETTING PARAMETER GAJI UNTUK KARYAWAN TERPILIH */}
          <div className="lg:col-span-8 space-y-4">
            {selectedEmployee ? (
              <form onSubmit={handleSaveEmployeePayroll} className="space-y-4">
                
                {/* Active Employee Banner Header Card */}
                <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 rounded-2xl text-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-slate-700">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-400 font-black text-base uppercase shrink-0">
                      {selectedEmployee.nama.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-black tracking-tight">{selectedEmployee.nama}</h2>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/30 text-emerald-300 border border-emerald-500/40">
                          {selectedEmployee.statusPekerjaan}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 font-mono mt-0.5">
                        NIK: <span className="text-emerald-400 font-bold">{selectedEmployee.nik}</span> • Jabatan: <span className="text-white font-semibold">{selectedEmployee.jabatan}</span> • Masa Kerja: <span className="text-white font-semibold">{selectedEmployee.masaKerja || '-'}</span>
                      </p>
                    </div>
                  </div>

                  {/* Quick prev / next buttons */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handlePrevEmployee}
                      className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                      title="Karyawan Sebelumnya"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Sebelumnya</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNextEmployee}
                      className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                      title="Karyawan Selanjutnya"
                    >
                      <span className="hidden sm:inline">Selanjutnya</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Status Kunci / Lock Banner Status */}
                {isFormLocked ? (
                  <div className="p-3 bg-slate-800 text-white rounded-xl border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                          <span>Form Pengaturan Gaji Terkunci (Sudah Disimpan)</span>
                          <span className="px-2 py-0.2 text-[9px] bg-amber-500/20 text-amber-300 rounded font-mono uppercase">Read-Only</span>
                        </p>
                        <p className="text-[10px] text-slate-400">
                          Seluruh input field berada dalam mode terkunci. Klik tombol <b>"Edit Pengaturan Gaji"</b> jika ingin melakukan pengubahan.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsFormLocked(false)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold rounded-lg text-xs uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shrink-0 shadow-xs"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Pengaturan Gaji</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Unlock className="w-4 h-4 text-amber-600" />
                      <span>Mode Edit Aktif — Anda dapat mengubah nominal & parameter gaji di bawah ini.</span>
                    </div>
                    <span className="text-[10px] bg-amber-200/60 dark:bg-amber-900/50 px-2 py-0.5 rounded font-mono">Bisa Diedit</span>
                  </div>
                )}

                {saveSuccessMsg && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>{saveSuccessMsg}</span>
                  </div>
                )}

                {/* MODUL 1: PENGATURAN GAJI POKOK */}
                <div className="bg-white dark:bg-slate-800 p-4.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                      <DollarSign className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      1. Pengaturan Gaji Pokok
                    </h3>
                    <span className="text-[10px] font-mono text-slate-500">
                      Metode & Nominal Acuan
                    </span>
                  </div>

                  {/* Tipe / Jenis Gaji Pokok Selector */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 uppercase">
                      Jenis / Tipe Gaji Pokok *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { type: 'Bulanan', label: 'Bulanan', desc: 'Total Gaji Per Bulan' },
                        { type: 'Harian', label: 'Harian', desc: 'Nominal Gaji Per Hari' },
                        { type: 'Borongan', label: 'Borongan', desc: 'Nominal Borongan Per Pekerjaan' },
                      ].map(item => {
                        const isChecked = tipeGajiPokok === item.type;
                        return (
                          <button
                            key={item.type}
                            type="button"
                            disabled={isFormLocked}
                            onClick={() => setTipeGajiPokok(item.type as any)}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              isFormLocked ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'
                            } ${
                              isChecked
                                ? 'bg-emerald-500/10 border-2 border-emerald-500 text-slate-900 dark:text-white font-bold shadow-xs'
                                : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black">{item.label}</span>
                              {isChecked && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                            </div>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-normal mt-0.5 leading-tight">
                              {item.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Field Nominal Gaji Pokok Sesuai Jenis */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase">
                        {tipeGajiPokok === 'Bulanan' && 'Nominal Gaji Pokok Per Bulan (IDR) *'}
                        {tipeGajiPokok === 'Harian' && 'Nominal Gaji Pokok Per Hari (IDR) *'}
                        {tipeGajiPokok === 'Borongan' && 'Nominal Borongan Per Pekerjaan / Hasil (IDR) *'}
                      </label>

                      {tipeGajiPokok === 'Bulanan' && !isFormLocked && (
                        <button
                          type="button"
                          onClick={() => setGajiPokokInput(payrollParameters.umrNominal || 4500000)}
                          className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          + Set Sesuai UMR ({formatRupiah(payrollParameters.umrNominal || 4500000)})
                        </button>
                      )}
                    </div>

                    <CurrencyInput
                      value={gajiPokokInput}
                      onChange={(val) => setGajiPokokInput(val)}
                      disabled={isFormLocked}
                      className="w-full p-2.5 text-sm font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-80 disabled:bg-slate-100 dark:disabled:bg-slate-900/60"
                      showRupiahPreview={true}
                    />

                    {/* Estimasi Total Per Periode Hari Kerja Selama 1 Bulan (Live Total Netto) */}
                    <div className="p-3 bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl mt-2 space-y-2">
                      <div className="flex items-center justify-between text-xs font-black text-emerald-900 dark:text-emerald-300">
                        <span className="flex items-center gap-1.5">
                          <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          Estimasi Total Per Periode Hari Kerja Selama 1 Bulan:
                        </span>
                        <span className="font-mono text-base text-emerald-600 dark:text-emerald-400 font-black">
                          {formatRupiah(totalGajiBersihCalculated)}
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1 bg-white dark:bg-slate-900/80 p-2.5 rounded-lg border border-emerald-100 dark:border-emerald-900/60 font-mono">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500 dark:text-slate-400">
                            Gaji Pokok ({tipeGajiPokok}{tipeGajiPokok !== 'Bulanan' ? ' x 25 Hari' : ''}):
                          </span>
                          <span className="font-bold text-slate-900 dark:text-slate-100">{formatRupiah(baseGajiPokokBulanan)}</span>
                        </div>
                        <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400">
                          <span>(+) Total Tunjangan & Tambahan:</span>
                          <span className="font-bold">+ {formatRupiah(totalStandardTunjangan + totalManualTambahan)}</span>
                        </div>
                        <div className="flex justify-between items-center text-rose-600 dark:text-rose-400">
                          <span>(-) Total Potongan (BPJS & Manual):</span>
                          <span className="font-bold">- {formatRupiah(totalAllPotongan)}</span>
                        </div>
                        <div className="border-t border-slate-200 dark:border-slate-800 pt-1 flex justify-between items-center font-bold text-emerald-700 dark:text-emerald-300">
                          <span>(=) Estimasi Total Gaji Bersih (Netto):</span>
                          <span className="text-xs">{formatRupiah(totalGajiBersihCalculated)}</span>
                        </div>
                      </div>

                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed italic">
                        💡 Estimasi kalkulasi gaji pokok dalam 1 bulan ({formatRupiah(baseGajiPokokBulanan)}) ditambah tunjangan ({formatRupiah(totalStandardTunjangan + totalManualTambahan)}) dikurangi potongan ({formatRupiah(totalAllPotongan)}).
                      </p>
                    </div>
                  </div>
                </div>

                {/* MODUL 2: KOMPONEN GAJI TAMBAHAN (MELEKAT DEFAULT) */}
                <div className="bg-white dark:bg-slate-800 p-4.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                      <Zap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      2. Komponen Gaji Tambahan (Melekat Default)
                    </h3>
                    <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                      Standard Default
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Tunjangan Kehadiran Default 65.000,00 */}
                    <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 rounded-xl space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black text-emerald-800 dark:text-emerald-300 uppercase">
                          Tunjangan Kehadiran (Rp)
                        </label>
                        <span className="text-[10px] text-emerald-600 font-bold bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded border border-emerald-200">
                          Default 65.000,00
                        </span>
                      </div>
                      <CurrencyInput
                        value={tunjanganKehadiranInput}
                        onChange={(val) => setTunjanganKehadiranInput(val)}
                        disabled={isFormLocked}
                        className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-80 disabled:bg-slate-100 dark:disabled:bg-slate-900/60"
                        showRupiahPreview={true}
                      />
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Otomatis melekat secara default ke semua karyawan.
                      </p>
                    </div>

                    {/* Insentif Tambahan Default 35.000,00 */}
                    <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/60 rounded-xl space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-black text-emerald-800 dark:text-emerald-300 uppercase">
                          Insentif Tambahan (Rp)
                        </label>
                        <span className="text-[10px] text-emerald-600 font-bold bg-white dark:bg-slate-900 px-1.5 py-0.5 rounded border border-emerald-200">
                          Default 35.000,00
                        </span>
                      </div>
                      <CurrencyInput
                        value={tunjanganEkstraInput}
                        onChange={(val) => setTunjanganEkstraInput(val)}
                        disabled={isFormLocked}
                        className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-80 disabled:bg-slate-100 dark:disabled:bg-slate-900/60"
                        showRupiahPreview={true}
                      />
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Insentif ekstra tambahan bulanan yang melekat secara default ke semua karyawan.
                      </p>
                    </div>
                  </div>
                </div>

                {/* MODUL 3: KOMPONEN LAIN MANUAL & TUNJANGAN JABATAN */}
                <div className="bg-white dark:bg-slate-800 p-4.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <div>
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                        <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        3. Komponen Lain Manual & Tunjangan Jabatan
                      </h3>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        Pilih kategori Tunjangan/Tambahan Gaji (ditambahkan ke total) atau Potongan Gaji (dikurangi dari total).
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isFormLocked}
                      onClick={() => setShowAddCompForm(prev => !prev)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Komponen Manual</span>
                    </button>
                  </div>

                  {/* Standard Allowance Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                        Tunjangan Jabatan
                      </label>
                      <CurrencyInput
                        value={tunjanganJabatanInput}
                        onChange={(val) => setTunjanganJabatanInput(val)}
                        disabled={isFormLocked}
                        className="p-1.5 w-full text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                        Tunjangan Prestasi
                      </label>
                      <CurrencyInput
                        value={tunjanganPrestasiInput}
                        onChange={(val) => setTunjanganPrestasiInput(val)}
                        disabled={isFormLocked}
                        className="p-1.5 w-full text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                        Tunjangan Skill / Keahlian
                      </label>
                      <CurrencyInput
                        value={tunjanganSkillInput}
                        onChange={(val) => setTunjanganSkillInput(val)}
                        disabled={isFormLocked}
                        className="p-1.5 w-full text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                        Tunjangan Lainnya
                      </label>
                      <CurrencyInput
                        value={tunjanganLainInput}
                        onChange={(val) => setTunjanganLainInput(val)}
                        disabled={isFormLocked}
                        className="p-1.5 w-full text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                      />
                    </div>
                  </div>

                  {/* Form to add a new manual component */}
                  {showAddCompForm && !isFormLocked && (
                    <div className="p-3.5 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-xl space-y-2.5 animate-fadeIn shadow-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                          <Plus className="w-3.5 h-3.5 text-amber-600" />
                          Tambah Komponen Manual Baru
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddCompForm(false)}
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                            Nama Komponen
                          </label>
                          <input
                            type="text"
                            placeholder="Contoh: Tunjangan Transport / Makan / Potongan Koperasi"
                            value={newCompName}
                            onChange={(e) => setNewCompName(e.target.value)}
                            className="p-1.5 w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-medium"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                            Kategori Komponen *
                          </label>
                          <select
                            value={newCompType}
                            onChange={(e) => setNewCompType(e.target.value as any)}
                            className="p-1.5 w-full text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-bold"
                          >
                            <option value="tambahan">+ Tunjangan / Tambahan Gaji (Menambah Total)</option>
                            <option value="potongan">- Potongan Gaji (Mengurangi Total)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-600 dark:text-slate-400 mb-1">
                            Nominal (IDR)
                          </label>
                          <CurrencyInput
                            value={newCompAmount}
                            onChange={(val) => setNewCompAmount(val)}
                            className="p-1.5 w-full text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setShowAddCompForm(false)}
                          className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={handleAddManualComponent}
                          className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-extrabold cursor-pointer"
                        >
                          Simpan Komponen
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Manual Components List */}
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold uppercase text-slate-700 dark:text-slate-300">
                        Daftar Komponen Manual Karyawan Ini ({customManualList.length}):
                      </label>
                      <span className="text-[10px] text-slate-500 font-mono">
                        (Dapat diubah kategori: Tambahan / Potongan)
                      </span>
                    </div>

                    {customManualList.length === 0 ? (
                      <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                        Belum ada komponen manual kustom. Klik tombol <span className="font-bold text-emerald-600 dark:text-emerald-400">+ Tambah Komponen Manual</span> untuk menambah tunjangan/potongan khusus.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {customManualList.map(comp => (
                          <div
                            key={comp.id}
                            className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                              comp.type === 'tambahan'
                                ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                                : 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                            }`}
                          >
                            <div className="space-y-1 flex-1">
                              <div className="flex items-center gap-2">
                                <select
                                  value={comp.type}
                                  onChange={(e) => handleUpdateManualComponentType(comp.id, e.target.value as 'tambahan' | 'potongan')}
                                  disabled={isFormLocked}
                                  className={`p-1 text-[10px] font-bold rounded-lg border focus:outline-none cursor-pointer ${
                                    comp.type === 'tambahan'
                                      ? 'bg-emerald-100 dark:bg-emerald-900/80 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                                      : 'bg-rose-100 dark:bg-rose-900/80 border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200'
                                  }`}
                                >
                                  <option value="tambahan">+ Tunjangan / Tambahan Gaji</option>
                                  <option value="potongan">- Potongan Gaji</option>
                                </select>
                                <span className="text-xs font-black text-slate-900 dark:text-white">
                                  {comp.name}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                {comp.type === 'tambahan' ? 'Menambah Total Akhir Gaji (+)' : 'Mengurangi Total Akhir Gaji (-)'}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="w-36">
                                <CurrencyInput
                                  value={comp.amount}
                                  onChange={(val) => handleUpdateManualComponentAmount(comp.id, val)}
                                  disabled={isFormLocked}
                                  className="p-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveManualComponent(comp.id)}
                                disabled={isFormLocked}
                                className="px-2.5 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:text-white hover:bg-rose-600 dark:hover:bg-rose-600 border border-rose-200 dark:border-rose-800 rounded-lg transition-all cursor-pointer flex items-center gap-1 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                                title="Hapus Komponen Manual Ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </div>
                        ))}

                        {/* Rincian Subtotal Komponen Manual */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                          <div className="p-2.5 bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-xl flex items-center justify-between text-xs">
                            <span className="font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1">
                              <Plus className="w-3.5 h-3.5 text-emerald-600" />
                              Total Tambahan Manual:
                            </span>
                            <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">
                              {formatRupiah(totalManualTambahan)}
                            </span>
                          </div>
                          <div className="p-2.5 bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/80 rounded-xl flex items-center justify-between text-xs">
                            <span className="font-bold text-rose-900 dark:text-rose-300 flex items-center gap-1">
                              <MinusCircle className="w-3.5 h-3.5 text-rose-600" />
                              Total Potongan Manual:
                            </span>
                            <span className="font-mono font-black text-rose-600 dark:text-rose-400">
                              {formatRupiah(totalManualPotongan)}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* MODUL 4: POTONGAN BPJS KARYAWAN INI */}
                <div className="bg-white dark:bg-slate-800 p-4.5 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      4. Potongan BPJS Ketenagakerjaan & Kesehatan Karyawan Ini
                    </h3>
                    <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200">
                      Ceklist & Manual
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* BPJS Ketenagakerjaan */}
                    <div className={`p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3 ${
                      enableEmpBpjsKetap ? 'sm:col-span-2' : ''
                    }`}>
                      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-2">
                        <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enableEmpBpjsKetap}
                            disabled={isFormLocked}
                            onChange={(e) => setEnableEmpBpjsKetap(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                          />
                          <span>Potongan BPJS Ketenagakerjaan</span>
                        </label>
                        <div className="flex items-center gap-2">
                          {enableEmpBpjsKetap && !isFormLocked && (
                            <button
                              type="button"
                              onClick={handleResetEmpBpjsToGlobalDefaults}
                              className="text-[10px] text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 transition-all cursor-pointer"
                              title="Reset kategorial ke nilai default Sub-Modul BPJS"
                            >
                              Sync Sub-Modul BPJS
                            </button>
                          )}
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            enableEmpBpjsKetap ? 'bg-emerald-500/20 text-emerald-600' : 'bg-slate-200 text-slate-500'
                          }`}>
                            {enableEmpBpjsKetap ? 'Aktif' : 'Non-aktif'}
                          </span>
                        </div>
                      </div>

                      {enableEmpBpjsKetap && (
                        <div className="space-y-3 pt-1">
                          <div className="flex items-center justify-between">
                            <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                              <span>Ceklist Kategori Program BPJS Ketenagakerjaan (Tersinkron Sub-Modul BPJS):</span>
                            </p>
                            <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400">
                              Total: {formatRupiah(calculatedEmpKetapTotal)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                            {/* Program JHT */}
                            <div className={`p-2.5 rounded-xl border transition-all ${
                              empJhtEnabled 
                                ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                            }`}>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={empJhtEnabled}
                                    disabled={isFormLocked}
                                    onChange={(e) => setEmpJhtEnabled(e.target.checked)}
                                    className="w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                                  />
                                  <span>JHT (Hari Tua)</span>
                                </label>
                                <span className="text-[10px] text-slate-400 font-mono">2.0%</span>
                              </div>
                              {empJhtEnabled && (
                                <div className="space-y-0.5">
                                  <label className="block text-[9px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                                  <CurrencyInput
                                    value={empJhtNominal}
                                    onChange={(val) => setEmpJhtNominal(val)}
                                    disabled={isFormLocked}
                                    className="w-full p-1 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Program JKK */}
                            <div className={`p-2.5 rounded-xl border transition-all ${
                              empJkkEnabled 
                                ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                            }`}>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={empJkkEnabled}
                                    disabled={isFormLocked}
                                    onChange={(e) => setEmpJkkEnabled(e.target.checked)}
                                    className="w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                                  />
                                  <span>JKK (Kecelakaan Kerja)</span>
                                </label>
                                <span className="text-[10px] text-slate-400 font-mono">0.24%</span>
                              </div>
                              {empJkkEnabled && (
                                <div className="space-y-0.5">
                                  <label className="block text-[9px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                                  <CurrencyInput
                                    value={empJkkNominal}
                                    onChange={(val) => setEmpJkkNominal(val)}
                                    disabled={isFormLocked}
                                    className="w-full p-1 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Program JKM */}
                            <div className={`p-2.5 rounded-xl border transition-all ${
                              empJkmEnabled 
                                ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                            }`}>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={empJkmEnabled}
                                    disabled={isFormLocked}
                                    onChange={(e) => setEmpJkmEnabled(e.target.checked)}
                                    className="w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                                  />
                                  <span>JKM (Kematian)</span>
                                </label>
                                <span className="text-[10px] text-slate-400 font-mono">0.30%</span>
                              </div>
                              {empJkmEnabled && (
                                <div className="space-y-0.5">
                                  <label className="block text-[9px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                                  <CurrencyInput
                                    value={empJkmNominal}
                                    onChange={(val) => setEmpJkmNominal(val)}
                                    disabled={isFormLocked}
                                    className="w-full p-1 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Program JP */}
                            <div className={`p-2.5 rounded-xl border transition-all ${
                              empJpEnabled 
                                ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                            }`}>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={empJpEnabled}
                                    disabled={isFormLocked}
                                    onChange={(e) => setEmpJpEnabled(e.target.checked)}
                                    className="w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                                  />
                                  <span>JP (Jaminan Pensiun)</span>
                                </label>
                                <span className="text-[10px] text-slate-400 font-mono">1.0%</span>
                              </div>
                              {empJpEnabled && (
                                <div className="space-y-0.5">
                                  <label className="block text-[9px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                                  <CurrencyInput
                                    value={empJpNominal}
                                    onChange={(val) => setEmpJpNominal(val)}
                                    disabled={isFormLocked}
                                    className="w-full p-1 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                                  />
                                </div>
                              )}
                            </div>

                            {/* Program JKP */}
                            <div className={`p-2.5 rounded-xl border transition-all ${
                              empJkpEnabled 
                                ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                            }`}>
                              <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={empJkpEnabled}
                                    disabled={isFormLocked}
                                    onChange={(e) => setEmpJkpEnabled(e.target.checked)}
                                    className="w-3.5 h-3.5 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                                  />
                                  <span>JKP (Kehilangan Kerja)</span>
                                </label>
                                <span className="text-[10px] text-slate-400 font-mono">0.46%</span>
                              </div>
                              {empJkpEnabled && (
                                <div className="space-y-0.5">
                                  <label className="block text-[9px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                                  <CurrencyInput
                                    value={empJkpNominal}
                                    onChange={(val) => setEmpJkpNominal(val)}
                                    disabled={isFormLocked}
                                    className="w-full p-1 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                                  />
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="p-2.5 bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 rounded-xl flex items-center justify-between text-xs">
                            <span className="font-extrabold text-emerald-900 dark:text-emerald-300">
                              Total Akumulasi Potongan BPJS Ketenagakerjaan:
                            </span>
                            <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 text-sm">
                              {formatRupiah(calculatedEmpKetapTotal)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* BPJS Kesehatan */}
                    <div className="p-3 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={enableEmpBpjsKes}
                            disabled={isFormLocked}
                            onChange={(e) => setEnableEmpBpjsKes(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer disabled:opacity-50"
                          />
                          <span>Potongan BPJS Kesehatan</span>
                        </label>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          enableEmpBpjsKes ? 'bg-emerald-500/20 text-emerald-600' : 'bg-slate-200 text-slate-500'
                        }`}>
                          {enableEmpBpjsKes ? 'Aktif' : 'Non-aktif'}
                        </span>
                      </div>

                      {enableEmpBpjsKes && (
                        <div className="space-y-1 pt-1">
                          <label className="block text-[10px] font-bold uppercase text-slate-500">
                            Nominal Potongan Manual (Rp)
                          </label>
                          <CurrencyInput
                            value={empBpjsKesNominal}
                            onChange={(val) => setEmpBpjsKesNominal(val)}
                            disabled={isFormLocked}
                            className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white disabled:opacity-80"
                            showRupiahPreview={true}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Submit Action Footer */}
                <div className="flex items-center justify-between gap-3 pt-2">
                  <div>
                    {isFormLocked ? (
                      <button
                        type="button"
                        onClick={() => setIsFormLocked(false)}
                        className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-900 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 shadow-xs transition-all cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>Buka Kunci (Edit Pengaturan Gaji)</span>
                      </button>
                    ) : (
                      <span className="text-xs text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Field aktif (siap disimpan & dikunci)</span>
                      </span>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isFormLocked}
                    className={`px-6 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-xs transition-all ${
                      isFormLocked
                        ? 'bg-slate-300 dark:bg-slate-800 text-slate-500 dark:text-slate-600 cursor-not-allowed border border-slate-200 dark:border-slate-700'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-md'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{isFormLocked ? 'Gaji Sudah Terkunci (Read-Only)' : `Simpan Pengaturan Gaji ${selectedEmployee.nama}`}</span>
                  </button>
                </div>

              </form>
            ) : (
              <div className="p-10 text-center bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-400 text-xs">
                Silakan pilih nama karyawan di sebelah kiri untuk mengatur parameter gaji.
              </div>
            )}
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PENERAPAN MASSAL KE SEMUA KARYAWAN                                 */}
      {/* ========================================================================= */}
      {activeTab === 'penerapan_massal' && (
        <form onSubmit={handleApplyMassSettings} className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-5">
          <div className="border-b border-slate-100 dark:border-slate-700 pb-3">
            <h2 className="text-base font-black text-slate-900 dark:text-white uppercase flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Penerapan Massal Pengaturan Gaji Karyawan
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Terapkan tipe gaji pokok, tunjangan default, dan potongan BPJS secara sekaligus ke banyak karyawan berdasarkan filter jabatan / status pekerjaan.
            </p>
          </div>

          {/* Filter Target Karyawan */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
            <h3 className="text-xs font-black uppercase text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>Target Karyawan Yang Diubah:</span>
              <span className="font-mono text-emerald-600 font-extrabold">
                {massTargetEmployees.length} Orang Terpilih
              </span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Filter Jabatan Target:
                </label>
                <select
                  value={massTargetJabatan}
                  onChange={(e) => setMassTargetJabatan(e.target.value)}
                  className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white shadow-xs cursor-pointer"
                >
                  <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Jabatan ({employees.length} Orang)</option>
                  {uniqueJabatans.map(j => (
                    <option key={j} value={j} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">{j}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Filter Status Pekerjaan Target:
                </label>
                <select
                  value={massTargetStatus}
                  onChange={(e) => setMassTargetStatus(e.target.value)}
                  className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-bold text-slate-900 dark:text-white shadow-xs cursor-pointer"
                >
                  <option value="ALL" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Semua Status Pekerjaan</option>
                  <option value="Karyawan Tetap" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Karyawan Tetap</option>
                  <option value="Kontrak" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Kontrak</option>
                  <option value="Harian" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Harian</option>
                  <option value="Outsourcing" className="text-slate-900 bg-white dark:text-white dark:bg-slate-800">Outsourcing</option>
                </select>
              </div>
            </div>
          </div>

          {/* Modul Checkbox Selection for Mass Update */}
          <div className="space-y-4">
            
            {/* Mass Modul 1: Tipe & Gaji Pokok */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableMassGajiPokok}
                  onChange={(e) => setEnableMassGajiPokok(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                />
                <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                  1. Terpenerapan Massal: Tipe & Gaji Pokok
                </span>
              </label>

              {enableMassGajiPokok && (
                <div className="pl-6 space-y-3 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Pilih Tipe Gaji Pokok:
                      </label>
                      <select
                        value={massTipeGajiPokok}
                        onChange={(e) => setMassTipeGajiPokok(e.target.value as any)}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-slate-900 dark:text-white"
                      >
                        <option value="Bulanan">Bulanan (Nominal Tetap Per Bulan)</option>
                        <option value="Harian">Harian (Nominal Per Hari x Presensi)</option>
                        <option value="Borongan">Borongan (Nominal Per Target Borongan)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                        Nominal Gaji Pokok Massal (IDR):
                      </label>
                      <CurrencyInput
                        value={massGajiPokokNominal}
                        onChange={(val) => setMassGajiPokokNominal(val)}
                        className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white"
                        showRupiahPreview={true}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Mass Modul 2: Insentif Kehadiran & Extra Default */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableMassInsentif}
                  onChange={(e) => setEnableMassInsentif(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                />
                <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                  2. Penerapan Massal: Tunjangan Kehadiran (65.000) & Insentif Tambahan (35.000)
                </span>
              </label>

              {enableMassInsentif && (
                <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Tunjangan Kehadiran Default (IDR):
                    </label>
                    <CurrencyInput
                      value={massKehadiran}
                      onChange={(val) => setMassKehadiran(val)}
                      className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white"
                      showRupiahPreview={true}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                      Insentif Tambahan Default (IDR):
                    </label>
                    <CurrencyInput
                      value={massEkstra}
                      onChange={(val) => setMassEkstra(val)}
                      className="w-full p-2 text-xs font-mono font-bold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white"
                      showRupiahPreview={true}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Mass Modul 3: BPJS Massal */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableMassBpjs}
                  onChange={(e) => setEnableMassBpjs(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                />
                <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                  3. Penerapan Massal: Potongan BPJS Kesehatan & Ketenagakerjaan
                </span>
              </label>

              {enableMassBpjs && (
                <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="p-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={massEnableBpjsKetap}
                        onChange={(e) => setMassEnableBpjsKetap(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 rounded"
                      />
                      <span>Potongan BPJS Ketenagakerjaan</span>
                    </label>
                    {massEnableBpjsKetap && (
                      <CurrencyInput
                        value={massBpjsKetapNominal}
                        onChange={(val) => setMassBpjsKetapNominal(val)}
                        className="w-full p-2 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    )}
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={massEnableBpjsKes}
                        onChange={(e) => setMassEnableBpjsKes(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 rounded"
                      />
                      <span>Potongan BPJS Kesehatan</span>
                    </label>
                    {massEnableBpjsKes && (
                      <CurrencyInput
                        value={massBpjsKesNominal}
                        onChange={(val) => setMassBpjsKesNominal(val)}
                        className="w-full p-2 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

          </div>

          <div className="flex justify-end pt-3">
            <button
              type="submit"
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-xs transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Terapkan Pengaturan Ke {massTargetEmployees.length} Karyawan</span>
            </button>
          </div>
        </form>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: MODUL BPJS KESEHATAN DAN KETENAGAKERJAAN                           */}
      {/* ========================================================================= */}
      {activeTab === 'modul_bpjs' && (
        <form onSubmit={handleSaveBpjsParameters} className="space-y-4">
          
          <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-700 pb-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white uppercase flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  Modul BPJS Kesehatan dan Ketenagakerjaan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pengaturan komponen potongan iuran BPJS dengan field diisi nominal uang secara manual dilengkapi ceklist program aktif.
                </p>
              </div>
            </div>

            {/* CARD 1: BPJS KETENAGAKERJAAN */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500/10 text-emerald-600 rounded-xl">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black uppercase text-slate-900 dark:text-white">
                      1. BPJS Ketenagakerjaan (Iuran / Potongan Manual)
                    </h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Ceklist program yang aktif dan isi nominal rupiah potongan secara manual.
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <input
                    type="checkbox"
                    checked={bpjsKetapEnable}
                    onChange={(e) => setBpjsKetapEnable(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Status Potongan Aktif
                  </span>
                </label>
              </div>

              {bpjsKetapEnable && (
                <div className="space-y-3">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Ceklist Program BPJS Ketenagakerjaan & Nominal Potongan Uang (Rp):
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    
                    {/* Program JHT */}
                    <div className={`p-3 rounded-xl border transition-all ${
                      jhtEnabled 
                        ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                        : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jhtEnabled}
                            onChange={(e) => setJhtEnabled(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                          />
                          <span>JHT (Jaminan Hari Tua)</span>
                        </label>
                        <span className="text-[10px] text-slate-400 font-mono">2.0% Default</span>
                      </div>
                      {jhtEnabled && (
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                          <CurrencyInput
                            value={jhtNominal}
                            onChange={(val) => setJhtNominal(val)}
                            className="w-full p-1.5 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                          />
                        </div>
                      )}
                    </div>

                    {/* Program JKK */}
                    <div className={`p-3 rounded-xl border transition-all ${
                      jkkEnabled 
                        ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                        : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jkkEnabled}
                            onChange={(e) => setJkkEnabled(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                          />
                          <span>JKK (Jecelakaan Kerja)</span>
                        </label>
                        <span className="text-[10px] text-slate-400 font-mono">0.24% Default</span>
                      </div>
                      {jkkEnabled && (
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                          <CurrencyInput
                            value={jkkNominal}
                            onChange={(val) => setJkkNominal(val)}
                            className="w-full p-1.5 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                          />
                        </div>
                      )}
                    </div>

                    {/* Program JKM */}
                    <div className={`p-3 rounded-xl border transition-all ${
                      jkmEnabled 
                        ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                        : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jkmEnabled}
                            onChange={(e) => setJkmEnabled(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                          />
                          <span>JKM (Jaminan Kematian)</span>
                        </label>
                        <span className="text-[10px] text-slate-400 font-mono">0.30% Default</span>
                      </div>
                      {jkmEnabled && (
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                          <CurrencyInput
                            value={jkmNominal}
                            onChange={(val) => setJkmNominal(val)}
                            className="w-full p-1.5 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                          />
                        </div>
                      )}
                    </div>

                    {/* Program JP */}
                    <div className={`p-3 rounded-xl border transition-all ${
                      jpEnabled 
                        ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                        : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jpEnabled}
                            onChange={(e) => setJpEnabled(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                          />
                          <span>JP (Jaminan Pensiun)</span>
                        </label>
                        <span className="text-[10px] text-slate-400 font-mono">1.0% Default</span>
                      </div>
                      {jpEnabled && (
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                          <CurrencyInput
                            value={jpNominal}
                            onChange={(val) => setJpNominal(val)}
                            className="w-full p-1.5 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                          />
                        </div>
                      )}
                    </div>

                    {/* Program JKP */}
                    <div className={`p-3 rounded-xl border transition-all ${
                      jkpEnabled 
                        ? 'bg-white dark:bg-slate-950 border-emerald-500/50 shadow-2xs' 
                        : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 opacity-60'
                    }`}>
                      <div className="flex items-center justify-between mb-2">
                        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={jkpEnabled}
                            onChange={(e) => setJkpEnabled(e.target.checked)}
                            className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                          />
                          <span>JKP (Kehilangan Pekerjaan)</span>
                        </label>
                        <span className="text-[10px] text-slate-400 font-mono">0.46% Default</span>
                      </div>
                      {jkpEnabled && (
                        <div className="space-y-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">Nominal Rp Manual:</label>
                          <CurrencyInput
                            value={jkpNominal}
                            onChange={(val) => setJkpNominal(val)}
                            className="w-full p-1.5 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                          />
                        </div>
                      )}
                    </div>

                  </div>

                  {/* Total Potongan BPJS Ketenagakerjaan */}
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-xl flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                      Total Potongan BPJS Ketenagakerjaan (Nominal Hasil Ceklist):
                    </span>
                    <span className="text-sm font-mono font-black text-emerald-600 dark:text-emerald-400">
                      {formatRupiah(totalBpjsKetapNominal)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* CARD 2: BPJS KESEHATAN */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-emerald-500/10 text-emerald-600 rounded-xl">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black uppercase text-slate-900 dark:text-white">
                      2. BPJS Kesehatan (Iuran / Potongan Manual)
                    </h3>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Nominal iuran potongan BPJS Kesehatan karyawan diisi uang secara manual.
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
                  <input
                    type="checkbox"
                    checked={bpjsKesEnable}
                    onChange={(e) => setBpjsKesEnable(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Status Potongan Aktif
                  </span>
                </label>
              </div>

              {bpjsKesEnable && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Nominal Potongan BPJS Kesehatan Manual (Rp) *
                    </label>
                    <CurrencyInput
                      value={bpjsKesNominal}
                      onChange={(val) => setBpjsKesNominal(val)}
                      className="w-full p-2.5 text-xs font-mono font-bold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white"
                      showRupiahPreview={true}
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Nominal potongan standar BPJS Kesehatan per bulan (Contoh: Rp 25.500 / Rp 45.000).
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shadow-xs transition-all cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Simpan Parameter BPJS Kesehatan & Ketenagakerjaan</span>
              </button>
            </div>

          </div>

        </form>
      )}

      {/* ========================================================================= */}
      {/* CUSTOM POPUPS / MODALS FOR SECURE IFRAME OPERATIONS                       */}
      {/* ========================================================================= */}

      {/* 1. CONFIRMATION MODAL - MASS APPLY */}
      {isMassConfirmOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-lg w-full overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3 text-amber-600">
                <div className="p-2.5 bg-amber-500/10 rounded-2xl">
                  <Layers className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white">
                    Konfirmasi Penerapan Massal
                  </h3>
                  <p className="text-xs text-slate-500">
                    Harap tinjau kembali perubahan yang akan diterapkan ke karyawan.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-900/50 rounded-2xl space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <div className="grid grid-cols-2 gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="font-bold text-slate-500">Jumlah Target:</span>
                    <p className="font-mono font-extrabold text-emerald-600">{massTargetEmployees.length} Orang Karyawan</p>
                  </div>
                  <div>
                    <span className="font-bold text-slate-500">Jabatan & Status:</span>
                    <p className="font-extrabold text-slate-800 dark:text-slate-200">
                      {massTargetJabatan === 'ALL' ? 'Semua Jabatan' : massTargetJabatan} | {massTargetStatus === 'ALL' ? 'Semua Status' : massTargetStatus}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <span className="font-bold text-slate-500 block mb-1">Rincian Perubahan:</span>
                  {enableMassGajiPokok && (
                    <div className="flex items-center justify-between text-[11px] bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <span>Tipe & Gaji Pokok:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{massTipeGajiPokok} ({formatRupiah(massGajiPokokNominal)})</span>
                    </div>
                  )}
                  {enableMassInsentif && (
                    <div className="flex flex-col gap-1 bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-[11px]">
                        <span>Tunjangan Kehadiran:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{formatRupiah(massKehadiran)}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span>Insentif Tambahan:</span>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">{formatRupiah(massEkstra)}</span>
                      </div>
                    </div>
                  )}
                  {enableMassBpjs && (
                    <div className="flex flex-col gap-1 bg-white dark:bg-slate-950 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between text-[11px]">
                        <span>BPJS Ketenagakerjaan:</span>
                        <span className="font-mono font-bold text-emerald-600">{massEnableBpjsKetap ? formatRupiah(massBpjsKetapNominal) : 'Non-aktif (Rp 0)'}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span>BPJS Kesehatan:</span>
                        <span className="font-mono font-bold text-emerald-600">{massEnableBpjsKes ? formatRupiah(massBpjsKesNominal) : 'Non-aktif (Rp 0)'}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="text-xs text-red-600 bg-red-500/5 p-3 rounded-xl border border-red-500/10 font-medium">
                Peringatan: Tindakan ini akan langsung mengubah pengaturan gaji seluruh {massTargetEmployees.length} karyawan target secara permanen.
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900 px-6 py-4 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsMassConfirmOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={executeMassSettings}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Ya, Terapkan Sekarang</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. SUCCESS POPUP - SAVE INDIVIDUAL EMPLOYEE PAYROLL */}
      {isEmpSuccessOpen && savedEmpDetails && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-200 p-6 text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center">
              <CheckCircle2 className="w-9 h-9 text-emerald-500 animate-bounce" />
            </div>
            
            <div className="space-y-1">
              <h3 className="text-base font-black uppercase tracking-wide text-slate-900 dark:text-white">
                Berhasil Simpan Pengaturan Gaji!
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Rincian komponen gaji karyawan telah berhasil diperbarui dan tersimpan di database.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-left space-y-2 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2">
                <span className="font-bold text-slate-500">Nama Karyawan</span>
                <span className="font-black text-slate-900 dark:text-white">{savedEmpDetails.nama}</span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2">
                <span className="font-bold text-slate-500">NIK & Jabatan</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300 font-mono">
                  {savedEmpDetails.nik} • {savedEmpDetails.jabatan}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2">
                <span className="font-bold text-slate-500">Gaji Pokok ({savedEmpDetails.tipeGajiPokok})</span>
                <span className="font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(savedEmpDetails.gajiPokok)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2">
                <span className="font-bold text-slate-500">Total Penambahan Gaji</span>
                <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                  + {formatRupiah(savedEmpDetails.totalPenambahan)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2">
                <span className="font-bold text-slate-500">Total Potongan (BPJS + Manual)</span>
                <span className="font-bold font-mono text-rose-600 dark:text-rose-400">
                  - {formatRupiah(savedEmpDetails.totalAllPotongan)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 font-black text-xs">
                <span className="text-slate-900 dark:text-white">Estimasi Gaji Bersih (Netto)</span>
                <span className="font-mono text-sm text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(savedEmpDetails.totalGajiBersih)}
                </span>
              </div>
            </div>

            <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2 text-left">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Form telah terkunci otomatis (Read-Only). Klik tombol "Edit" pada form jika ingin membuka kembali.</span>
            </div>

            <button
              type="button"
              onClick={() => setIsEmpSuccessOpen(false)}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer"
            >
              Selesai & Tutup
            </button>
          </div>
        </div>
      )}

      {/* 2. SUCCESS POPUP - MASS APPLY */}
      {isMassSuccessOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-sm w-full overflow-hidden animate-in fade-in zoom-in duration-200 p-6 text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center">
              <ShieldCheck className="w-8 h-8 animate-bounce" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white">Penerapan Massal Berhasil!</h3>
              <p className="text-xs text-slate-500">
                Pengaturan penggajian telah sukses diterapkan secara massal ke {massTargetEmployees.length} karyawan terpilih.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsMassSuccessOpen(false)}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs uppercase cursor-pointer"
            >
              Selesai & Tutup
            </button>
          </div>
        </div>
      )}

      {/* 3. SUCCESS POPUP - BPJS SAVE */}
      {isBpjsSuccessOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl max-w-sm w-full overflow-hidden animate-in fade-in zoom-in duration-200 p-6 text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center">
              <ShieldCheck className="w-8 h-8 animate-bounce" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black uppercase text-slate-900 dark:text-white">Parameter BPJS Tersimpan!</h3>
              <p className="text-xs text-slate-500">
                Rincian nominal dan ceklist program aktif BPJS Kesehatan & Ketenagakerjaan berhasil disimpan di database.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsBpjsSuccessOpen(false)}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs uppercase cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      )}

      {/* 4. ERROR POPUP */}
      {(isMassErrorOpen || isBpjsErrorOpen) && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-red-200 dark:border-red-900/50 shadow-2xl max-w-sm w-full overflow-hidden animate-in fade-in zoom-in duration-200 p-6 text-center space-y-4">
            <div className="mx-auto w-16 h-16 bg-red-500/10 text-red-600 rounded-full flex items-center justify-center">
              <span className="text-2xl font-black">!</span>
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-black uppercase text-red-600">Terjadi Kesalahan / Akses Ditolak</h3>
              <p className="text-xs text-slate-500">
                {isMassErrorOpen ? massErrorMessage : bpjsErrorMessage}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsMassErrorOpen(false);
                setIsBpjsErrorOpen(false);
              }}
              className="w-full py-2.5 bg-slate-600 hover:bg-slate-700 text-white font-extrabold rounded-xl text-xs uppercase cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
