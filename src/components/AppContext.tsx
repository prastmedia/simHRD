import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Employee, AttendanceRecord, AttendanceStatus, PayrollPeriod, UserAccount, UserRole, CompanyProfile, PayrollParameters, CustomHoliday, OvertimeRecord, LeaveCategory, LeaveRecord, WorkScheduleConfig, normalizeWorkSchedule, MutationRecord, PrestasiRecord, PelanggaranSpRecord, JenisPotonganItem, EmployeePeriodDeduction, PotonganKaryawanDetail, BiometricAuditLog } from '../types';
import ConfirmDeleteModal, { ConfirmDeleteOptions } from './ConfirmDeleteModal';
import { initialUsers, LEGACY_DEMO_SIGNATURES } from '../mockData';
import {
  OfflineAttendanceTransaction,
  getAllQueuedTransactions,
  enqueueOfflineAttendance,
  createSignedOfflineTransaction,
  syncPendingOfflineQueue,
  clearOfflineQueueForTesting
} from '../lib/biometric/offlineQueue';
import {
  handleFirestoreError,
  OperationType,
  getAppCollection,
  getAppDoc,
  APP_ID,
  FIREBASE_DB_INFO,
  testFirestoreConnection,
  generateUniqueDocId
} from '../firebase';
import { getDocs, setDoc as firestoreSetDoc, deleteDoc, onSnapshot, notifyAuthChanged } from '../lib/hrdDataClient';

const cleanUndefined = (obj: any): any => {
  if (obj === null || obj === undefined) {
    return null;
  }
  if (obj instanceof Date) {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(item => cleanUndefined(item));
  }
  if (typeof obj === 'object') {
    if (obj.constructor && obj.constructor !== Object && obj.constructor.name !== 'Object') {
      return obj;
    }
    const cleaned: any = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const val = obj[key];
        if (val !== undefined) {
          cleaned[key] = cleanUndefined(val);
        }
      }
    }
    return cleaned;
  }
  return obj;
};

const setDoc = (ref: any, data: any, options?: any) => {
  return firestoreSetDoc(ref, cleanUndefined(data), options);
};

interface AppContextProps {
  currentUser: UserAccount;
  employees: Employee[];
  attendance: AttendanceRecord[];
  periods: PayrollPeriod[];
  currentPeriod: PayrollPeriod;
  activeTab: string;
  darkMode: boolean;
  selectedPayrollEmpId: string | null;
  manajemenSubTab: 'dashboard' | 'data_induk' | 'rekap_slip' | 'thr' | 'pengaturan_gaji';
  setManajemenSubTab: (subTab: 'dashboard' | 'data_induk' | 'rekap_slip' | 'thr' | 'pengaturan_gaji') => void;
  navigateToPayrollConfig: (empId?: string) => void;
  setCurrentUser: (user: UserAccount) => void;
  setTab: (tab: string) => void;
  setActiveTab: (tab: string) => void;
  toggleDarkMode: () => void;
  
  // Master Lookups (Departemen / Divisi, Jabatan, Grup)
  departments: string[];
  addDepartment: (dept: string) => void;
  updateDepartment: (oldDept: string, newDept: string) => void;
  deleteDepartment: (dept: string) => void;
  deleteDepartmentsBulk: (deptsToDelete: string[]) => void;

  jabatans: string[];
  addJabatan: (jab: string) => void;
  updateJabatan: (oldJab: string, newJab: string) => void;
  deleteJabatan: (jab: string) => void;
  deleteJabatansBulk: (jabsToDelete: string[]) => void;

  groups: string[];
  addGroup: (group: string) => void;
  updateGroup: (oldGroup: string, newGroup: string) => void;
  deleteGroup: (group: string) => void;
  deleteGroupsBulk: (groupsToDelete: string[]) => void;
  
  // Auth state & actions
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  
  // User Management
  users: UserAccount[];
  addUser: (user: Omit<UserAccount, 'id'>) => void;
  updateUser: (user: UserAccount) => void;
  deleteUser: (id: string) => void;
  deleteUsersBulk: (ids: string[]) => void;
  
  // Company Profile Setting
  companyProfile: CompanyProfile;
  updateCompanyProfile: (profile: CompanyProfile) => void;

  // Work Schedule Setting
  workSchedule: WorkScheduleConfig;
  updateWorkSchedule: (schedule: WorkScheduleConfig) => void;

  // Payroll Parameters (Manually Adjustable)
  payrollParameters: PayrollParameters;
  updatePayrollParameters: (params: PayrollParameters) => void;

  // Direksi Payroll Secret Password
  direksiPassword: string;
  updateDireksiPassword: (newPassword: string) => void;
  
  // Employee CRUD
  addEmployee: (emp: Omit<Employee, 'id'>) => void;
  updateEmployee: (emp: Employee) => void;
  updateEmployeesBulk: (employees: Employee[]) => void;
  bulkImportEmployees: (importedEmployees: Omit<Employee, 'id'>[], overwriteDuplicates: boolean) => void;
  deleteEmployee: (id: string) => void;
  
  // Attendance CRUD
  addAttendanceRecord: (rec: Omit<AttendanceRecord, 'id'>) => void;
  updateAttendanceRecord: (rec: AttendanceRecord) => void;
  deleteAttendanceRecord: (id: string) => void;
  bulkImportAttendance: (importedList: Omit<AttendanceRecord, 'id'>[], overwriteDuplicates: boolean) => void;
  
  // Custom Actions
  tarikDataFingerprint: () => Promise<void>;
  resetAllData: () => Promise<void>;
  cleanLegacyDemoData: () => Promise<{ deletedCount: number }>;
  dbConnectionStatus: 'checking' | 'connected' | 'offline';
  backupData: () => string;
  restoreData: (jsonStr: string) => boolean;
  speakText: (text: string) => void;

  // Indonesian Custom Holidays
  holidays: CustomHoliday[];
  addHoliday: (holiday: CustomHoliday) => void;
  deleteHoliday: (id: string) => void;

  // Overtime / Lembur CRUD
  overtimeRecords: OvertimeRecord[];
  addOvertimeRecord: (rec: Omit<OvertimeRecord, 'id'>) => void;
  updateOvertimeRecord: (rec: OvertimeRecord) => void;
  deleteOvertimeRecord: (id: string) => void;

  // Leave / Cuti Categories CRUD
  leaveCategories: LeaveCategory[];
  addLeaveCategory: (cat: Omit<LeaveCategory, 'id'>) => void;
  updateLeaveCategory: (cat: LeaveCategory) => void;
  deleteLeaveCategory: (id: string) => void;

  // Leave / Cuti Records CRUD
  leaveRecords: LeaveRecord[];
  addLeaveRecord: (rec: Omit<LeaveRecord, 'id'>) => void;
  updateLeaveRecord: (rec: LeaveRecord) => void;
  deleteLeaveRecord: (id: string) => void;

  // Mutation & Contract & Resign Management
  mutations: MutationRecord[];
  addMutationRecord: (rec: Omit<MutationRecord, 'id' | 'createdAt'>) => void;
  deleteMutationRecord: (id: string) => void;
  perpanjangKontrak: (employeeId: string, params: { mulaiBaru: string; akhirBaru: string; durasiBaru: string; nomorSk?: string; alasan?: string; keterangan?: string }) => void;
  angkatKaryawanTetap: (employeeId: string, params: { tanggalEfektif: string; nomorSk?: string; alasan?: string; keterangan?: string; penyesuaianGaji?: number }) => void;
  prosesResignKaryawan: (employeeId: string, params: { tanggalResign: string; alasanResign: string; nomorSk?: string; keteranganResign?: string; clearanceStatus?: { asetDiserahkan: boolean; idCardDikembalikan: boolean; pekerjaanDiserahterimakan: boolean; clearanceKeuangan: boolean } }) => void;
  reaktivasiKaryawan: (employeeId: string, params: { tanggalEfektif: string; statusBaru?: string; nomorSk?: string; keterangan?: string }) => void;
  prosesMutasiInternal: (employeeId: string, params: { newJabatan?: string; newDepartemen?: string; newGrup?: string; tanggalEfektif: string; nomorSk?: string; alasan?: string; keterangan?: string }) => void;

  // Prestasi & Penghargaan Karyawan CRUD
  prestasiRecords: PrestasiRecord[];
  addPrestasiRecord: (rec: Omit<PrestasiRecord, 'id' | 'createdAt'>) => void;
  updatePrestasiRecord: (rec: PrestasiRecord) => void;
  deletePrestasiRecord: (id: string) => void;

  // Pelanggaran & Surat Peringatan (SP1, SP2, SP3) CRUD
  pelanggaranSpRecords: PelanggaranSpRecord[];
  addPelanggaranSpRecord: (rec: Omit<PelanggaranSpRecord, 'id' | 'createdAt'>) => void;
  updatePelanggaranSpRecord: (rec: PelanggaranSpRecord) => void;
  deletePelanggaranSpRecord: (id: string) => void;
  batalkanSpRecord: (id: string, catatanPemutihan: string) => void;

  // Potongan Gaji Non-Permanen (Koperasi, Tabungan, Kasbon & Lainnya)
  jenisPotonganList: JenisPotonganItem[];
  addJenisPotongan: (item: Omit<JenisPotonganItem, 'id'>) => void;
  updateJenisPotongan: (item: JenisPotonganItem) => void;
  deleteJenisPotongan: (id: string) => void;

  periodDeductions: EmployeePeriodDeduction[];
  saveEmployeePeriodDeduction: (deduction: EmployeePeriodDeduction) => void;
  saveBulkPeriodDeductions: (deductions: EmployeePeriodDeduction[]) => void;
  deleteEmployeePeriodDeduction: (id: string) => void;
  deleteBulkPeriodDeductions: (niks: string[], periodKey: string) => void;
  copyDeductionsFromPreviousPeriod: (fromPeriodKey: string, toPeriodKey: string, toPeriodNama: string) => number;
  getDeductionForEmployeeAndPeriod: (nik: string, periodKey: string) => { deduction: EmployeePeriodDeduction | null; isInherited: boolean; inheritedFromPeriodKey?: string };

  // Biometric Audit Trail & Offline Sync Queue
  biometricAuditLogs: BiometricAuditLog[];
  logBiometricAudit: (entry: Omit<BiometricAuditLog, 'id' | 'timestamp'>) => void;
  offlineQueueItems: OfflineAttendanceTransaction[];
  pendingOfflineCount: number;
  isSyncingOffline: boolean;
  refreshOfflineQueue: () => Promise<void>;
  syncOfflineAttendanceNow: () => Promise<{ synced: number; rejected: number; remaining: number }>;
  recordBiometricAttendance: (params: {
    recordData: Omit<AttendanceRecord, 'id'>;
    existingId?: string;
    meta: {
      verificationMode: '1:1' | '1:N';
      similarityScore: number;
      livenessScore: number;
      livenessPassed: boolean;
      modelVersion: string;
      employeeId: string;
    };
  }) => Promise<{ savedOnline: boolean; queuedOffline: boolean; transactionId: string; message: string }>;

  // Global Delete Confirmation with required security code (default: 'hapus')
  confirmDelete: (options: ConfirmDeleteOptions) => void;
  closeConfirmDelete: () => void;
}

const AppContext = createContext<AppContextProps | undefined>(undefined);

const isDbMarkedReset = (): boolean => {
  try {
    const saved = localStorage.getItem('hr_kra_db_status');
    if (!saved) return false;
    const parsed = JSON.parse(saved);
    return Boolean(parsed && parsed.wasReset);
  } catch {
    return false;
  }
};

const isUsersConfigured = (): boolean => {
  try {
    if (localStorage.getItem('hr_kra_users_configured') === 'true') return true;
    const savedStatus = localStorage.getItem('hr_kra_db_status');
    if (savedStatus) {
      const parsed = JSON.parse(savedStatus);
      if (parsed && (parsed.usersConfigured || parsed.wasReset)) return true;
    }
    return false;
  } catch {
    return false;
  }
};

const DEFAULT_COMPANY_PROFILE: CompanyProfile = {
  namaPerusahaan: 'Sistem Manajemen HRD',
  slogan: '',
  alamat: '',
  telepon: '',
  email: '',
  website: '',
  logoUrl: ''
};

// Clear stale un-scoped demo caches once when switching to the unified Prototype/Production Firestore namespace
const ensureUnifiedCacheNamespace = () => {
  try {
    const markerKey = 'hr_unified_db_cache_v3';
    if (localStorage.getItem(markerKey) !== FIREBASE_DB_INFO.storageNamespace) {
      const operationalKeys = [
        'hr_kra_employees',
        'hr_kra_attendance',
        'hr_kra_periods',
        'hr_kra_overtime',
        'hr_kra_leave_records',
        'hr_kra_leave_categories',
        'hr_kra_holidays',
        'hr_kra_departments',
        'hr_kra_jabatans',
        'hr_kra_groups',
        'hr_kra_mutations',
        'hr_kra_prestasi',
        'hr_kra_pelanggaran_sp',
        'hr_kra_jenis_potongan',
        'hr_kra_period_deductions',
        'hr_kra_biometric_audit_logs',
        'hr_kra_company_profile',
        'hr_kra_db_status',
        'hr_kra_users',
        'hr_kra_current_user',
        'hr_kra_users_configured',
        'hr_is_authenticated'
      ];
      operationalKeys.forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(markerKey, FIREBASE_DB_INFO.storageNamespace);
    }
  } catch {
    // Ignore storage quota or privacy mode errors
  }
};

