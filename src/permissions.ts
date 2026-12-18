import { MenuPermission, UserAccount, UserRole } from './types';

export const ALL_MENU_ITEMS: { menuId: string; menuLabel: string; category: string }[] = [
  { menuId: 'dashboard', menuLabel: 'Dashboard Utama', category: 'Dashboard' },
  { menuId: 'dashboard_personal', menuLabel: 'Dashboard Personal', category: 'Dashboard' },
  { menuId: 'presensi', menuLabel: 'Presensi Biometrik (Wajah/FP)', category: 'Kehadiran & Absensi' },
  { menuId: 'absensi', menuLabel: 'Log Absensi Harian', category: 'Kehadiran & Absensi' },
  { menuId: 'lembur', menuLabel: 'Daftar Lembur Karyawan', category: 'Kehadiran & Absensi' },
  { menuId: 'cuti', menuLabel: 'Manajemen & Kategori Cuti', category: 'Kehadiran & Absensi' },
  { menuId: 'calendar_nasional', menuLabel: 'Kalender Hari Libur', category: 'Kehadiran & Absensi' },
  { menuId: 'karyawan', menuLabel: 'Database Karyawan (Data Induk)', category: 'Data Karyawan' },
  { menuId: 'karyawan_mutasi', menuLabel: 'Manajemen Mutasi Karyawan (Kontrak & Resign)', category: 'Data Karyawan' },
  { menuId: 'karyawan_prestasi', menuLabel: 'Prestasi & Penghargaan Karyawan', category: 'Data Karyawan' },
  { menuId: 'karyawan_sp', menuLabel: 'Pelanggaran & Manajemen SP (SP1, SP2, SP3)', category: 'Data Karyawan' },
  { menuId: 'payroll_config', menuLabel: 'Pengaturan Gaji Karyawan', category: 'Payroll / Penggajian' },
  { menuId: 'potongan_gaji', menuLabel: 'Potongan Non-Permanen (Koperasi)', category: 'Payroll / Penggajian' },
  { menuId: 'rekap_payroll', menuLabel: 'Rekap & Slip Gaji Bulanan', category: 'Payroll / Penggajian' },
  { menuId: 'thr', menuLabel: 'Pembayaran THR (Tunjangan Hari Raya)', category: 'Payroll / Penggajian' },
  { menuId: 'rekap_payroll_manajemen', menuLabel: 'Payroll Staff Manajemen', category: 'Payroll / Penggajian' },
  { menuId: 'settings_profil', menuLabel: 'Pengaturan Profil Perusahaan', category: 'Pengaturan Sistem' },
  { menuId: 'settings_user', menuLabel: 'Manajemen User & Hak Akses', category: 'Pengaturan Sistem' },
  { menuId: 'settings_database', menuLabel: 'Database Backup & Reset', category: 'Pengaturan Sistem' },
];

export function getDefaultPermissionsForRole(role: UserRole): MenuPermission[] {
  return ALL_MENU_ITEMS.map(item => {
    let view = false;
    let add = false;
    let edit = false;
    let del = false;

    if (role === 'Admin') {
      view = true;
      add = true;
      edit = true;
      del = true;
    } else if (role === 'Manajer') {
      if (item.menuId !== 'settings_database' && item.menuId !== 'rekap_payroll_manajemen') {
        view = true;
      }
      if (['absensi', 'lembur', 'cuti', 'karyawan', 'karyawan_mutasi', 'karyawan_prestasi', 'karyawan_sp', 'calendar_nasional', 'payroll_config', 'potongan_gaji', 'rekap_payroll', 'thr'].includes(item.menuId)) {
        add = true;
        edit = true;
      }
      if (['absensi', 'lembur', 'cuti', 'karyawan_mutasi', 'karyawan_prestasi', 'karyawan_sp', 'potongan_gaji', 'thr'].includes(item.menuId)) {
        del = true;
      }
    } else if (role === 'Direktur') {
      if (item.menuId !== 'settings_database') {
        view = true;
      }
    } else if (role === 'Karyawan') {
      if (['dashboard_personal', 'presensi', 'lembur', 'cuti', 'calendar_nasional', 'thr', 'karyawan_prestasi'].includes(item.menuId)) {
        view = true;
      }
      if (['lembur', 'cuti'].includes(item.menuId)) {
        add = true;
      }
    }

    return {
      menuId: item.menuId,
      menuLabel: item.menuLabel,
      category: item.category,
      view,
      add,
      edit,
      delete: del
    };
  });
}

export function hasPermission(
  user: UserAccount | undefined | null,
  menuId: string,
  action: 'view' | 'add' | 'edit' | 'delete' = 'view'
): boolean {
  if (!user) return false;

  // Custom permissions checklist takes precedence if present
  if (user.permissions && Array.isArray(user.permissions) && user.permissions.length > 0) {
    // Direct match
    const perm = user.permissions.find(p => p.menuId === menuId);
    if (perm) {
      return !!perm[action];
    }
    // If checking 'settings' in general, check if any settings_* sub-menu has permission
    if (menuId === 'settings') {
      return user.permissions.some(p => p.menuId.startsWith('settings_') && p[action]);
    }
  }

  // Fallback to role-based logic if permissions is empty or not configured
  if (user.role === 'Admin') return true;

  if (user.role === 'Manajer') {
    if (menuId === 'settings_database' || menuId === 'rekap_payroll_manajemen') return false;
    if (action === 'delete') {
      return ['absensi', 'lembur', 'cuti'].includes(menuId);
    }
    return true;
  }

  if (user.role === 'Direktur') {
    if (menuId === 'settings_database') return false;
    if (action === 'view') return true;
    return false;
  }

  if (user.role === 'Karyawan') {
    if (action === 'view') {
      return ['dashboard_personal', 'presensi', 'lembur', 'cuti', 'calendar_nasional'].includes(menuId);
    }
    if (action === 'add') {
      return ['lembur', 'cuti'].includes(menuId);
    }
    return false;
  }

  return false;
}
