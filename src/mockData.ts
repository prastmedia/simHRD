import {
  Employee,
  AttendanceRecord,
  PayrollPeriod,
  UserAccount,
  OvertimeRecord,
  LeaveCategory,
  LeaveRecord,
  MutationRecord,
  PrestasiRecord,
  PelanggaranSpRecord,
  JenisPotonganItem,
  EmployeePeriodDeduction
} from './types';

// Bootstrap administrator account (used ONLY in memory when Firestore `users` collection is completely empty)
// No demo employees or demo staff accounts are included.
export const initialUsers: UserAccount[] = [
  {
    id: 'u1',
    username: 'admin',
    password: 'admin',
    email: 'admin@sistem-hr.local',
    nama: 'Administrator',
    role: 'Admin'
  }
];

// All built-in demo / example operational data is intentionally empty.
export const initialDepartments: string[] = [];
export const initialJabatans: string[] = [];
export const initialGroups: string[] = [];
export const initialEmployees: Employee[] = [];
export const initialPeriods: PayrollPeriod[] = [];
export const initialLeaveCategories: LeaveCategory[] = [];
export const initialOvertimeRecords: OvertimeRecord[] = [];
export const initialLeaveRecords: LeaveRecord[] = [];
export const initialMutations: MutationRecord[] = [];
export const initialPrestasiRecords: PrestasiRecord[] = [];
export const initialPelanggaranSpRecords: PelanggaranSpRecord[] = [];
export const initialJenisPotongan: JenisPotonganItem[] = [];
export const initialEmployeePeriodDeductions: EmployeePeriodDeduction[] = [];

export function generateAttendanceRecords(_employees: Employee[]): AttendanceRecord[] {
  return [];
}

// Known legacy demo record IDs/signatures from earlier prototype builds.
// Used ONLY by the manual "Bersihkan Sisa Data Demo Bawaan" tool in Settings > Database
// so real production user data is never touched.
export const LEGACY_DEMO_SIGNATURES = {
  employeeIds: ['emp1', 'emp2', 'emp3', 'emp4', 'emp5', 'emp6', 'emp7'],
  employeeNiks: ['EMP001', 'EMP002', 'EMP003', 'EMP004', 'EMP005', 'EMP006', 'EMP007'],
  demoUserIds: ['u2', 'u3', 'u4'],
  demoUsernames: ['manager', 'direktur', 'karyawan'],
  periodIds: ['p1'],
  overtimeIds: ['ot1', 'ot2', 'ot3', 'ot4'],
  leaveCategoryIds: ['lc1', 'lc2', 'lc3', 'lc4', 'lc5', 'lc6', 'lc7'],
  leaveRecordIds: ['lr1', 'lr2', 'lr3'],
  mutationIds: ['mut1', 'mut2', 'mut3'],
  prestasiIds: ['pres1', 'pres2', 'pres3'],
  pelanggaranSpIds: ['sp1', 'sp2'],
  jenisPotonganIds: ['pot-kop-wajib', 'pot-kop-simpanan', 'pot-toko'],
  periodDeductionIds: [
    '2026-06_EMP001',
    '2026-06_EMP002',
    '2026-06_EMP003',
    '2026-06_EMP004',
    '2026-06_EMP005'
  ],
  holidayIds: [
    '2026-01-01',
    '2026-02-17',
    '2026-03-19',
    '2026-04-03',
    '2026-05-01',
    '2026-05-14',
    '2026-05-27',
    '2026-06-01',
    '2026-08-17',
    '2026-12-25'
  ],
  demoDepartments: [
    'Produksi & Manufaktur',
    'Quality Control (QC)',
    'Warehouse & Logistik',
    'Engineering & Maintenance',
    'HRD & Personalia',
    'Finance & Accounting',
    'Marketing & Sales',
    'Direksi & Manajemen'
  ],
  demoJabatans: [
    'Direktur Utama',
    'HRD Manager',
    'Supervisor Produksi',
    'Staff Keuangan',
    'Operator Produksi',
    'Operator Mesin',
    'Staff Administrasi',
    'Teknisi Maintenance',
    'Staff Gudang'
  ],
  demoGroups: [
    'Shift A (Pagi)',
    'Shift B (Siang)',
    'Shift C (Malam)',
    'Grup Non-Shift (Office)',
    'Grup Manajemen & Direksi'
  ]
} as const;