const safeReadStorageArray = <T,>(key: string): T[] => {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  ensureUnifiedCacheNamespace();

  const [dbConnectionStatus, setDbConnectionStatus] = useState<'checking' | 'connected' | 'offline'>('checking');

  useEffect(() => {
    let active = true;
    testFirestoreConnection().then((status) => {
      if (active) setDbConnectionStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);

  // Restore only a server-validated HttpOnly session. localStorage is never an authentication authority.
  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { credentials: 'same-origin' })
      .then(async response => response.ok ? response.json() : null)
      .then(result => {
        if (!active) return;
        if (result?.authenticated && result.user) {
          setCurrentUserInternal(result.user as UserAccount);
          setIsAuthenticated(true);
          notifyAuthChanged();
        } else {
          setIsAuthenticated(false);
        }
      })
      .catch(() => { if (active) setIsAuthenticated(false); });
    localStorage.removeItem('hr_is_authenticated');
    return () => { active = false; };
  }, []);

  const [users, setUsers] = useState<UserAccount[]>(() => {
    const saved = localStorage.getItem('hr_kra_users');
    if (saved !== null) {
      try {
        return JSON.parse(saved);
      } catch {
        return isUsersConfigured() ? [] : initialUsers;
      }
    }
    return isUsersConfigured() ? [] : initialUsers;
  });

  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(() => {
    try {
      const saved = localStorage.getItem('hr_kra_company_profile');
      return saved ? JSON.parse(saved) : DEFAULT_COMPANY_PROFILE;
    } catch {
      return DEFAULT_COMPANY_PROFILE;
    }
  });

  const [workSchedule, setWorkSchedule] = useState<WorkScheduleConfig>(() => {
    try {
      const saved = localStorage.getItem('hr_kra_work_schedule');
      const parsed = saved ? JSON.parse(saved) : null;
      return normalizeWorkSchedule(parsed);
    } catch {
      return normalizeWorkSchedule(null);
    }
  });

  const [currentUser, setCurrentUserInternal] = useState<UserAccount>(() => {
    try {
      const saved = localStorage.getItem('hr_kra_current_user');
      const parsedUser = saved ? JSON.parse(saved) : null;
      if (parsedUser) return parsedUser;
      const loadedUsers = localStorage.getItem('hr_kra_users') ? JSON.parse(localStorage.getItem('hr_kra_users')!) : initialUsers;
      return loadedUsers[0] || initialUsers[0];
    } catch {
      return initialUsers[0];
    }
  });
  
  const [employees, setEmployees] = useState<Employee[]>(() => safeReadStorageArray<Employee>('hr_kra_employees'));
  const [holidays, setHolidays] = useState<CustomHoliday[]>(() => safeReadStorageArray<CustomHoliday>('hr_kra_holidays'));
  const [overtimeRecords, setOvertimeRecords] = useState<OvertimeRecord[]>(() => safeReadStorageArray<OvertimeRecord>('hr_kra_overtime'));
  const [leaveCategories, setLeaveCategories] = useState<LeaveCategory[]>(() => safeReadStorageArray<LeaveCategory>('hr_kra_leave_categories'));
  const [leaveRecords, setLeaveRecords] = useState<LeaveRecord[]>(() => safeReadStorageArray<LeaveRecord>('hr_kra_leave_records'));
  const [mutations, setMutations] = useState<MutationRecord[]>(() => safeReadStorageArray<MutationRecord>('hr_kra_mutations'));
  const [prestasiRecords, setPrestasiRecords] = useState<PrestasiRecord[]>(() => safeReadStorageArray<PrestasiRecord>('hr_kra_prestasi'));
  const [pelanggaranSpRecords, setPelanggaranSpRecords] = useState<PelanggaranSpRecord[]>(() => safeReadStorageArray<PelanggaranSpRecord>('hr_kra_pelanggaran_sp'));
  const [jenisPotonganList, setJenisPotonganList] = useState<JenisPotonganItem[]>(() => safeReadStorageArray<JenisPotonganItem>('hr_kra_jenis_potongan'));
  const [periodDeductions, setPeriodDeductions] = useState<EmployeePeriodDeduction[]>(() => safeReadStorageArray<EmployeePeriodDeduction>('hr_kra_period_deductions'));
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => safeReadStorageArray<AttendanceRecord>('hr_kra_attendance'));
  const [periods, setPeriods] = useState<PayrollPeriod[]>(() => safeReadStorageArray<PayrollPeriod>('hr_kra_periods'));
  const [biometricAuditLogs, setBiometricAuditLogs] = useState<BiometricAuditLog[]>(() => safeReadStorageArray<BiometricAuditLog>('hr_kra_biometric_audit_logs'));
  const [offlineQueueItems, setOfflineQueueItems] = useState<OfflineAttendanceTransaction[]>([]);
  const [isSyncingOffline, setIsSyncingOffline] = useState<boolean>(false);

  const attendanceRef = useRef<AttendanceRecord[]>(attendance);
  useEffect(() => {
    attendanceRef.current = attendance;
  }, [attendance]);

  const biometricAuditLogsRef = useRef<BiometricAuditLog[]>(biometricAuditLogs);
  useEffect(() => {
    biometricAuditLogsRef.current = biometricAuditLogs;
  }, [biometricAuditLogs]);

  // Master Lookups State (Departments, Jabatans, Groups) - starts clean, synced from Cloud Firestore
  const [departments, setDepartments] = useState<string[]>(() => safeReadStorageArray<string>('hr_kra_departments'));
  const [jabatans, setJabatans] = useState<string[]>(() => safeReadStorageArray<string>('hr_kra_jabatans'));
  const [groups, setGroups] = useState<string[]>(() => safeReadStorageArray<string>('hr_kra_groups'));

  // Database Status checking state & listener to manage seeding
  const [databaseStatus, setDatabaseStatus] = useState<{ wasReset: boolean; seeded: boolean; usersConfigured?: boolean } | null>(() => {
    const saved = localStorage.getItem('hr_kra_db_status');
    return saved ? JSON.parse(saved) : null;
  });

  const isResetRef = useRef<boolean>(isDbMarkedReset());
  const isUsersConfiguredRef = useRef<boolean>(isUsersConfigured());

  useEffect(() => {
    if (databaseStatus?.wasReset) {
      isResetRef.current = true;
    }
    if (databaseStatus?.usersConfigured || databaseStatus?.wasReset) {
      isUsersConfiguredRef.current = true;
      localStorage.setItem('hr_kra_users_configured', 'true');
    }
  }, [databaseStatus]);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppDoc('config', 'databaseStatus'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as { wasReset: boolean; seeded: boolean; usersConfigured?: boolean };
        isResetRef.current = Boolean(data.wasReset);
        if (data.usersConfigured || data.wasReset) {
          isUsersConfiguredRef.current = true;
          localStorage.setItem('hr_kra_users_configured', 'true');
        }
        setDatabaseStatus(data);
        localStorage.setItem('hr_kra_db_status', JSON.stringify(data));
      } else {
        // Read-only fallback without auto-writing so Prototype & Production never overwrite each other on startup
        const cleanStatus = { wasReset: false, seeded: false, usersConfigured: isUsersConfiguredRef.current };
        setDatabaseStatus(cleanStatus);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/config/databaseStatus`);
    });
    return () => unsubscribe();
  }, []);

  // Master Lookups real-time sync with Firestore (Single source of truth - zero auto-seeding)
  useEffect(() => {
    const unsubscribe = onSnapshot(getAppDoc('config', 'masterLookups'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const nextDepts = Array.isArray(data.departments) ? data.departments : [];
        const nextJabs = Array.isArray(data.jabatans) ? data.jabatans : [];
        const nextGrps = Array.isArray(data.groups) ? data.groups : [];
        setDepartments(nextDepts);
        setJabatans(nextJabs);
        setGroups(nextGrps);
        localStorage.setItem('hr_kra_departments', JSON.stringify(nextDepts));
        localStorage.setItem('hr_kra_jabatans', JSON.stringify(nextJabs));
        localStorage.setItem('hr_kra_groups', JSON.stringify(nextGrps));
      } else {
        setDepartments([]);
        setJabatans([]);
        setGroups([]);
        localStorage.setItem('hr_kra_departments', JSON.stringify([]));
        localStorage.setItem('hr_kra_jabatans', JSON.stringify([]));
        localStorage.setItem('hr_kra_groups', JSON.stringify([]));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/config/masterLookups`);
    });
    return () => unsubscribe();
  }, []);

  const saveMasterLookups = (depts: string[], jabs: string[], grps: string[]) => {
    setDepartments(depts);
    setJabatans(jabs);
    setGroups(grps);
    localStorage.setItem('hr_kra_departments', JSON.stringify(depts));
    localStorage.setItem('hr_kra_jabatans', JSON.stringify(jabs));
    localStorage.setItem('hr_kra_groups', JSON.stringify(grps));
    setDoc(getAppDoc('config', 'masterLookups'), {
      departments: depts,
      jabatans: jabs,
      groups: grps,
      updatedAt: new Date().toISOString()
    }, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/config/masterLookups`);
    });
  };

  // Automatically synchronize any departments, jabatans, and groups from employees list into masterLookups
  const syncLookupsFromEmployees = (empList: Pick<Employee, 'departemen' | 'jabatan' | 'grup'>[]) => {
    const deptSet = new Set<string>(departments.map(d => d.trim()).filter(Boolean));
    const jabSet = new Set<string>(jabatans.map(j => j.trim()).filter(Boolean));
    const grpSet = new Set<string>(groups.map(g => g.trim()).filter(Boolean));

    let changed = false;
    const newDepts = [...departments];
    const newJabs = [...jabatans];
    const newGrps = [...groups];

    empList.forEach(emp => {
      const d = (emp.departemen || '').trim();
      if (d && d !== '-' && !Array.from(deptSet).some(x => x.toLowerCase() === d.toLowerCase())) {
        deptSet.add(d);
        newDepts.push(d);
        changed = true;
      }
      const j = (emp.jabatan || '').trim();
      if (j && j !== '-' && !Array.from(jabSet).some(x => x.toLowerCase() === j.toLowerCase())) {
        jabSet.add(j);
        newJabs.push(j);
        changed = true;
      }
      const g = (emp.grup || '').trim();
      if (g && g !== '-' && !Array.from(grpSet).some(x => x.toLowerCase() === g.toLowerCase())) {
        grpSet.add(g);
        newGrps.push(g);
        changed = true;
      }
    });

    if (changed) {
      saveMasterLookups(newDepts, newJabs, newGrps);
    }
  };

  const addDepartment = (dept: string) => {
    const trimmed = dept.trim();
    if (!trimmed || departments.includes(trimmed)) return;
    const updated = [...departments, trimmed];
    saveMasterLookups(updated, jabatans, groups);
  };

  const updateDepartment = (oldDept: string, newDept: string) => {
    const trimmed = newDept.trim();
    if (!trimmed) return;
    const updated = departments.map(d => d === oldDept ? trimmed : d);
    saveMasterLookups(updated, jabatans, groups);
    const updatedEmps = employees.map(emp => emp.departemen === oldDept ? { ...emp, departemen: trimmed } : emp);
    setEmployees(updatedEmps);
    localStorage.setItem('hr_kra_employees', JSON.stringify(updatedEmps));
    updatedEmps.forEach(emp => {
      if (emp.departemen === trimmed) {
        setDoc(getAppDoc('employees', emp.id), emp).catch(console.error);
      }
    });
  };

  const deleteDepartment = (dept: string) => {
    const updated = departments.filter(d => d !== dept);
    saveMasterLookups(updated, jabatans, groups);
  };

  const deleteDepartmentsBulk = (deptsToDelete: string[]) => {
    const toRemove = new Set(deptsToDelete);
    const updated = departments.filter(d => !toRemove.has(d));
    saveMasterLookups(updated, jabatans, groups);
  };

  const addJabatan = (jab: string) => {
    const trimmed = jab.trim();
    if (!trimmed || jabatans.includes(trimmed)) return;
    const updated = [...jabatans, trimmed];
    saveMasterLookups(departments, updated, groups);
  };

  const updateJabatan = (oldJab: string, newJab: string) => {
    const trimmed = newJab.trim();
    if (!trimmed) return;
    const updated = jabatans.map(j => j === oldJab ? trimmed : j);
    saveMasterLookups(departments, updated, groups);
    const updatedEmps = employees.map(emp => emp.jabatan === oldJab ? { ...emp, jabatan: trimmed } : emp);
    setEmployees(updatedEmps);
    localStorage.setItem('hr_kra_employees', JSON.stringify(updatedEmps));
    updatedEmps.forEach(emp => {
      if (emp.jabatan === trimmed) {
        setDoc(getAppDoc('employees', emp.id), emp).catch(console.error);
      }
    });
  };

  const deleteJabatan = (jab: string) => {
    const updated = jabatans.filter(j => j !== jab);
    saveMasterLookups(departments, updated, groups);
  };

  const deleteJabatansBulk = (jabsToDelete: string[]) => {
    const toRemove = new Set(jabsToDelete);
    const updated = jabatans.filter(j => !toRemove.has(j));
    saveMasterLookups(departments, updated, groups);
  };

  const addGroup = (group: string) => {
    const trimmed = group.trim();
    if (!trimmed || groups.includes(trimmed)) return;
    const updated = [...groups, trimmed];
    saveMasterLookups(departments, jabatans, updated);
  };

  const updateGroup = (oldGroup: string, newGroup: string) => {
    const trimmed = newGroup.trim();
    if (!trimmed) return;
    const updated = groups.map(g => g === oldGroup ? trimmed : g);
    saveMasterLookups(departments, jabatans, updated);
    const updatedEmps = employees.map(emp => emp.grup === oldGroup ? { ...emp, grup: trimmed } : emp);
    setEmployees(updatedEmps);
    localStorage.setItem('hr_kra_employees', JSON.stringify(updatedEmps));
    updatedEmps.forEach(emp => {
      if (emp.grup === trimmed) {
        setDoc(getAppDoc('employees', emp.id), emp).catch(console.error);
      }
    });
  };

  const deleteGroup = (group: string) => {
    const updated = groups.filter(g => g !== group);
    saveMasterLookups(departments, jabatans, updated);
  };

  const deleteGroupsBulk = (groupsToDelete: string[]) => {
    const toRemove = new Set(groupsToDelete);
    const updated = groups.filter(g => !toRemove.has(g));
    saveMasterLookups(departments, jabatans, updated);
  };
  
  const [activeTab, setActiveTab] = useState<string>(() => {
    const saved = localStorage.getItem('hr_kra_active_tab');
    return saved || 'dashboard';
  });

  const [selectedPayrollEmpId, setSelectedPayrollEmpId] = useState<string | null>(null);
  const [manajemenSubTab, setManajemenSubTab] = useState<'dashboard' | 'data_induk' | 'rekap_slip' | 'thr' | 'pengaturan_gaji'>('dashboard');

  const setTab = (tab: string) => {
    if (tab === 'manajemen_dashboard') {
      setManajemenSubTab('dashboard');
      setActiveTab('rekap_payroll_manajemen');
      localStorage.setItem('hr_kra_active_tab', 'rekap_payroll_manajemen');
      return;
    }
    if (tab === 'manajemen_data_induk') {
      setManajemenSubTab('data_induk');
      setActiveTab('rekap_payroll_manajemen');
      localStorage.setItem('hr_kra_active_tab', 'rekap_payroll_manajemen');
      return;
    }
    if (tab === 'manajemen_rekap_slip') {
      setManajemenSubTab('rekap_slip');
      setActiveTab('rekap_payroll_manajemen');
      localStorage.setItem('hr_kra_active_tab', 'rekap_payroll_manajemen');
      return;
    }
    if (tab === 'manajemen_thr') {
      setManajemenSubTab('thr');
      setActiveTab('rekap_payroll_manajemen');
      localStorage.setItem('hr_kra_active_tab', 'rekap_payroll_manajemen');
      return;
    }
    if (tab === 'manajemen_pengaturan_gaji') {
      setManajemenSubTab('pengaturan_gaji');
      setActiveTab('rekap_payroll_manajemen');
      localStorage.setItem('hr_kra_active_tab', 'rekap_payroll_manajemen');
      return;
    }
    setActiveTab(tab);
    localStorage.setItem('hr_kra_active_tab', tab);
  };

  const navigateToPayrollConfig = (empId?: string) => {
    if (empId) {
      setSelectedPayrollEmpId(empId);
    }
    setTab('payroll_config');
  };
  
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('hr_kra_dark_mode');
    return saved === 'true';
  });

  const [direksiPassword, setDireksiPassword] = useState<string>(() => {
    const saved = localStorage.getItem('hr_kra_direksi_password');
    return saved || 'direksi1234';
  });

  const [payrollParameters, setPayrollParameters] = useState<PayrollParameters>(() => {
    const saved = localStorage.getItem('hr_kra_payroll_parameters');
    const defaultParams = {
      potonganAlpha: 100000,
      potonganIjin: 50000,
      potonganSakit: 15000,
      tarifLembur: 20000,
      tarifLemburHariLibur: 50000,
      insentifKehadiran: 65000,
      insentifTambahan: 35000,
      potonganAlphaMultiplier: 2,
      potonganBpjsKetenagakerjaan: 51000,
      potonganBpjsPensiun: 0,
      potonganBpjsKesehatan: 25500,
      tunjanganSkill: 250000,
      bonus: 300000,
      potonganKoperasi: 15000,
      potonganToko: 20000,
      potonganTerlambat: 5000,
      bonusKhusus: 100000,
      
      bpjsKetenagakerjaan_isDynamic: false,
      bpjsKetenagakerjaan_jht_enabled: true,
      bpjsKetenagakerjaan_jht_rate: 2.0,
      bpjsKetenagakerjaan_jkk_enabled: true,
      bpjsKetenagakerjaan_jkk_rate: 0.24,
      bpjsKetenagakerjaan_jkm_enabled: true,
      bpjsKetenagakerjaan_jkm_rate: 0.3,
      bpjsKetenagakerjaan_jp_enabled: true,
      bpjsKetenagakerjaan_jp_rate: 1.0,
      bpjsKetenagakerjaan_jkp_enabled: true,
      bpjsKetenagakerjaan_jkp_rate: 0.46,
      bpjsKesehatan_isDynamic: false,
      bpjsKesehatan_rate: 1.0,
      overtimeCategories: [
        {
          id: 'cat_perintah_lembur',
          kode: 'LMB-PRT',
          nama: 'Kategori Perintah Lembur',
          tipe: 'Perintah Lembur',
          tarifPerJam: 20000,
          keterangan: 'Lembur berdasarkan surat perintah kerja / atasan pada hari kerja biasa',
          isSystemDefault: true
        },
        {
          id: 'cat_lembur_libur',
          kode: 'LMB-LBR',
          nama: 'Lembur Hari Libur',
          tipe: 'Hari Libur',
          tarifPerJam: 50000,
          keterangan: 'Lembur pada hari libur nasional atau akhir pekan (Sabtu/Minggu)',
          isSystemDefault: true
        },
        {
          id: 'cat_lembur_istirahat',
          kode: 'LMB-IST',
          nama: 'Lembur Jam Istirahat',
          tipe: 'Istirahat',
          tarifPerJam: 25000,
          keterangan: 'Pekerjaan yang dilakukan saat periode sela jam istirahat kerja',
          isSystemDefault: true
        },
        {
          id: 'cat_lembur_lainnya',
          kode: 'LMB-LNN',
          nama: 'Lembur Lainnya',
          tipe: 'Lainnya',
          tarifPerJam: 30000,
          keterangan: 'Penugasan lembur mendadak / proyek khusus di luar jam standar',
          isSystemDefault: true
        }
      ]
    };

    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        const cats = (parsed.overtimeCategories && parsed.overtimeCategories.length > 0) 
          ? parsed.overtimeCategories 
          : defaultParams.overtimeCategories;
        return { ...defaultParams, ...parsed, overtimeCategories: cats };
      } catch (e) {
        return defaultParams;
      }
    }
    return defaultParams;
  });

  // Sync basic UI states to local storage
  useEffect(() => {
    // Compatibility cleanup only; this flag must never restore a session.
    localStorage.removeItem('hr_is_authenticated');
  }, [isAuthenticated]);

  useEffect(() => {
    const { password: _discardedPassword, ...safeCurrentUser } = currentUser;
    localStorage.setItem('hr_kra_current_user', JSON.stringify(safeCurrentUser));
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem('hr_kra_active_tab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem('hr_kra_dark_mode', String(darkMode));
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  // Real-time Cloud Firestore synchronization (Unified single source of truth for Prototype AI Studio & Production Deployment)
  // NEVER auto-seeds demo data and NEVER writes local defaults back to Firestore on boot to eliminate database conflicts.
  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('holidays'), (snapshot) => {
      const list: CustomHoliday[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as CustomHoliday);
      });
      list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      setHolidays(list);
      localStorage.setItem('hr_kra_holidays', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/holidays`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('employees'), (snapshot) => {
      const list: Employee[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as Employee);
      });
      setEmployees(list);
      localStorage.setItem('hr_kra_employees', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/employees`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('attendance'), (snapshot) => {
      const list: AttendanceRecord[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as AttendanceRecord);
      });
      list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      setAttendance(list);
      localStorage.setItem('hr_kra_attendance', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/attendance`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('periods'), (snapshot) => {
      const list: PayrollPeriod[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as PayrollPeriod);
      });
      setPeriods(list);
      localStorage.setItem('hr_kra_periods', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/periods`);
    });
    return () => unsubscribe();
  }, []);

  // Users real-time listener: strictly reads Firestore; falls back to minimal in-memory admin bootstrap ONLY when collection is completely empty
  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('users'), (snapshot) => {
      if (snapshot.empty) {
        const alreadyConfigured =
          databaseStatus?.usersConfigured ||
          isUsersConfiguredRef.current ||
          localStorage.getItem('hr_kra_users_configured') === 'true';

        if (alreadyConfigured) {
          setUsers([]);
          localStorage.setItem('hr_kra_users', JSON.stringify([]));
        } else {
          // Keep single neutral admin account in memory ONLY so brand-new blank database can still log in without seeding demo users
          setUsers(initialUsers);
          localStorage.setItem('hr_kra_users', JSON.stringify(initialUsers));
        }
      } else {
        const list: UserAccount[] = [];
        snapshot.forEach((d) => {
          list.push(d.data() as UserAccount);
        });
        setUsers(list);
        localStorage.setItem('hr_kra_users', JSON.stringify(list));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/users`);
    });
    return () => unsubscribe();
  }, [databaseStatus]);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppDoc('config', 'companyProfile'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as CompanyProfile;
        setCompanyProfile(data);
        localStorage.setItem('hr_kra_company_profile', JSON.stringify(data));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/config/companyProfile`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppDoc('config', 'workSchedule'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as WorkScheduleConfig;
        const normalized = normalizeWorkSchedule(data);
        setWorkSchedule(normalized);
        localStorage.setItem('hr_kra_work_schedule', JSON.stringify(normalized));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/config/workSchedule`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppDoc('config', 'payrollParameters'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data() as PayrollParameters;
        setPayrollParameters(data);
        localStorage.setItem('hr_kra_payroll_parameters', JSON.stringify(data));
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/config/payrollParameters`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppDoc('config', 'direksiSecurity'), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data && typeof data.password === 'string' && data.password.trim()) {
          setDireksiPassword(data.password);
          localStorage.setItem('hr_kra_direksi_password', data.password);
        }
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/config/direksiSecurity`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('overtime'), (snapshot) => {
      const list: OvertimeRecord[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as OvertimeRecord);
      });
      list.sort((a, b) => (b.tanggal || '').localeCompare(a.tanggal || ''));
      setOvertimeRecords(list);
      localStorage.setItem('hr_kra_overtime', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/overtime`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('leave_categories'), (snapshot) => {
      const list: LeaveCategory[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as LeaveCategory);
      });
      setLeaveCategories(list);
      localStorage.setItem('hr_kra_leave_categories', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/leave_categories`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('leave_records'), (snapshot) => {
      const list: LeaveRecord[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as LeaveRecord);
      });
      list.sort((a, b) => (b.tanggalMulai || '').localeCompare(a.tanggalMulai || ''));
      setLeaveRecords(list);
      localStorage.setItem('hr_kra_leave_records', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/leave_records`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('mutations'), (snapshot) => {
      const list: MutationRecord[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as MutationRecord);
      });
      list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setMutations(list);
      localStorage.setItem('hr_kra_mutations', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/mutations`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('prestasi'), (snapshot) => {
      const list: PrestasiRecord[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as PrestasiRecord);
      });
      list.sort((a, b) => (b.tanggalPenghargaan || '').localeCompare(a.tanggalPenghargaan || ''));
      setPrestasiRecords(list);
      localStorage.setItem('hr_kra_prestasi', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/prestasi`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('pelanggaran_sp'), (snapshot) => {
      const list: PelanggaranSpRecord[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as PelanggaranSpRecord);
      });
      list.sort((a, b) => (b.tanggalSurat || '').localeCompare(a.tanggalSurat || ''));
      setPelanggaranSpRecords(list);
      localStorage.setItem('hr_kra_pelanggaran_sp', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/pelanggaran_sp`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('jenis_potongan'), (snapshot) => {
      const list: JenisPotonganItem[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as JenisPotonganItem);
      });
      setJenisPotonganList(list);
      localStorage.setItem('hr_kra_jenis_potongan', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/jenis_potongan`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('period_deductions'), (snapshot) => {
      const list: EmployeePeriodDeduction[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as EmployeePeriodDeduction);
      });
      setPeriodDeductions(list);
      localStorage.setItem('hr_kra_period_deductions', JSON.stringify(list));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/period_deductions`);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(getAppCollection('biometric_audit_logs'), (snapshot) => {
      const list: BiometricAuditLog[] = [];
      snapshot.forEach((d) => {
        list.push(d.data() as BiometricAuditLog);
      });
      list.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      const capped = list.slice(0, 500);
      setBiometricAuditLogs(capped);
      localStorage.setItem('hr_kra_biometric_audit_logs', JSON.stringify(capped));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `apps/${APP_ID}/biometric_audit_logs`);
    });
    return () => unsubscribe();
  }, []);

  // Helper to automatically sync approved leave records to attendance records
  const syncApprovedLeavesToAttendance = (
    currentLeaves: LeaveRecord[],
    currentAttendance: AttendanceRecord[]
  ) => {
    const approvedLeaves = currentLeaves.filter(lr => lr.status === 'Disetujui');
    if (approvedLeaves.length === 0) return;

    let hasChanges = false;
    const attMap = new Map<string, AttendanceRecord>();
    currentAttendance.forEach(rec => attMap.set(`${rec.nik}_${rec.tanggal}`, { ...rec }));

    approvedLeaves.forEach(lr => {
      if (!lr.tanggalMulai || !lr.tanggalSelesai || !lr.nik) return;

      const startDate = new Date(lr.tanggalMulai);
      const endDate = new Date(lr.tanggalSelesai);
      if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return;

      const curr = new Date(startDate);
      while (curr <= endDate) {
        const yyyy = curr.getFullYear();
        const mm = String(curr.getMonth() + 1).padStart(2, '0');
        const dd = String(curr.getDate()).padStart(2, '0');
        const dateStr = `${yyyy}-${mm}-${dd}`;

        const key = `${lr.nik}_${dateStr}`;
        const existing = attMap.get(key);

        const categoryName = lr.kategoriCutiNama || 'Cuti';
        const catLower = categoryName.toLowerCase();

        let targetStatus: AttendanceStatus = 'Cuti';
        if (catLower.includes('lelayu')) {
          targetStatus = 'Ijin Lelayu';
        } else if (catLower.includes('keluarga') || catLower.includes('kepentingan')) {
          targetStatus = 'Ijin Kepentingan Keluarga';
        } else if (catLower.includes('sakit')) {
          targetStatus = 'Ijin Sakit (Surat Dokter)';
        } else if (catLower.includes('ijin') || catLower.includes('izin')) {
          targetStatus = 'Ijin';
        } else {
          targetStatus = 'Cuti';
        }

        const note = `Cuti Disetujui (${categoryName}): ${lr.alasan || 'Pengajuan Cuti Resmi'}`;

        if (existing) {
          if (existing.status !== targetStatus || existing.kategoriIjin !== categoryName) {
            existing.status = targetStatus;
            existing.kategoriIjin = categoryName;
            existing.keterangan = note;
            existing.jamKerja = 0;
            existing.totalJamKerja = 0;
            existing.isVirtual = false;
            attMap.set(key, existing);
            hasChanges = true;
            setDoc(getAppDoc('attendance', existing.id), existing).catch(console.error);
          }
        } else {
          const newRecord: AttendanceRecord = {
            id: `att-cuti-${lr.id}-${dateStr}`,
            nik: lr.nik,
            nama: lr.nama,
            timestamp: `${dateStr} 08:00:00`,
            tanggal: dateStr,
            jamMasuk: '',
            jamKeluar: '',
            jamIstirahat: '',
            jamKembali: '',
            jamKerja: 0,
            istirahat: 0,
            totalJamKerja: 0,
            status: targetStatus,
            lemburIstirahat: 0,
            kategoriIjin: categoryName,
            keterangan: note,
            jamLembur: 0,
            isVirtual: false
          };
          attMap.set(key, newRecord);
          hasChanges = true;
          setDoc(getAppDoc('attendance', newRecord.id), newRecord).catch(console.error);
        }

        curr.setDate(curr.getDate() + 1);
      }
    });

    if (hasChanges) {
      const updatedList = Array.from(attMap.values());
      setAttendance(updatedList);
      localStorage.setItem('hr_kra_attendance', JSON.stringify(updatedList));
    }
  };

  // Trigger sync whenever leaveRecords or attendance updates
  useEffect(() => {
    if (leaveRecords.length > 0 && attendance.length > 0) {
      syncApprovedLeavesToAttendance(leaveRecords, attendance);
    }
  }, [leaveRecords]);

  const setCurrentUser = (user: UserAccount) => {
    setCurrentUserInternal(user);
    if (user.role === 'Karyawan') {
      setActiveTab('dashboard_personal');
    }
  };

  const toggleDarkMode = () => {
    setDarkMode(prev => !prev);
  };

  // Employee actions
  const addHoliday = (holiday: CustomHoliday) => {
    const updated = [...holidays, holiday];
    setHolidays(updated);
    localStorage.setItem('hr_kra_holidays', JSON.stringify(updated));
    setDoc(getAppDoc('holidays', holiday.id), holiday).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/holidays/${holiday.id}`);
    });
  };

  const deleteHoliday = (id: string) => {
    const updated = holidays.filter(h => h.id !== id);
    setHolidays(updated);
    localStorage.setItem('hr_kra_holidays', JSON.stringify(updated));
    deleteDoc(getAppDoc('holidays', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/holidays/${id}`);
    });
  };

  // Normalize employee salary fields so Pengaturan Gaji and all payroll modules stay 100% synced
  const normalizeEmployeeSalaryConfig = (emp: Omit<Employee, 'id'> | Employee, existing?: Employee): any => {
    const tipeGajiPokok = emp.tipeGajiPokok || existing?.tipeGajiPokok || 'Bulanan';
    const gajiPokok = emp.gajiPokok ?? existing?.gajiPokok ?? 0;
    const tunjanganKehadiran = emp.tunjanganKehadiran ?? existing?.tunjanganKehadiran ?? payrollParameters.insentifKehadiran ?? 65000;
    const tunjanganEkstra = emp.tunjanganEkstra ?? existing?.tunjanganEkstra ?? payrollParameters.insentifTambahan ?? 35000;
    const tunjanganJabatan = emp.tunjanganJabatan ?? existing?.tunjanganJabatan ?? 0;
    const tunjanganPrestasi = emp.tunjanganPrestasi ?? existing?.tunjanganPrestasi ?? 0;
    const tunjanganSkill = emp.tunjanganSkill ?? existing?.tunjanganSkill ?? 0;
    const tunjanganLain = emp.tunjanganLain ?? existing?.tunjanganLain ?? 0;
    const bonus = emp.bonus ?? existing?.bonus ?? 0;
    const bonusKhusus = emp.bonusKhusus ?? existing?.bonusKhusus ?? 0;

    const potonganBpjsKetenagakerjaan = emp.potonganBpjsKetenagakerjaan !== undefined
      ? emp.potonganBpjsKetenagakerjaan
      : (existing?.potonganBpjsKetenagakerjaan !== undefined ? existing.potonganBpjsKetenagakerjaan : (payrollParameters.potonganBpjsKetenagakerjaan ?? 51000));
    const potonganBpjsKesehatan = emp.potonganBpjsKesehatan !== undefined
      ? emp.potonganBpjsKesehatan
      : (existing?.potonganBpjsKesehatan !== undefined ? existing.potonganBpjsKesehatan : (payrollParameters.potonganBpjsKesehatan ?? 25500));
    const potonganBpjsPensiun = emp.potonganBpjsPensiun ?? existing?.potonganBpjsPensiun ?? 0;
    const potonganKoperasi = emp.potonganKoperasi ?? existing?.potonganKoperasi ?? 0;
    const potonganToko = emp.potonganToko ?? existing?.potonganToko ?? 0;
    const potonganTerlambat = emp.potonganTerlambat ?? existing?.potonganTerlambat ?? 0;

    const existingCv = existing?.customValues || {};
    const empCv = emp.customValues || {};

    // Ensure BPJS sub-component nominals in customValues match potonganBpjsKetenagakerjaan if imported
    const defaultJht = potonganBpjsKetenagakerjaan > 0 ? Math.round(potonganBpjsKetenagakerjaan * 0.58) : 0;
    const defaultJkk = potonganBpjsKetenagakerjaan > 0 ? Math.round(potonganBpjsKetenagakerjaan * 0.12) : 0;
    const defaultJkm = potonganBpjsKetenagakerjaan > 0 ? Math.round(potonganBpjsKetenagakerjaan * 0.15) : 0;
    const defaultJp = potonganBpjsKetenagakerjaan > 0 ? (potonganBpjsKetenagakerjaan - defaultJht - defaultJkk - defaultJkm) : 0;

    return {
      ...existing,
      ...emp,
      statusKaryawan: emp.statusKaryawan || existing?.statusKaryawan || 'Aktif',
      tipeGajiPokok,
      gajiPokok,
      tunjanganKehadiran,
      tunjanganEkstra,
      tunjanganJabatan,
      tunjanganPrestasi,
      tunjanganSkill,
      tunjanganLain,
      bonus,
      bonusKhusus,
      potonganBpjsKetenagakerjaan,
      potonganBpjsKesehatan,
      potonganBpjsPensiun,
      potonganKoperasi,
      potonganToko,
      potonganTerlambat,
      customValues: {
        ...existingCv,
        ...empCv,
        tunjanganSkill,
        empJhtEnabled: empCv.empJhtEnabled ?? existingCv.empJhtEnabled ?? (potonganBpjsKetenagakerjaan > 0 ? 1 : 0),
        empJhtNominal: empCv.empJhtNominal ?? existingCv.empJhtNominal ?? defaultJht,
        empJkkEnabled: empCv.empJkkEnabled ?? existingCv.empJkkEnabled ?? (potonganBpjsKetenagakerjaan > 0 ? 1 : 0),
        empJkkNominal: empCv.empJkkNominal ?? existingCv.empJkkNominal ?? defaultJkk,
        empJkmEnabled: empCv.empJkmEnabled ?? existingCv.empJkmEnabled ?? (potonganBpjsKetenagakerjaan > 0 ? 1 : 0),
        empJkmNominal: empCv.empJkmNominal ?? existingCv.empJkmNominal ?? defaultJkm,
        empJpEnabled: empCv.empJpEnabled ?? existingCv.empJpEnabled ?? (potonganBpjsKetenagakerjaan > 0 ? 1 : 0),
        empJpNominal: empCv.empJpNominal ?? existingCv.empJpNominal ?? defaultJp,
        empJkpEnabled: empCv.empJkpEnabled ?? existingCv.empJkpEnabled ?? 0,
        empJkpNominal: empCv.empJkpNominal ?? existingCv.empJkpNominal ?? 0,
      }
    };
  };

  const syncOtherModulesWithEmployee = (updatedEmp: Employee) => {
    // Sync Attendance Records
    let attChanged = false;
    const nextAtt = attendance.map((rec) => {
      if (rec.nik === updatedEmp.nik && rec.nama !== updatedEmp.nama) {
        attChanged = true;
        const updatedRec = { ...rec, nama: updatedEmp.nama };
        setDoc(getAppDoc('attendance', rec.id), updatedRec).catch(console.error);
        return updatedRec;
      }
      return rec;
    });
    if (attChanged) {
      setAttendance(nextAtt);
      localStorage.setItem('hr_kra_attendance', JSON.stringify(nextAtt));
    }

    // Sync Overtime Records
    let otChanged = false;
    const nextOt = overtimeRecords.map((rec) => {
      if (rec.nik === updatedEmp.nik && (rec.nama !== updatedEmp.nama || rec.jabatan !== updatedEmp.jabatan)) {
        otChanged = true;
        const updatedRec = { ...rec, nama: updatedEmp.nama, jabatan: updatedEmp.jabatan };
        setDoc(getAppDoc('overtime', rec.id), updatedRec).catch(console.error);
        return updatedRec;
      }
      return rec;
    });
    if (otChanged) {
      setOvertimeRecords(nextOt);
      localStorage.setItem('hr_kra_overtime', JSON.stringify(nextOt));
    }

    // Sync Leave Records
    let lrChanged = false;
    const nextLr = leaveRecords.map((rec) => {
      if (rec.nik === updatedEmp.nik && (rec.nama !== updatedEmp.nama || rec.jabatan !== updatedEmp.jabatan)) {
        lrChanged = true;
        const updatedRec = { ...rec, nama: updatedEmp.nama, jabatan: updatedEmp.jabatan };
        setDoc(getAppDoc('leave_records', rec.id), updatedRec).catch(console.error);
        return updatedRec;
      }
      return rec;
    });
    if (lrChanged) {
      setLeaveRecords(nextLr);
      localStorage.setItem('hr_kra_leave_records', JSON.stringify(nextLr));
    }

    // Sync Period Deductions (Potongan Gaji Non-Permanen)
    let pdChanged = false;
    const nextPd = periodDeductions.map((rec) => {
      if (rec.nik === updatedEmp.nik && (rec.nama !== updatedEmp.nama || rec.jabatan !== updatedEmp.jabatan || rec.departemen !== updatedEmp.departemen)) {
        pdChanged = true;
        const updatedRec = { ...rec, nama: updatedEmp.nama, jabatan: updatedEmp.jabatan, departemen: updatedEmp.departemen };
        setDoc(getAppDoc('period_deductions', rec.id), updatedRec).catch(console.error);
        return updatedRec;
      }
      return rec;
    });
    if (pdChanged) {
      setPeriodDeductions(nextPd);
      localStorage.setItem('hr_kra_period_deductions', JSON.stringify(nextPd));
    }

    // Sync Prestasi Records
    let presChanged = false;
    const nextPres = prestasiRecords.map((rec) => {
      if (rec.nik === updatedEmp.nik && (rec.nama !== updatedEmp.nama || rec.jabatan !== updatedEmp.jabatan || rec.departemen !== updatedEmp.departemen)) {
        presChanged = true;
        const updatedRec = { ...rec, nama: updatedEmp.nama, jabatan: updatedEmp.jabatan, departemen: updatedEmp.departemen };
        setDoc(getAppDoc('prestasi', rec.id), updatedRec).catch(console.error);
        return updatedRec;
      }
      return rec;
    });
    if (presChanged) {
      setPrestasiRecords(nextPres);
      localStorage.setItem('hr_kra_prestasi', JSON.stringify(nextPres));
    }

    // Sync Pelanggaran & SP Records
    let spChanged = false;
    const nextSp = pelanggaranSpRecords.map((rec) => {
      if (rec.nik === updatedEmp.nik && (rec.nama !== updatedEmp.nama || rec.jabatan !== updatedEmp.jabatan || rec.departemen !== updatedEmp.departemen)) {
        spChanged = true;
        const updatedRec = { ...rec, nama: updatedEmp.nama, jabatan: updatedEmp.jabatan, departemen: updatedEmp.departemen };
        setDoc(getAppDoc('pelanggaran_sp', rec.id), updatedRec).catch(console.error);
        return updatedRec;
      }
      return rec;
    });
    if (spChanged) {
      setPelanggaranSpRecords(nextSp);
      localStorage.setItem('hr_kra_pelanggaran_sp', JSON.stringify(nextSp));
    }
  };

  const addEmployee = (emp: Omit<Employee, 'id'>) => {
    const normalized = normalizeEmployeeSalaryConfig(emp);
    const newId = generateUniqueDocId('emp');
    const boundBiometricMeta =
      normalized.biometricMetadata && normalized.biometricMetadata.employeeId === 'pending'
        ? {
            ...normalized.biometricMetadata,
            employeeId: newId,
            nik: normalized.nik,
          }
        : normalized.biometricMetadata;
    const newEmp: Employee = {
      ...normalized,
      id: newId,
      biometricMetadata: boundBiometricMeta,
    };
    const updated = [...employees, newEmp];
    setEmployees(updated);
    localStorage.setItem('hr_kra_employees', JSON.stringify(updated));
    setDoc(getAppDoc('employees', newEmp.id), newEmp, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/employees/${newEmp.id}`);
    });
    syncLookupsFromEmployees([newEmp]);
  };

  const updateEmployee = (updated: Employee) => {
    const existing = employees.find(e => e.id === updated.id);
    const normalized: Employee = {
      ...normalizeEmployeeSalaryConfig(updated, existing),
      id: updated.id
    };
    const list = employees.map(e => e.id === normalized.id ? normalized : e);
    setEmployees(list);
    localStorage.setItem('hr_kra_employees', JSON.stringify(list));
    setDoc(getAppDoc('employees', normalized.id), normalized, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/employees/${normalized.id}`);
    });
    syncLookupsFromEmployees([normalized]);
    syncOtherModulesWithEmployee(normalized);
  };

  const updateEmployeesBulk = (updatedList: Employee[]) => {
    setEmployees(updatedList);
    localStorage.setItem('hr_kra_employees', JSON.stringify(updatedList));
    updatedList.forEach((emp) => {
      setDoc(getAppDoc('employees', emp.id), emp).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/employees/${emp.id}`);
      });
    });
    syncLookupsFromEmployees(updatedList);
  };

  const bulkImportEmployees = (importedList: Omit<Employee, 'id'>[], overwriteDuplicates: boolean) => {
    const currentList = [...employees];
    const newEmployeesToSave: Employee[] = [];

    importedList.forEach((empData, index) => {
      const existingIndex = currentList.findIndex(
        e => e.nik.trim().toLowerCase() === empData.nik.trim().toLowerCase()
      );

      if (existingIndex !== -1) {
        if (overwriteDuplicates) {
          const existingEmp = currentList[existingIndex];
          const updatedEmp: Employee = {
            ...normalizeEmployeeSalaryConfig(empData, existingEmp),
            id: existingEmp.id
          };
          currentList[existingIndex] = updatedEmp;
          newEmployeesToSave.push(updatedEmp);
        }
      } else {
        const normalized = normalizeEmployeeSalaryConfig(empData);
        const newEmp: Employee = {
          ...normalized,
          id: `emp-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`
        };
        currentList.push(newEmp);
        newEmployeesToSave.push(newEmp);
      }
    });

    setEmployees(currentList);
    localStorage.setItem('hr_kra_employees', JSON.stringify(currentList));

    newEmployeesToSave.forEach((emp) => {
      setDoc(getAppDoc('employees', emp.id), emp).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/employees/${emp.id}`);
      });
      syncOtherModulesWithEmployee(emp);
    });

    // Automatically sync all new Departments / Divisi, Jabatans, and Groups from imported Excel data
    syncLookupsFromEmployees(newEmployeesToSave);
  };

  const deleteEmployee = (id: string) => {
    const emp = employees.find(e => e.id === id);
    if (!emp) return;
    const list = employees.filter(e => e.id !== id);
    setEmployees(list);
    localStorage.setItem('hr_kra_employees', JSON.stringify(list));
    deleteDoc(getAppDoc('employees', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/employees/${id}`);
    });
    
    // Also clean up attendance records
    attendance.forEach((rec) => {
      if (rec.nik === emp.nik) {
        deleteDoc(getAppDoc('attendance', rec.id)).catch((err) => {
          handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/attendance/${rec.id}`);
        });
      }
    });
  };

  // Attendance actions
  const addAttendanceRecord = (rec: Omit<AttendanceRecord, 'id'>) => {
    const newRec: AttendanceRecord = {
      ...rec,
      id: generateUniqueDocId('rec'),
    };
    const updated = [newRec, ...attendance];
    setAttendance(updated);
    localStorage.setItem('hr_kra_attendance', JSON.stringify(updated));
    setDoc(getAppDoc('attendance', newRec.id), newRec, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/attendance/${newRec.id}`);
    });
  };

  const updateAttendanceRecord = (updated: AttendanceRecord) => {
    const list = attendance.map(r => r.id === updated.id ? updated : r);
    setAttendance(list);
    localStorage.setItem('hr_kra_attendance', JSON.stringify(list));
    setDoc(getAppDoc('attendance', updated.id), updated, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/attendance/${updated.id}`);
    });
  };

  const deleteAttendanceRecord = async (id: string) => {
    try {
      const list = attendance.filter(r => r.id !== id);
      setAttendance(list);
      localStorage.setItem('hr_kra_attendance', JSON.stringify(list));
      await deleteDoc(getAppDoc('attendance', id));
    } catch (e: any) {
      console.error("Firebase delete error:", e);
      alert("Gagal menghapus dari database: " + e.message);
    }
  };

  const bulkImportAttendance = (importedList: Omit<AttendanceRecord, 'id'>[], overwriteDuplicates: boolean) => {
    const currentList = [...attendance];
    const newRecordsToSave: AttendanceRecord[] = [];

    importedList.forEach((recData, index) => {
      const existingIndex = currentList.findIndex(
        r => r.nik.trim().toLowerCase() === recData.nik.trim().toLowerCase() && r.tanggal === recData.tanggal
      );

      if (existingIndex !== -1) {
        if (overwriteDuplicates) {
          const updatedRec: AttendanceRecord = {
            ...recData,
            id: currentList[existingIndex].id
          };
          currentList[existingIndex] = updatedRec;
          newRecordsToSave.push(updatedRec);
        }
      } else {
        const newRec: AttendanceRecord = {
          ...recData,
          id: `rec-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 6)}`
        };
        currentList.push(newRec);
        newRecordsToSave.push(newRec);
      }
    });

    setAttendance(currentList);
    localStorage.setItem('hr_kra_attendance', JSON.stringify(currentList));

    newRecordsToSave.forEach((rec) => {
      setDoc(getAppDoc('attendance', rec.id), rec).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/attendance/${rec.id}`);
      });
    });
  };

  // Biometric Audit Trail Logger
  const logBiometricAudit = (entry: Omit<BiometricAuditLog, 'id' | 'timestamp'>) => {
    const logItem: BiometricAuditLog = {
      ...entry,
      id: generateUniqueDocId('bioaudit'),
      timestamp: new Date().toISOString(),
    };
    const updated = [logItem, ...biometricAuditLogsRef.current].slice(0, 500);
    biometricAuditLogsRef.current = updated;
    setBiometricAuditLogs(updated);
    localStorage.setItem('hr_kra_biometric_audit_logs', JSON.stringify(updated));
    if (typeof navigator === 'undefined' || navigator.onLine) {
      setDoc(getAppDoc('biometric_audit_logs', logItem.id), logItem, { merge: true }).catch((err) => {
        console.warn('Audit log write deferred/offline:', err?.message || err);
      });
    }
  };

  const refreshOfflineQueue = async () => {
    try {
      const items = await getAllQueuedTransactions();
      setOfflineQueueItems(items);
    } catch (err) {
      console.warn('Failed reading offline queue:', err);
    }
  };

  const persistMergedAttendanceToDb = async (record: AttendanceRecord) => {
    const currentList = attendanceRef.current;
    const existingIdx = currentList.findIndex(
      (r) => r.id === record.id || (r.nik === record.nik && r.tanggal === record.tanggal)
    );

    let mergedRecord: AttendanceRecord;
    let nextList: AttendanceRecord[];
    if (existingIdx >= 0) {
      const prev = currentList[existingIdx];
      mergedRecord = {
        ...prev,
        ...record,
        id: prev.id,
        jamMasuk: record.jamMasuk || prev.jamMasuk,
        jamKeluar: record.jamKeluar || prev.jamKeluar,
        jamIstirahat: record.jamIstirahat || prev.jamIstirahat,
        jamKembali: record.jamKembali || prev.jamKembali,
        jamKerja: record.jamKerja > 0 ? record.jamKerja : prev.jamKerja,
        istirahat: record.istirahat > 0 ? record.istirahat : prev.istirahat,
        totalJamKerja: record.totalJamKerja > 0 ? record.totalJamKerja : prev.totalJamKerja,
        syncStatus: 'synced',
      };
      nextList = currentList.map((item, i) => (i === existingIdx ? mergedRecord : item));
    } else {
      mergedRecord = {
        ...record,
        syncStatus: 'synced',
      };
      nextList = [mergedRecord, ...currentList];
    }

    attendanceRef.current = nextList;
    setAttendance(nextList);
    localStorage.setItem('hr_kra_attendance', JSON.stringify(nextList));
    await setDoc(getAppDoc('attendance', mergedRecord.id), mergedRecord, { merge: true });
  };

  const syncOfflineAttendanceNow = async (): Promise<{ synced: number; rejected: number; remaining: number }> => {
    if (isSyncingOffline) {
      const current = await getAllQueuedTransactions().catch(() => []);
      return { synced: 0, rejected: 0, remaining: current.filter((i) => i.syncStatus !== 'synced').length };
    }
    setIsSyncingOffline(true);
    try {
      const res = await syncPendingOfflineQueue(async (tx) => {
        await persistMergedAttendanceToDb({
          ...tx.record,
          id: tx.existingRecordId || generateUniqueDocId('rec'),
          syncTransactionId: tx.transactionId,
          syncStatus: 'synced',
        });
        logBiometricAudit({
          action: 'OFFLINE_SYNC',
          outcome: 'SUCCESS',
          nik: tx.record.nik,
          nama: tx.record.nama,
          modelVersion: tx.verificationProof.modelVersion,
          similarityScore: tx.verificationProof.similarityScore,
          livenessPassed: tx.verificationProof.livenessPassed,
          livenessScore: tx.verificationProof.livenessScore,
          qualityScore: tx.verificationProof.qualityScore,
          reasonCode: 'OFFLINE_TX_SYNCED',
          message: `Sinkronisasi offline berhasil untuk ${tx.record.nama} (${tx.record.tanggal})`,
          transactionId: tx.transactionId,
        });
      });
      await refreshOfflineQueue();
      if (res.rejected > 0) {
        logBiometricAudit({
          action: 'OFFLINE_SYNC',
          outcome: 'REJECTED',
          modelVersion: 'SFace-128d-v1',
          reasonCode: 'OFFLINE_TX_REJECTED',
          message: `${res.rejected} transaksi offline ditolak saat validasi sinkronisasi server.`,
        });
      }
      return res;
    } finally {
      setIsSyncingOffline(false);
    }
  };

  useEffect(() => {
    refreshOfflineQueue();
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      syncOfflineAttendanceNow().catch((err) => {
        console.warn('Auto-sync offline attendance failed:', err);
      });
    };
    window.addEventListener('online', handleOnline);
    if (navigator.onLine) {
      handleOnline();
    }
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  const recordBiometricAttendance = async (params: {
    recordData: Omit<AttendanceRecord, 'id'>;
    existingId?: string;
    meta: {
      verificationMode: '1:1' | '1:N';
      similarityScore: number;
      livenessScore: number;
      livenessPassed: boolean;
      modelVersion: string;
      employeeId: string;
    };
  }): Promise<{ savedOnline: boolean; queuedOffline: boolean; transactionId: string; message: string }> => {
    const docId = params.existingId || generateUniqueDocId('rec');
    const fullRecord: AttendanceRecord = {
      ...params.recordData,
      id: docId,
      syncStatus: typeof navigator !== 'undefined' && navigator.onLine ? 'synced' : 'pending_offline',
    };

    const inferBioMode = (): 'masuk' | 'pulang' | 'istirahat' | 'kembali' => {
      if (params.recordData.jamKeluar) return 'pulang';
      if (params.recordData.jamKembali) return 'kembali';
      if (params.recordData.jamIstirahat) return 'istirahat';
      return 'masuk';
    };

    const signedTx = await createSignedOfflineTransaction({
      bioMode: inferBioMode(),
      record: params.recordData,
      existingRecordId: params.existingId || docId,
      matchMethod: params.meta.verificationMode,
      similarityScore: params.meta.similarityScore,
      livenessPassed: params.meta.livenessPassed,
      livenessScore: params.meta.livenessScore,
      challengesCompleted: ['BLINK'],
      qualityScore: 85,
    });
    fullRecord.syncTransactionId = signedTx.transactionId;

    const enqueueFallback = async (reasonMsg: string) => {
      const queuedRecord: AttendanceRecord = {
        ...fullRecord,
        syncStatus: 'pending_offline',
      };
      await enqueueOfflineAttendance({
        ...signedTx,
        record: queuedRecord,
      });
      await refreshOfflineQueue();

      // Update local React + localStorage state immediately so duplicate checks today work even offline
      const currentList = attendanceRef.current;
      const existingIdx = currentList.findIndex(
        (r) => r.id === queuedRecord.id || (r.nik === queuedRecord.nik && r.tanggal === queuedRecord.tanggal)
      );
      const nextList =
        existingIdx >= 0
          ? currentList.map((item, idx) => (idx === existingIdx ? queuedRecord : item))
          : [queuedRecord, ...currentList];
      attendanceRef.current = nextList;
      setAttendance(nextList);
      localStorage.setItem('hr_kra_attendance', JSON.stringify(nextList));

      return {
        savedOnline: false,
        queuedOffline: true,
        transactionId: signedTx.transactionId,
        message: reasonMsg,
      };
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return enqueueFallback('Koneksi offline: presensi terverifikasi & disimpan aman di antrean lokal terenkripsi hash (menunggu internet).');
    }

    try {
      const verifyResp = await fetch('/api/attendance/verify-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signedTx),
      });

      if (verifyResp.status === 400 || verifyResp.status === 403 || verifyResp.status === 409) {
        const errJson = await verifyResp.json().catch(() => ({}));
        throw new Error(errJson?.error || `Server menolak transaksi biometrik (HTTP ${verifyResp.status})`);
      }

      await persistMergedAttendanceToDb({
        ...fullRecord,
        syncStatus: 'synced',
      });

      return {
        savedOnline: true,
        queuedOffline: false,
        transactionId: signedTx.transactionId,
        message: 'Presensi biometrik terverifikasi & tersinkron ke Cloud Firestore.',
      };
    } catch (err: any) {
      // Network failure during online submission -> protect transaction inside tamper-evident offline queue
      const msg = String(err?.message || '');
      if (msg.includes('Server menolak')) {
        throw err;
      }
      return enqueueFallback('Jaringan terganggu saat sinkronisasi: presensi diamankan ke antrean offline untuk sinkronisasi otomatis.');
    }
  };

  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'id-ID';
      const voices = window.speechSynthesis.getVoices();
      const idVoice = voices.find(v => v.lang.toLowerCase().includes('id') || v.lang.toLowerCase().includes('indones'));
      if (idVoice) {
        utterance.voice = idVoice;
      }
      utterance.rate = 0.95;
      utterance.pitch = 1.05;
      window.speechSynthesis.speak(utterance);
    } else {
      console.warn("Speech Synthesis is not supported in this browser.");
    }
  };

  // Tarik Data Fingerprint (Read-only live Cloud Firestore sync — NEVER fabricates demo/random attendance data)
  const tarikDataFingerprint = async () => {
    try {
      const snap = await getDocs(getAppCollection('attendance'));
      const liveRecords: AttendanceRecord[] = [];
      snap.forEach((docSnap) => {
        liveRecords.push(docSnap.data() as AttendanceRecord);
      });
      liveRecords.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
      setAttendance(liveRecords);
      localStorage.setItem('hr_kra_attendance', JSON.stringify(liveRecords));

      const todayStr = new Date().toISOString().split('T')[0];
      const todayCount = liveRecords.filter((r) => r.tanggal === todayStr).length;

      if (liveRecords.length === 0) {
        alert('Database absensi saat ini kosong. Tidak ada data demo yang dibuat otomatis. Silakan kirim log mesin melalui panel API Fingerprint atau gunakan fitur Import Excel.');
      } else {
        alert(`Sinkronisasi Cloud Firestore selesai (${liveRecords.length} total log tersinkronisasi, ${todayCount} log untuk hari ini). Untuk memasukkan data baru dari mesin, gunakan panel API Fingerprint atau Import Excel.`);
      }
    } catch (err: any) {
      handleFirestoreError(err, OperationType.LIST, `apps/${APP_ID}/attendance`);
      alert(`Gagal menyinkronkan data absensi dari server: ${err?.message || err}`);
    }
  };

  // Helper to lock usersConfigured flag so demo user accounts are never restored
  const markUsersConfiguredInDb = () => {
    isUsersConfiguredRef.current = true;
    localStorage.setItem('hr_kra_users_configured', 'true');
    const nextStatus = {
      wasReset: Boolean(databaseStatus?.wasReset || isResetRef.current),
      seeded: Boolean(databaseStatus?.seeded ?? true),
      usersConfigured: true
    };
    setDatabaseStatus(nextStatus);
    localStorage.setItem('hr_kra_db_status', JSON.stringify(nextStatus));
    setDoc(getAppDoc('config', 'databaseStatus'), nextStatus).catch(console.error);
  };

  // Auth Actions
  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (!response.ok) return false;
      const result = await response.json();
      if (!result?.success || !result.user) return false;
      const authenticatedUser = result.user as UserAccount;
      delete authenticatedUser.password;
      setCurrentUserInternal(authenticatedUser);
      setIsAuthenticated(true);
      notifyAuthChanged();
      setActiveTab(authenticatedUser.role === 'Karyawan' ? 'dashboard_personal' : 'dashboard');
      return true;
    } catch {
      return false;
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      setIsAuthenticated(false);
      notifyAuthChanged();
      localStorage.removeItem('hr_is_authenticated');
    }
  };

  // User Management
  const addUser = (newUserRaw: Omit<UserAccount, 'id'>) => {
    markUsersConfiguredInDb();
    const newUser: UserAccount = {
      ...newUserRaw,
      id: generateUniqueDocId('u')
    };
    const { password: _newPassword, ...safeNewUser } = newUser;
    const updated = [...users, safeNewUser];
    setUsers(updated);
    localStorage.setItem('hr_kra_users', JSON.stringify(updated));
    setDoc(getAppDoc('users', newUser.id), newUser, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/users/${newUser.id}`);
    });
  };

  const updateUser = (updated: UserAccount) => {
    markUsersConfiguredInDb();
    const { password: _updatedPassword, ...safeUpdatedUser } = updated;
    const list = users.map(u => u.id === updated.id ? safeUpdatedUser : u);
    setUsers(list);
    localStorage.setItem('hr_kra_users', JSON.stringify(list));
    setDoc(getAppDoc('users', updated.id), updated, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/users/${updated.id}`);
    });
    if (currentUser.id === updated.id) {
      setCurrentUserInternal(safeUpdatedUser);
    }
  };

  const deleteUser = (id: string) => {
    markUsersConfiguredInDb();
    const list = users.filter(u => u.id !== id);
    setUsers(list);
    localStorage.setItem('hr_kra_users', JSON.stringify(list));
    deleteDoc(getAppDoc('users', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/users/${id}`);
    });
  };

  const deleteUsersBulk = (ids: string[]) => {
    markUsersConfiguredInDb();
    const idSet = new Set(ids);
    const list = users.filter(u => !idSet.has(u.id));
    setUsers(list);
    localStorage.setItem('hr_kra_users', JSON.stringify(list));
    ids.forEach(id => {
      deleteDoc(getAppDoc('users', id)).catch((err) => {
        handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/users/${id}`);
      });
    });
  };

  // Company Profile Management
  const updateCompanyProfile = (profile: CompanyProfile) => {
    setCompanyProfile(profile);
    localStorage.setItem('hr_kra_company_profile', JSON.stringify(profile));
    setDoc(getAppDoc('config', 'companyProfile'), profile, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/config/companyProfile`);
    });
  };

  // Work Schedule Management
  const updateWorkSchedule = (schedule: WorkScheduleConfig) => {
    setWorkSchedule(schedule);
    localStorage.setItem('hr_kra_work_schedule', JSON.stringify(schedule));
    setDoc(getAppDoc('config', 'workSchedule'), schedule, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/config/workSchedule`);
    });
  };

  // Payroll Parameters Management
  const updatePayrollParameters = (params: PayrollParameters) => {
    setPayrollParameters(params);
    localStorage.setItem('hr_kra_payroll_parameters', JSON.stringify(params));
    setDoc(getAppDoc('config', 'payrollParameters'), params, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/config/payrollParameters`);
    });
  };

  // Direksi Password Management
  const updateDireksiPassword = (newPassword: string) => {
    const cleaned = newPassword.trim();
    if (!cleaned) return;
    setDireksiPassword(cleaned);
    localStorage.setItem('hr_kra_direksi_password', cleaned);
    setDoc(getAppDoc('config', 'direksiSecurity'), {
      password: cleaned,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser?.nama || 'Admin'
    }, { merge: true }).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/config/direksiSecurity`);
    });
  };

  // Database Backup / Restore / Reset
  const backupData = () => {
    const data = {
      appId: APP_ID,
      employees,
      attendance,
      periods,
      users,
      companyProfile,
      workSchedule,
      payrollParameters,
      overtimeRecords,
      leaveCategories,
      leaveRecords,
      holidays,
      departments,
      jabatans,
      groups,
      mutations,
      prestasiRecords,
      pelanggaranSpRecords,
      jenisPotonganList,
      periodDeductions,
      biometricAuditLogs,
      version: '1.0.0',
      timestamp: new Date().toISOString()
    };
    return JSON.stringify(data, null, 2);
  };

  const restoreData = (jsonStr: string): boolean => {
    try {
      const parsed = JSON.parse(jsonStr);
      if (parsed.employees && parsed.attendance && parsed.periods && parsed.users) {
        const performRestore = async () => {
          if (parsed.departments) setDepartments(parsed.departments);
          if (parsed.jabatans) setJabatans(parsed.jabatans);
          if (parsed.groups) setGroups(parsed.groups);
          if (parsed.departments && parsed.jabatans && parsed.groups) {
            await setDoc(getAppDoc('config', 'masterLookups'), {
              departments: parsed.departments,
              jabatans: parsed.jabatans,
              groups: parsed.groups
            });
          }
          if (parsed.jenisPotonganList) {
            setJenisPotonganList(parsed.jenisPotonganList);
            for (const jp of parsed.jenisPotonganList) {
              await setDoc(getAppDoc('jenis_potongan', jp.id), jp);
            }
          }
          if (parsed.periodDeductions) {
            setPeriodDeductions(parsed.periodDeductions);
            for (const pd of parsed.periodDeductions) {
              await setDoc(getAppDoc('period_deductions', pd.id), pd);
            }
          }
          // Clear current in Firestore
          for (const emp of employees) {
            await deleteDoc(getAppDoc('employees', emp.id));
          }
          for (const rec of attendance) {
            await deleteDoc(getAppDoc('attendance', rec.id));
          }
          for (const p of periods) {
            await deleteDoc(getAppDoc('periods', p.id));
          }
          for (const u of users) {
            await deleteDoc(getAppDoc('users', u.id));
          }
          for (const o of overtimeRecords) {
            await deleteDoc(getAppDoc('overtime', o.id));
          }
          for (const lc of leaveCategories) {
            await deleteDoc(getAppDoc('leave_categories', lc.id));
          }
          for (const lr of leaveRecords) {
            await deleteDoc(getAppDoc('leave_records', lr.id));
          }
          for (const h of holidays) {
            await deleteDoc(getAppDoc('holidays', h.id));
          }

          // Write new to Firestore
          for (const emp of parsed.employees) {
            await setDoc(getAppDoc('employees', emp.id), emp);
          }
          for (const rec of parsed.attendance) {
            await setDoc(getAppDoc('attendance', rec.id), rec);
          }
          for (const p of parsed.periods) {
            await setDoc(getAppDoc('periods', p.id), p);
          }
          for (const u of parsed.users) {
            await setDoc(getAppDoc('users', u.id), u);
          }
          if (parsed.overtimeRecords) {
            for (const o of parsed.overtimeRecords) {
              await setDoc(getAppDoc('overtime', o.id), o);
            }
          }
          if (parsed.leaveCategories) {
            for (const lc of parsed.leaveCategories) {
              await setDoc(getAppDoc('leave_categories', lc.id), lc);
            }
          }
          if (parsed.leaveRecords) {
            for (const lr of parsed.leaveRecords) {
              await setDoc(getAppDoc('leave_records', lr.id), lr);
            }
          }
          if (parsed.holidays) {
            for (const h of parsed.holidays) {
              await setDoc(getAppDoc('holidays', h.id), h);
            }
          }
          if (parsed.mutations) {
            for (const m of parsed.mutations) {
              await setDoc(getAppDoc('mutations', m.id), m);
            }
          }
          if (parsed.prestasiRecords) {
            for (const p of parsed.prestasiRecords) {
              await setDoc(getAppDoc('prestasi', p.id), p);
            }
          }
          if (parsed.pelanggaranSpRecords) {
            for (const sp of parsed.pelanggaranSpRecords) {
              await setDoc(getAppDoc('pelanggaran_sp', sp.id), sp);
            }
          }
          if (parsed.biometricAuditLogs) {
            for (const logItem of parsed.biometricAuditLogs) {
              await setDoc(getAppDoc('biometric_audit_logs', logItem.id), logItem);
            }
          }

          if (parsed.companyProfile) {
            await setDoc(getAppDoc('config', 'companyProfile'), parsed.companyProfile);
          }
          if (parsed.payrollParameters) {
            await setDoc(getAppDoc('config', 'payrollParameters'), parsed.payrollParameters);
          }
          const restoredStatus = { wasReset: false, seeded: true, usersConfigured: true };
          isResetRef.current = false;
          isUsersConfiguredRef.current = true;
          localStorage.setItem('hr_kra_users_configured', 'true');
          setDatabaseStatus(restoredStatus);
          localStorage.setItem('hr_kra_db_status', JSON.stringify(restoredStatus));
          await setDoc(getAppDoc('config', 'databaseStatus'), restoredStatus).catch(console.error);
          alert('Database Cloud Firestore berhasil di-restore dari file cadangan.');
        };
        performRestore();
        return true;
      }
      throw new Error('Struktur file cadangan tidak valid.');
    } catch (err: any) {
      alert(`Gagal memulihkan database: ${err.message}`);
      return false;
    }
  };

  const resetAllData = async () => {
    // 1. Update Database Status first to prevent listeners from auto-seeding any demo/sample data
    const newStatus = { wasReset: true, seeded: false, usersConfigured: true };
    isResetRef.current = true;
    isUsersConfiguredRef.current = true;
    localStorage.setItem('hr_kra_users_configured', 'true');
    setDatabaseStatus(newStatus);
    localStorage.setItem('hr_kra_db_status', JSON.stringify(newStatus));
    await setDoc(getAppDoc('config', 'databaseStatus'), newStatus).catch(console.error);

    // 2. Immediately clear React states and localStorage so UI is instantly empty
    setEmployees([]);
    setAttendance([]);
    setPeriods([]);
    setOvertimeRecords([]);
    setLeaveRecords([]);
    setLeaveCategories([]);
    setHolidays([]);
    setDepartments([]);
    setJabatans([]);
    setGroups([]);
    setMutations([]);
    setPrestasiRecords([]);
    setPelanggaranSpRecords([]);
    setJenisPotonganList([]);
    setPeriodDeductions([]);
    setBiometricAuditLogs([]);
    clearOfflineQueueForTesting().then(() => setOfflineQueueItems([])).catch(() => {});

    localStorage.setItem('hr_kra_employees', JSON.stringify([]));
    localStorage.setItem('hr_kra_attendance', JSON.stringify([]));
    localStorage.setItem('hr_kra_periods', JSON.stringify([]));
    localStorage.setItem('hr_kra_overtime', JSON.stringify([]));
    localStorage.setItem('hr_kra_leave_records', JSON.stringify([]));
    localStorage.setItem('hr_kra_leave_categories', JSON.stringify([]));
    localStorage.setItem('hr_kra_holidays', JSON.stringify([]));
    localStorage.setItem('hr_kra_departments', JSON.stringify([]));
    localStorage.setItem('hr_kra_jabatans', JSON.stringify([]));
    localStorage.setItem('hr_kra_groups', JSON.stringify([]));
    localStorage.setItem('hr_kra_mutations', JSON.stringify([]));
    localStorage.setItem('hr_kra_prestasi', JSON.stringify([]));
    localStorage.setItem('hr_kra_pelanggaran_sp', JSON.stringify([]));
    localStorage.setItem('hr_kra_jenis_potongan', JSON.stringify([]));
    localStorage.setItem('hr_kra_period_deductions', JSON.stringify([]));
    localStorage.setItem('hr_kra_biometric_audit_logs', JSON.stringify([]));
    localStorage.removeItem('hr_kra_thr_manajemen_statuses');
    localStorage.removeItem('hr_kra_thr_manajemen_bonuses');
    localStorage.removeItem('hr_kra_thr_manajemen_notes');

    // NOTE: We MUST NOT clear hr_kra_users or hr_kra_current_user!
    // Akun pengguna dan hak akses tetap dipelihara sepenuhnya sesuai yang sudah disetting.

    // 3. Delete all operational documents directly from Firestore collections (querying Firestore directly to ensure no orphaned or demo records remain)
    const collectionsToClear = [
      'employees',
      'attendance',
      'periods',
      'overtime',
      'leave_records',
      'leave_categories',
      'holidays',
      'mutations',
      'prestasi',
      'pelanggaran_sp',
      'jenis_potongan',
      'period_deductions',
      'biometric_audit_logs'
    ];

    await Promise.all(
      collectionsToClear.map(async (colName) => {
        try {
          const snap = await getDocs(getAppCollection(colName));
          await Promise.all(
            snap.docs.map((docSnap) => deleteDoc(docSnap.ref).catch(() => {}))
          );
        } catch (err) {
          console.error(`Error clearing collection ${colName}:`, err);
        }
      })
    );

    await setDoc(getAppDoc('config', 'masterLookups'), {
      departments: [],
      jabatans: [],
      groups: []
    }).catch(console.error);

    alert('Database berhasil direset dan dikosongkan sepenuhnya tanpa data demo/contoh. Seluruh akun pengguna dan hak akses TETAP DIPELIHARA.');
  };

  // Safely purge ONLY known legacy demo documents from Cloud Firestore without deleting real production data
  const cleanLegacyDemoData = async (): Promise<{ deletedCount: number }> => {
    let deletedCount = 0;

    const demoEmployeeIds = new Set<string>(LEGACY_DEMO_SIGNATURES.employeeIds);
    const demoNiks = new Set<string>(LEGACY_DEMO_SIGNATURES.employeeNiks);
    const demoUserIds = new Set<string>(LEGACY_DEMO_SIGNATURES.demoUserIds);
    const demoUsernames = new Set<string>(LEGACY_DEMO_SIGNATURES.demoUsernames);

    const collectionIdMaps: { col: string; ids: Set<string>; checkNik?: boolean }[] = [
      { col: 'employees', ids: demoEmployeeIds, checkNik: true },
      { col: 'attendance', ids: new Set<string>(), checkNik: true },
      { col: 'periods', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.periodIds) },
      { col: 'overtime', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.overtimeIds), checkNik: true },
      { col: 'leave_categories', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.leaveCategoryIds) },
      { col: 'leave_records', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.leaveRecordIds), checkNik: true },
      { col: 'mutations', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.mutationIds), checkNik: true },
      { col: 'prestasi', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.prestasiIds), checkNik: true },
      { col: 'pelanggaran_sp', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.pelanggaranSpIds), checkNik: true },
      { col: 'jenis_potongan', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.jenisPotonganIds) },
      { col: 'period_deductions', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.periodDeductionIds), checkNik: true },
      { col: 'holidays', ids: new Set<string>(LEGACY_DEMO_SIGNATURES.holidayIds) },
    ];

    for (const target of collectionIdMaps) {
      try {
        const snap = await getDocs(getAppCollection(target.col));
        for (const docSnap of snap.docs) {
          const data: any = docSnap.data();
          const matchById = target.ids.has(docSnap.id);
          const matchByNik = Boolean(target.checkNik && data?.nik && demoNiks.has(String(data.nik)));
          const matchSeedAtt =
            target.col === 'attendance' &&
            (docSnap.id.startsWith('rec-sync-') || (data?.nik && demoNiks.has(String(data.nik))));
          if (matchById || matchByNik || matchSeedAtt) {
            await deleteDoc(docSnap.ref).catch(() => {});
            deletedCount++;
          }
        }
      } catch (err) {
        console.error(`Error cleaning legacy demo data in ${target.col}:`, err);
      }
    }

    // Remove legacy demo user accounts (manager/direktur/karyawan) unless currently logged in
    try {
      const userSnap = await getDocs(getAppCollection('users'));
      for (const docSnap of userSnap.docs) {
        const data: any = docSnap.data();
        const isCurrent = currentUser && (currentUser.id === docSnap.id || currentUser.username === data?.username);
        if (!isCurrent && (demoUserIds.has(docSnap.id) || (data?.username && demoUsernames.has(String(data.username))))) {
          await deleteDoc(docSnap.ref).catch(() => {});
          deletedCount++;
        }
      }
    } catch (err) {
      console.error('Error cleaning legacy demo users:', err);
    }

    // Remove demo master lookups not used by any remaining real employees
    const remainingEmpSnap = await getDocs(getAppCollection('employees')).catch(() => null);
    const usedDepts = new Set<string>();
    const usedJabs = new Set<string>();
    const usedGrps = new Set<string>();
    remainingEmpSnap?.forEach((d) => {
      const e = d.data() as Employee;
      if (e.departemen) usedDepts.add(e.departemen);
      if (e.jabatan) usedJabs.add(e.jabatan);
      if (e.grup) usedGrps.add(e.grup);
    });

    const demoDeptSet = new Set<string>(LEGACY_DEMO_SIGNATURES.demoDepartments);
    const demoJabSet = new Set<string>(LEGACY_DEMO_SIGNATURES.demoJabatans);
    const demoGrpSet = new Set<string>(LEGACY_DEMO_SIGNATURES.demoGroups);

    const cleanedDepts = departments.filter((d) => !demoDeptSet.has(d) || usedDepts.has(d));
    const cleanedJabs = jabatans.filter((j) => !demoJabSet.has(j) || usedJabs.has(j));
    const cleanedGrps = groups.filter((g) => !demoGrpSet.has(g) || usedGrps.has(g));

    if (
      cleanedDepts.length !== departments.length ||
      cleanedJabs.length !== jabatans.length ||
      cleanedGrps.length !== groups.length
    ) {
      saveMasterLookups(cleanedDepts, cleanedJabs, cleanedGrps);
      deletedCount++;
    }

    // Reset demo company profile name if still using old demo company name
    if (companyProfile.namaPerusahaan === 'PT. Karanganyar Makmur Sejahtera') {
      updateCompanyProfile(DEFAULT_COMPANY_PROFILE);
      deletedCount++;
    }

    return { deletedCount };
  };

  // Overtime CRUD handlers
  const addOvertimeRecord = (rec: Omit<OvertimeRecord, 'id'>) => {
    const newRec: OvertimeRecord = {
      ...rec,
      id: generateUniqueDocId('lembur')
    };
    const updated = [newRec, ...overtimeRecords];
    setOvertimeRecords(updated);
    localStorage.setItem('hr_kra_overtime', JSON.stringify(updated));
    setDoc(getAppDoc('overtime', newRec.id), newRec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/overtime/${newRec.id}`);
    });
  };

  const updateOvertimeRecord = (rec: OvertimeRecord) => {
    const updated = overtimeRecords.map(item => item.id === rec.id ? rec : item);
    setOvertimeRecords(updated);
    localStorage.setItem('hr_kra_overtime', JSON.stringify(updated));
    setDoc(getAppDoc('overtime', rec.id), rec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/overtime/${rec.id}`);
    });
  };

  const deleteOvertimeRecord = (id: string) => {
    const updated = overtimeRecords.filter(item => item.id !== id);
    setOvertimeRecords(updated);
    localStorage.setItem('hr_kra_overtime', JSON.stringify(updated));
    deleteDoc(getAppDoc('overtime', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/overtime/${id}`);
    });
  };

  // Leave Categories CRUD handlers
  const addLeaveCategory = (cat: Omit<LeaveCategory, 'id'>) => {
    const newCat: LeaveCategory = {
      ...cat,
      id: generateUniqueDocId('lc')
    };
    const updated = [...leaveCategories, newCat];
    setLeaveCategories(updated);
    localStorage.setItem('hr_kra_leave_categories', JSON.stringify(updated));
    setDoc(getAppDoc('leave_categories', newCat.id), newCat).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/leave_categories/${newCat.id}`);
    });
  };

  const updateLeaveCategory = (cat: LeaveCategory) => {
    const updated = leaveCategories.map(item => item.id === cat.id ? cat : item);
    setLeaveCategories(updated);
    localStorage.setItem('hr_kra_leave_categories', JSON.stringify(updated));
    setDoc(getAppDoc('leave_categories', cat.id), cat).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/leave_categories/${cat.id}`);
    });
  };

  const deleteLeaveCategory = (id: string) => {
    const updated = leaveCategories.filter(item => item.id !== id);
    setLeaveCategories(updated);
    localStorage.setItem('hr_kra_leave_categories', JSON.stringify(updated));
    deleteDoc(getAppDoc('leave_categories', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/leave_categories/${id}`);
    });
  };

  // Leave Records CRUD handlers
  const addLeaveRecord = (rec: Omit<LeaveRecord, 'id'>) => {
    const newRec: LeaveRecord = {
      ...rec,
      id: generateUniqueDocId('leave')
    };
    const updated = [newRec, ...leaveRecords];
    setLeaveRecords(updated);
    localStorage.setItem('hr_kra_leave_records', JSON.stringify(updated));
    setDoc(getAppDoc('leave_records', newRec.id), newRec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/leave_records/${newRec.id}`);
    });
  };

  const updateLeaveRecord = (rec: LeaveRecord) => {
    const updated = leaveRecords.map(item => item.id === rec.id ? rec : item);
    setLeaveRecords(updated);
    localStorage.setItem('hr_kra_leave_records', JSON.stringify(updated));
    setDoc(getAppDoc('leave_records', rec.id), rec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/leave_records/${rec.id}`);
    });
  };

  const deleteLeaveRecord = (id: string) => {
    const updated = leaveRecords.filter(item => item.id !== id);
    setLeaveRecords(updated);
    localStorage.setItem('hr_kra_leave_records', JSON.stringify(updated));
    deleteDoc(getAppDoc('leave_records', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/leave_records/${id}`);
    });
  };

  // Mutation & Contract & Resign CRUD handlers
  const addMutationRecord = (rec: Omit<MutationRecord, 'id' | 'createdAt'>) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const createdAtStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    
    const newRec: MutationRecord = {
      ...rec,
      id: generateUniqueDocId('mut'),
      createdAt: createdAtStr,
      createdBy: rec.createdBy || currentUser?.nama || 'Admin HRD'
    };
    const updated = [newRec, ...mutations];
    setMutations(updated);
    localStorage.setItem('hr_kra_mutations', JSON.stringify(updated));
    setDoc(getAppDoc('mutations', newRec.id), newRec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/mutations/${newRec.id}`);
    });
  };

  const deleteMutationRecord = (id: string) => {
    const updated = mutations.filter(item => item.id !== id);
    setMutations(updated);
    localStorage.setItem('hr_kra_mutations', JSON.stringify(updated));
    deleteDoc(getAppDoc('mutations', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/mutations/${id}`);
    });
  };

  const perpanjangKontrak = (
    employeeId: string, 
    params: { mulaiBaru: string; akhirBaru: string; durasiBaru: string; nomorSk?: string; alasan?: string; keterangan?: string }
  ) => {
    const emp = employees.find(e => e.id === employeeId);
    if (!emp) return;

    const oldDurasi = emp.durasiKontrak || 'PKWT';
    const oldMulai = emp.tanggalMulaiKontrak || emp.tanggalMasuk;
    const oldAkhir = emp.tanggalAkhirKontrak || '-';

    const updatedEmp: Employee = {
      ...emp,
      statusPekerjaan: 'Kontrak',
      statusKaryawan: 'Aktif',
      tanggalMulaiKontrak: params.mulaiBaru,
      tanggalAkhirKontrak: params.akhirBaru,
      durasiKontrak: params.durasiBaru,
      suratKeputusanMutasi: params.nomorSk || emp.suratKeputusanMutasi
    };

    updateEmployee(updatedEmp);

    addMutationRecord({
      employeeId: emp.id,
      nik: emp.nik,
      nama: emp.nama,
      tanggalEfektif: params.mulaiBaru,
      jenisMutasi: 'Perpanjangan Kontrak',
      statusSebelumnya: `Kontrak (${oldDurasi}) s/d ${oldAkhir}`,
      statusBaru: `Kontrak (${params.durasiBaru}) s/d ${params.akhirBaru}`,
      kontrakSebelumnya: {
        mulai: oldMulai,
        akhir: oldAkhir,
        durasi: oldDurasi
      },
      kontrakBaru: {
        mulai: params.mulaiBaru,
        akhir: params.akhirBaru,
        durasi: params.durasiBaru
      },
      nomorSk: params.nomorSk || `SK-HR/PKWT/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${Math.floor(100 + Math.random() * 900)}`,
      alasan: params.alasan || 'Perpanjangan kontrak kerja PKWT',
      keterangan: params.keterangan,
      createdBy: currentUser?.nama || 'Admin HRD'
    });
  };

  const angkatKaryawanTetap = (
    employeeId: string, 
    params: { tanggalEfektif: string; nomorSk?: string; alasan?: string; keterangan?: string; penyesuaianGaji?: number }
  ) => {
    const emp = employees.find(e => e.id === employeeId);
    if (!emp) return;

    const oldStatus = emp.statusPekerjaan;
    const updatedEmp: Employee = {
      ...emp,
      statusPekerjaan: 'Karyawan Tetap',
      statusKaryawan: 'Aktif',
      tanggalAkhirKontrak: undefined,
      durasiKontrak: undefined,
      suratKeputusanMutasi: params.nomorSk || emp.suratKeputusanMutasi,
      ...(params.penyesuaianGaji ? { gajiPokok: params.penyesuaianGaji } : {})
    };

    updateEmployee(updatedEmp);

    addMutationRecord({
      employeeId: emp.id,
      nik: emp.nik,
      nama: emp.nama,
      tanggalEfektif: params.tanggalEfektif,
      jenisMutasi: 'Pengangkatan Karyawan Tetap',
      statusSebelumnya: oldStatus,
      statusBaru: 'Karyawan Tetap (PKWTT)',
      kontrakSebelumnya: {
        mulai: emp.tanggalMulaiKontrak,
        akhir: emp.tanggalAkhirKontrak,
        durasi: emp.durasiKontrak
      },
      nomorSk: params.nomorSk || `SK-DIR/PKWTT/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${Math.floor(100 + Math.random() * 900)}`,
      alasan: params.alasan || 'Pengangkatan karyawan tetap (PKWTT) atas dasar evaluasi kinerja',
      keterangan: params.keterangan,
      createdBy: currentUser?.nama || 'Admin HRD'
    });
  };

  const prosesResignKaryawan = (
    employeeId: string, 
    params: { 
      tanggalResign: string; 
      alasanResign: string; 
      nomorSk?: string; 
      keteranganResign?: string; 
      clearanceStatus?: { 
        asetDiserahkan: boolean; 
        idCardDikembalikan: boolean; 
        pekerjaanDiserahterimakan: boolean; 
        clearanceKeuangan: boolean 
      } 
    }
  ) => {
    const emp = employees.find(e => e.id === employeeId);
    if (!emp) return;

    const updatedEmp: Employee = {
      ...emp,
      statusKaryawan: 'Resign',
      tanggalResign: params.tanggalResign,
      alasanResign: params.alasanResign,
      keteranganResign: params.keteranganResign,
      suratKeputusanMutasi: params.nomorSk || emp.suratKeputusanMutasi,
      clearanceStatus: params.clearanceStatus || {
        asetDiserahkan: false,
        idCardDikembalikan: false,
        pekerjaanDiserahterimakan: false,
        clearanceKeuangan: false
      }
    };

    updateEmployee(updatedEmp);

    addMutationRecord({
      employeeId: emp.id,
      nik: emp.nik,
      nama: emp.nama,
      tanggalEfektif: params.tanggalResign,
      jenisMutasi: 'Resign / Pengunduran Diri',
      statusSebelumnya: `${emp.statusPekerjaan} (${emp.statusKaryawan || 'Aktif'})`,
      statusBaru: 'Resign / Non-Aktif',
      alasan: params.alasanResign,
      keterangan: params.keteranganResign,
      nomorSk: params.nomorSk || `SK-HR/PKL/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${Math.floor(100 + Math.random() * 900)}`,
      clearanceStatus: params.clearanceStatus,
      createdBy: currentUser?.nama || 'Admin HRD'
    });
  };

  const reaktivasiKaryawan = (
    employeeId: string, 
    params: { tanggalEfektif: string; statusBaru?: string; nomorSk?: string; keterangan?: string }
  ) => {
    const emp = employees.find(e => e.id === employeeId);
    if (!emp) return;

    const targetStatus = params.statusBaru || emp.statusPekerjaan || 'Kontrak';
    const updatedEmp: Employee = {
      ...emp,
      statusKaryawan: 'Aktif',
      statusPekerjaan: targetStatus,
      tanggalResign: undefined,
      alasanResign: undefined,
      keteranganResign: undefined,
      suratKeputusanMutasi: params.nomorSk || emp.suratKeputusanMutasi
    };

    updateEmployee(updatedEmp);

    addMutationRecord({
      employeeId: emp.id,
      nik: emp.nik,
      nama: emp.nama,
      tanggalEfektif: params.tanggalEfektif,
      jenisMutasi: 'Reaktivasi Karyawan',
      statusSebelumnya: 'Resign / Non-Aktif',
      statusBaru: `Karyawan Aktif (${targetStatus})`,
      nomorSk: params.nomorSk || `SK-HR/REAKTIVASI/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${Math.floor(100 + Math.random() * 900)}`,
      alasan: 'Reaktivasi kembali karyawan bekerja',
      keterangan: params.keterangan,
      createdBy: currentUser?.nama || 'Admin HRD'
    });
  };

  const prosesMutasiInternal = (
    employeeId: string, 
    params: { newJabatan?: string; newDepartemen?: string; newGrup?: string; tanggalEfektif: string; nomorSk?: string; alasan?: string; keterangan?: string }
  ) => {
    const emp = employees.find(e => e.id === employeeId);
    if (!emp) return;

    const oldJabatan = emp.jabatan;
    const oldDept = emp.departemen;
    const updatedEmp: Employee = {
      ...emp,
      ...(params.newJabatan ? { jabatan: params.newJabatan } : {}),
      ...(params.newDepartemen ? { departemen: params.newDepartemen } : {}),
      ...(params.newGrup ? { grup: params.newGrup } : {}),
      suratKeputusanMutasi: params.nomorSk || emp.suratKeputusanMutasi
    };

    updateEmployee(updatedEmp);

    let jenis: any = 'Mutasi Jabatan';
    if (params.newDepartemen && params.newDepartemen !== oldDept && (!params.newJabatan || params.newJabatan === oldJabatan)) {
      jenis = 'Mutasi Divisi';
    }

    addMutationRecord({
      employeeId: emp.id,
      nik: emp.nik,
      nama: emp.nama,
      tanggalEfektif: params.tanggalEfektif,
      jenisMutasi: jenis,
      statusSebelumnya: `${oldJabatan} (${oldDept})`,
      statusBaru: `${params.newJabatan || oldJabatan} (${params.newDepartemen || oldDept})`,
      jabatanSebelumnya: oldJabatan,
      jabatanBaru: params.newJabatan || oldJabatan,
      departemenSebelumnya: oldDept,
      departemenBaru: params.newDepartemen || oldDept,
      nomorSk: params.nomorSk || `SK-HR/MUTASI/${new Date().getFullYear()}/${String(new Date().getMonth() + 1).padStart(2, '0')}/${Math.floor(100 + Math.random() * 900)}`,
      alasan: params.alasan || 'Rotasi dan penataan organisasi internal',
      keterangan: params.keterangan,
      createdBy: currentUser?.nama || 'Admin HRD'
    });
  };

  // Prestasi Karyawan CRUD
  const addPrestasiRecord = (rec: Omit<PrestasiRecord, 'id' | 'createdAt'>) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const createdAtStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    
    const newRec: PrestasiRecord = {
      ...rec,
      id: generateUniqueDocId('pres'),
      createdAt: createdAtStr,
      createdBy: rec.createdBy || currentUser?.nama || 'Admin HRD'
    };
    const updated = [newRec, ...prestasiRecords];
    setPrestasiRecords(updated);
    localStorage.setItem('hr_kra_prestasi', JSON.stringify(updated));
    setDoc(getAppDoc('prestasi', newRec.id), newRec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/prestasi/${newRec.id}`);
    });
  };

  const updatePrestasiRecord = (rec: PrestasiRecord) => {
    const updated = prestasiRecords.map(item => item.id === rec.id ? rec : item);
    setPrestasiRecords(updated);
    localStorage.setItem('hr_kra_prestasi', JSON.stringify(updated));
    setDoc(getAppDoc('prestasi', rec.id), rec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/prestasi/${rec.id}`);
    });
  };

  const deletePrestasiRecord = (id: string) => {
    const updated = prestasiRecords.filter(item => item.id !== id);
    setPrestasiRecords(updated);
    localStorage.setItem('hr_kra_prestasi', JSON.stringify(updated));
    deleteDoc(getAppDoc('prestasi', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/prestasi/${id}`);
    });
  };

  // Pelanggaran & SP CRUD
  const addPelanggaranSpRecord = (rec: Omit<PelanggaranSpRecord, 'id' | 'createdAt'>) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const createdAtStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    
    const newRec: PelanggaranSpRecord = {
      ...rec,
      id: generateUniqueDocId('sp'),
      createdAt: createdAtStr,
      createdBy: rec.createdBy || currentUser?.nama || 'Admin HRD'
    };
    const updated = [newRec, ...pelanggaranSpRecords];
    setPelanggaranSpRecords(updated);
    localStorage.setItem('hr_kra_pelanggaran_sp', JSON.stringify(updated));
    setDoc(getAppDoc('pelanggaran_sp', newRec.id), newRec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/pelanggaran_sp/${newRec.id}`);
    });
  };

  const updatePelanggaranSpRecord = (rec: PelanggaranSpRecord) => {
    const updated = pelanggaranSpRecords.map(item => item.id === rec.id ? rec : item);
    setPelanggaranSpRecords(updated);
    localStorage.setItem('hr_kra_pelanggaran_sp', JSON.stringify(updated));
    setDoc(getAppDoc('pelanggaran_sp', rec.id), rec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/pelanggaran_sp/${rec.id}`);
    });
  };

  const deletePelanggaranSpRecord = (id: string) => {
    const updated = pelanggaranSpRecords.filter(item => item.id !== id);
    setPelanggaranSpRecords(updated);
    localStorage.setItem('hr_kra_pelanggaran_sp', JSON.stringify(updated));
    deleteDoc(getAppDoc('pelanggaran_sp', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/pelanggaran_sp/${id}`);
    });
  };

  const batalkanSpRecord = (id: string, catatanPemutihan: string) => {
    const existing = pelanggaranSpRecords.find(item => item.id === id);
    if (!existing) return;
    const updatedRec: PelanggaranSpRecord = {
      ...existing,
      statusSp: 'Dibatalkan / Pemulihan',
      catatanPemutihan: catatanPemutihan || 'Pemutihan sanksi / pembatalan surat peringatan oleh manajemen.'
    };
    updatePelanggaranSpRecord(updatedRec);
  };

  // ==========================================
  // POTONGAN NON-PERMANEN (KOPERASI & LAINNYA) HANDLERS
  // ==========================================
  const addJenisPotongan = (item: Omit<JenisPotonganItem, 'id'>) => {
    localStorage.setItem('hr_kra_jenis_potongan_configured', 'true');
    const newId = generateUniqueDocId('pot');
    const newRecord: JenisPotonganItem = {
      ...item,
      id: newId
    };
    const updated = [...jenisPotonganList, newRecord];
    setJenisPotonganList(updated);
    localStorage.setItem('hr_kra_jenis_potongan', JSON.stringify(updated));
    setDoc(getAppDoc('jenis_potongan', newId), newRecord).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/jenis_potongan/${newId}`);
    });
  };

  const updateJenisPotongan = (item: JenisPotonganItem) => {
    localStorage.setItem('hr_kra_jenis_potongan_configured', 'true');
    const updated = jenisPotonganList.map(p => p.id === item.id ? item : p);
    setJenisPotonganList(updated);
    localStorage.setItem('hr_kra_jenis_potongan', JSON.stringify(updated));
    setDoc(getAppDoc('jenis_potongan', item.id), item).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/jenis_potongan/${item.id}`);
    });
  };

  const deleteJenisPotongan = (id: string) => {
    localStorage.setItem('hr_kra_jenis_potongan_configured', 'true');
    const targetItem = jenisPotonganList.find(p => p.id === id);
    const updated = jenisPotonganList.filter(p => p.id !== id);
    setJenisPotonganList(updated);
    localStorage.setItem('hr_kra_jenis_potongan', JSON.stringify(updated));
    deleteDoc(getAppDoc('jenis_potongan', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/jenis_potongan/${id}`);
    });

    // Also remove any items matching this deleted jenisPotongan from periodDeductions so totals update cleanly
    if (targetItem) {
      let pdChanged = false;
      const nextPd = periodDeductions.map(pd => {
        const filteredItems = (pd.items || []).filter(
          it => it.jenisPotonganId !== id && it.jenisPotonganNama?.toLowerCase() !== targetItem.nama.toLowerCase()
        );
        if (filteredItems.length !== (pd.items || []).length) {
          pdChanged = true;
          const newTotal = filteredItems.reduce((s, it) => s + (Number(it.nominal) || 0), 0);
          const updatedPd = { ...pd, items: filteredItems, totalPotongan: newTotal };
          setDoc(getAppDoc('period_deductions', pd.id), updatedPd).catch(console.error);
          return updatedPd;
        }
        return pd;
      });
      if (pdChanged) {
        setPeriodDeductions(nextPd);
        localStorage.setItem('hr_kra_period_deductions', JSON.stringify(nextPd));
      }
    }
  };

  const saveEmployeePeriodDeduction = (deduction: EmployeePeriodDeduction) => {
    const total = (deduction.items || []).reduce((sum, it) => sum + (Number(it.nominal) || 0), 0);
    const recId = deduction.id || `${deduction.periodeKey}_${deduction.nik}`;
    const fullRec: EmployeePeriodDeduction = {
      ...deduction,
      id: recId,
      totalPotongan: total,
      updatedAt: new Date().toISOString(),
      updatedBy: currentUser.nama
    };

    const existingIdx = periodDeductions.findIndex(d => d.id === recId || (d.periodeKey === deduction.periodeKey && d.nik === deduction.nik));
    let updated: EmployeePeriodDeduction[];
    if (existingIdx >= 0) {
      updated = [...periodDeductions];
      updated[existingIdx] = fullRec;
    } else {
      updated = [...periodDeductions, fullRec];
    }
    setPeriodDeductions(updated);
    localStorage.setItem('hr_kra_period_deductions', JSON.stringify(updated));
    setDoc(getAppDoc('period_deductions', recId), fullRec).catch((err) => {
      handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/period_deductions/${recId}`);
    });
  };

  const saveBulkPeriodDeductions = (deductions: EmployeePeriodDeduction[]) => {
    const map = new Map<string, EmployeePeriodDeduction>();
    periodDeductions.forEach(d => map.set(d.id, d));

    deductions.forEach(d => {
      const total = (d.items || []).reduce((sum, it) => sum + (Number(it.nominal) || 0), 0);
      const recId = d.id || `${d.periodeKey}_${d.nik}`;
      const fullRec: EmployeePeriodDeduction = {
        ...d,
        id: recId,
        totalPotongan: total,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.nama
      };
      map.set(recId, fullRec);
      setDoc(getAppDoc('period_deductions', recId), fullRec).catch((err) => {
        handleFirestoreError(err, OperationType.WRITE, `apps/${APP_ID}/period_deductions/${recId}`);
      });
    });

    const updated = Array.from(map.values());
    setPeriodDeductions(updated);
    localStorage.setItem('hr_kra_period_deductions', JSON.stringify(updated));
  };

  const deleteEmployeePeriodDeduction = (id: string) => {
    const updated = periodDeductions.filter(d => d.id !== id);
    setPeriodDeductions(updated);
    localStorage.setItem('hr_kra_period_deductions', JSON.stringify(updated));
    deleteDoc(getAppDoc('period_deductions', id)).catch((err) => {
      handleFirestoreError(err, OperationType.DELETE, `apps/${APP_ID}/period_deductions/${id}`);
    });
  };

  const deleteBulkPeriodDeductions = (niks: string[], periodKey: string) => {
    if (!niks || niks.length === 0) return;
    
    // Explicitly set each selected employee's period deduction to Rp 0
    // so it doesn't fall back to inherited past deductions
    const zeroRecords: EmployeePeriodDeduction[] = niks.map(nik => {
      const emp = employees.find(e => e.nik === nik);
      return {
        id: `${periodKey}_${nik}`,
        periodeKey: periodKey,
        periodeNama: periodKey,
        nik,
        nama: emp?.nama || nik,
        jabatan: emp?.jabatan || '',
        departemen: emp?.departemen,
        items: [],
        totalPotongan: 0,
        catatan: 'Dihapus masal (Rp 0)',
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.nama
      };
    });

    saveBulkPeriodDeductions(zeroRecords);
  };

  // Global Delete Confirmation Modal State (Default code: 'hapus')
  const [deleteModalState, setDeleteModalState] = useState<ConfirmDeleteOptions | null>(null);

  const confirmDelete = (options: ConfirmDeleteOptions) => {
    setDeleteModalState(options);
  };

  const closeConfirmDelete = () => {
    setDeleteModalState(null);
  };

  const copyDeductionsFromPreviousPeriod = (fromPeriodKey: string, toPeriodKey: string, toPeriodNama: string): number => {
    const sourceRecords = periodDeductions.filter(d => d.periodeKey === fromPeriodKey);
    if (sourceRecords.length === 0) return 0;

    const newRecords: EmployeePeriodDeduction[] = [];
    sourceRecords.forEach(src => {
      const newId = `${toPeriodKey}_${src.nik}`;
      const copied: EmployeePeriodDeduction = {
        ...src,
        id: newId,
        periodeKey: toPeriodKey,
        periodeNama: toPeriodNama,
        items: src.items.map(it => ({ ...it, id: `det-${Date.now()}-${Math.random().toString(36).substring(2, 6)}` })),
        updatedAt: new Date().toISOString(),
        updatedBy: currentUser.nama
      };
      newRecords.push(copied);
    });
    saveBulkPeriodDeductions(newRecords);
    return newRecords.length;
  };

  const getDeductionForEmployeeAndPeriod = (nik: string, periodKey: string) => {
    // 1. Direct match for current period
    const direct = periodDeductions.find(d => d.periodeKey === periodKey && d.nik === nik);
    if (direct) {
      return { deduction: direct, isInherited: false };
    }
    // 2. Automatically inherit from the most recent prior period if not changed ("jika tidak ada perubahan maka masih mengikuti nilai potongan yang sudah diatur sebelumnya")
    const priors = periodDeductions
      .filter(d => d.nik === nik && d.periodeKey < periodKey)
      .sort((a, b) => b.periodeKey.localeCompare(a.periodeKey));
    if (priors.length > 0) {
      return { deduction: priors[0], isInherited: true, inheritedFromPeriodKey: priors[0].periodeKey };
    }
    return { deduction: null, isInherited: false };
  };

  const nowDate = new Date();
  const currYear = nowDate.getFullYear();
  const currMonthIdx = nowDate.getMonth();
  const monthNamesId = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const prevMonthDate = new Date(currYear, currMonthIdx - 1, 26);
  const currEndDate = new Date(currYear, currMonthIdx, 25);
  const fmtIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  const defaultPeriod: PayrollPeriod = {
    id: 'periode-default',
    namaPeriode: `Periode ${monthNamesId[currMonthIdx]} ${currYear}`,
    tanggalMulai: fmtIso(prevMonthDate),
    tanggalSelesai: fmtIso(currEndDate),
    status: 'Draft'
  };

  const currentPeriod = (periods && periods.length > 0) ? periods[0] : defaultPeriod;

  return (
    <AppContext.Provider value={{
      departments,
      addDepartment,
      updateDepartment,
      deleteDepartment,
      deleteDepartmentsBulk,
      jabatans,
      addJabatan,
      updateJabatan,
      deleteJabatan,
      deleteJabatansBulk,
      groups,
      addGroup,
      updateGroup,
      deleteGroup,
      deleteGroupsBulk,
      currentUser,
      employees,
      attendance,
      periods,
      currentPeriod,
      activeTab,
      darkMode,
      selectedPayrollEmpId,
      manajemenSubTab,
      setManajemenSubTab,
      navigateToPayrollConfig,
      setCurrentUser,
      setTab,
      setActiveTab: setTab,
      toggleDarkMode,
      isAuthenticated,
      login,
      logout,
      users,
      addUser,
      updateUser,
      deleteUser,
      deleteUsersBulk,
      companyProfile,
      updateCompanyProfile,
      workSchedule,
      updateWorkSchedule,
      payrollParameters,
      updatePayrollParameters,
      direksiPassword,
      updateDireksiPassword,
      addEmployee,
      updateEmployee,
      updateEmployeesBulk,
      bulkImportEmployees,
      deleteEmployee,
      addAttendanceRecord,
      updateAttendanceRecord,
      deleteAttendanceRecord,
      bulkImportAttendance,
      speakText,
      tarikDataFingerprint,
      resetAllData,
      cleanLegacyDemoData,
      dbConnectionStatus,
      backupData,
      restoreData,
      holidays,
      addHoliday,
      deleteHoliday,
      overtimeRecords,
      addOvertimeRecord,
      updateOvertimeRecord,
      deleteOvertimeRecord,
      leaveCategories,
      addLeaveCategory,
      updateLeaveCategory,
      deleteLeaveCategory,
      leaveRecords,
      addLeaveRecord,
      updateLeaveRecord,
      deleteLeaveRecord,
      mutations,
      addMutationRecord,
      deleteMutationRecord,
      perpanjangKontrak,
      angkatKaryawanTetap,
      prosesResignKaryawan,
      reaktivasiKaryawan,
      prosesMutasiInternal,
      prestasiRecords,
      addPrestasiRecord,
      updatePrestasiRecord,
      deletePrestasiRecord,
      pelanggaranSpRecords,
      addPelanggaranSpRecord,
      updatePelanggaranSpRecord,
      deletePelanggaranSpRecord,
      batalkanSpRecord,
      // Potongan Gaji Non-Permanen (Koperasi & Lainnya)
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
      biometricAuditLogs,
      logBiometricAudit,
      offlineQueueItems,
      pendingOfflineCount: offlineQueueItems.filter((i) => i.syncStatus !== 'synced').length,
      isSyncingOffline,
      refreshOfflineQueue,
      syncOfflineAttendanceNow,
      recordBiometricAttendance,
      confirmDelete,
      closeConfirmDelete
    }}>
      {children}
      <ConfirmDeleteModal
        isOpen={!!deleteModalState}
        options={deleteModalState}
        onClose={closeConfirmDelete}
      />
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
