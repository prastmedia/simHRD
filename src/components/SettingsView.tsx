import React, { useState, useRef, useEffect } from 'react';
import { useApp } from './AppContext';
import { FIREBASE_DB_INFO, getRuntimeEnvironmentInfo } from '../firebase';
import { CompanyProfile, UserAccount, UserRole, MenuPermission, WorkScheduleConfig, normalizeWorkSchedule } from '../types';
import { getDefaultPermissionsForRole, ALL_MENU_ITEMS, hasPermission } from '../permissions';
import { 
  Building2, 
  Users, 
  Database, 
  Upload, 
  Download, 
  RefreshCw, 
  Plus, 
  Trash2, 
  Edit, 
  Save, 
  ShieldAlert, 
  Check, 
  Copy, 
  X, 
  UserCheck, 
  Eye, 
  EyeOff,
  Building,
  Lock,
  Mail,
  Phone,
  Globe,
  MapPin,
  FileCode,
  CheckSquare,
  Square,
  Shield,
  Layers,
  AlertTriangle,
  Briefcase,
  FolderTree,
  Tag,
  Search,
  Clock,
  Timer,
  CheckCircle2,
  Calendar,
  Sliders
} from 'lucide-react';

type SettingsTab = 'profil' | 'jamKerja' | 'regulasiKhusus' | 'departemen' | 'jabatan' | 'grup' | 'user' | 'database';

export default function SettingsView() {
  const { 
    companyProfile, 
    updateCompanyProfile, 
    workSchedule,
    updateWorkSchedule,
    speakText,
    users, 
    addUser, 
    updateUser, 
    deleteUser,
    deleteUsersBulk,
    backupData, 
    restoreData, 
    resetAllData,
    cleanLegacyDemoData,
    dbConnectionStatus,
    employees,
    currentUser,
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
    direksiPassword,
    updateDireksiPassword,
    confirmDelete
  } = useApp();

  const [isCleaningDemo, setIsCleaningDemo] = useState(false);
  const [cleanDemoFeedback, setCleanDemoFeedback] = useState<string | null>(null);
  const runtimeEnv = getRuntimeEnvironmentInfo();

  const [activeSubTab, setActiveSubTab] = useState<SettingsTab>('profil');

  // Direksi Password quick update in Settings
  const [direksiPasswordSettingsInput, setDireksiPasswordSettingsInput] = useState(() => direksiPassword || 'direksi1234');
  const [direksiPasswordSavedMsg, setDireksiPasswordSavedMsg] = useState(false);

  useEffect(() => {
    if (direksiPassword) {
      setDireksiPasswordSettingsInput(direksiPassword);
    }
  }, [direksiPassword]);

  // Work Schedule Form State
  const [scheduleForm, setScheduleForm] = useState<WorkScheduleConfig>(() => normalizeWorkSchedule(workSchedule));
  const [scheduleSavedMsg, setScheduleSavedMsg] = useState(false);

  useEffect(() => {
    if (workSchedule) {
      setScheduleForm(normalizeWorkSchedule(workSchedule));
    }
  }, [workSchedule]);

  const handleSaveSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    updateWorkSchedule(scheduleForm);
    setScheduleSavedMsg(true);
    if (speakText) speakText('Pengaturan jam kerja dan presensi berhasil disimpan');
    setTimeout(() => setScheduleSavedMsg(false), 4000);
  };

  // Master Lookup Modals & Search State
  const [lookupSearch, setLookupSearch] = useState('');
  const [isAddLookupOpen, setIsAddLookupOpen] = useState(false);
  const [newLookupInput, setNewLookupInput] = useState('');

  const [editingLookup, setEditingLookup] = useState<{ type: 'departemen' | 'jabatan' | 'grup'; oldValue: string } | null>(null);
  const [editLookupInput, setEditLookupInput] = useState('');

  // Bulk Selection State for Departemen, Jabatan, Grup, and Users
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [selectedJabatans, setSelectedJabatans] = useState<string[]>([]);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);

  // Master Lookup Handlers
  const handleAddLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = newLookupInput.trim();
    if (!val) return;
    if (activeSubTab === 'departemen') {
      addDepartment(val);
    } else if (activeSubTab === 'jabatan') {
      addJabatan(val);
    } else if (activeSubTab === 'grup') {
      addGroup(val);
    }
    setNewLookupInput('');
    setIsAddLookupOpen(false);
  };

  const handleEditLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLookup) return;
    const val = editLookupInput.trim();
    if (!val) return;
    if (editingLookup.type === 'departemen') {
      updateDepartment(editingLookup.oldValue, val);
    } else if (editingLookup.type === 'jabatan') {
      updateJabatan(editingLookup.oldValue, val);
    } else if (editingLookup.type === 'grup') {
      updateGroup(editingLookup.oldValue, val);
    }
    setEditingLookup(null);
    setEditLookupInput('');
  };

  const handleDeleteLookupClick = (type: 'departemen' | 'jabatan' | 'grup', value: string) => {
    const label = type === 'departemen' ? 'Departemen / Divisi' : type === 'jabatan' ? 'Jabatan' : 'Grup Kerja / Shift';
    confirmDelete({
      title: `Hapus Master ${label}`,
      itemName: `${value} (${label})`,
      message: `Apakah Anda yakin ingin menghapus data master ${label} "${value}"? Data master ini akan dihapus dari pilihan sistem.`,
      confirmButtonText: `Hapus ${label}`,
      dangerDetails: [
        `Tipe Master: ${label}`,
        `Nama Data: ${value}`,
        'Data master ini akan dihapus dari opsi dropdown dan filter sistem.'
      ],
      onConfirm: () => {
        if (type === 'departemen') {
          deleteDepartment(value);
          setSelectedDepartments(prev => prev.filter(d => d !== value));
        } else if (type === 'jabatan') {
          deleteJabatan(value);
          setSelectedJabatans(prev => prev.filter(j => j !== value));
        } else if (type === 'grup') {
          deleteGroup(value);
          setSelectedGroups(prev => prev.filter(g => g !== value));
        }
      }
    });
  };

  const handleBulkDeleteLookupClick = (type: 'departemen' | 'jabatan' | 'grup' | 'user', items: string[]) => {
    const label = type === 'departemen' ? 'Departemen' : type === 'jabatan' ? 'Jabatan' : type === 'grup' ? 'Grup Kerja' : 'Akun Pengguna';
    confirmDelete({
      title: `Hapus Masal Master ${label}`,
      itemName: `${items.length} Data ${label} Terpilih`,
      message: `Apakah Anda yakin ingin menghapus ${items.length} data ${label} secara masal? Tindakan ini akan menghapus seluruh data yang dipilih secara permanen.`,
      confirmButtonText: `Ya, Hapus Masal (${items.length})`,
      dangerDetails: [
        `Tipe: ${label}`,
        `Jumlah yang dihapus: ${items.length} item`,
        'Seluruh item yang dipilih akan dihapus secara permanen dari sistem.'
      ],
      onConfirm: () => {
        if (type === 'departemen') {
          deleteDepartmentsBulk(items);
          setSelectedDepartments([]);
        } else if (type === 'jabatan') {
          deleteJabatansBulk(items);
          setSelectedJabatans([]);
        } else if (type === 'grup') {
          deleteGroupsBulk(items);
          setSelectedGroups([]);
        } else if (type === 'user') {
          deleteUsersBulk(items);
          setSelectedUsers([]);
        }
      }
    });
  };

  // Profile Form State
  const [profileForm, setProfileForm] = useState<CompanyProfile>({ ...companyProfile });
  const [logoPreview, setLogoPreview] = useState<string>(companyProfile.logoUrl || '');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // User Management State
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    nama: '',
    email: '',
    role: 'Karyawan' as UserRole,
    nik: ''
  });
  const [permissionsForm, setPermissionsForm] = useState<MenuPermission[]>([]);
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});

  // Database State
  const [copied, setCopied] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [pasteRestoreText, setPasteRestoreText] = useState('');
  const [fileRestoreError, setFileRestoreError] = useState('');
  const databaseFileInputRef = useRef<HTMLInputElement>(null);

  // Reset Modal State
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [resetConfirmationInput, setResetConfirmationInput] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // --- Profile Methods ---
  const handleProfileChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setProfileForm(prev => ({ ...prev, [name]: value }));
  };

  const handleLogoUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('File gambar terlalu besar! Maksimal ukuran file adalah 2MB.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setLogoPreview(base64String);
        setProfileForm(prev => ({ ...prev, logoUrl: base64String }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateCompanyProfile(profileForm);
    alert('Profil perusahaan berhasil diperbarui!');
  };

  // --- User Management Methods ---
  const togglePasswordVisibility = (userId: string) => {
    setShowPasswordMap(prev => ({ ...prev, [userId]: !prev[userId] }));
  };

  const openAddUserModal = () => {
    setEditingUser(null);
    setUserForm({
      username: '',
      password: '',
      nama: '',
      email: '',
      role: 'Karyawan',
      nik: ''
    });
    setPermissionsForm(getDefaultPermissionsForRole('Karyawan'));
    setIsUserModalOpen(true);
  };

  const openEditUserModal = (user: UserAccount) => {
    setEditingUser(user);
    setUserForm({
      username: user.username || '',
      password: user.password || '',
      nama: user.nama,
      email: user.email,
      role: user.role,
      nik: user.nik || ''
    });
    setPermissionsForm(
      user.permissions && user.permissions.length > 0 
        ? user.permissions 
        : getDefaultPermissionsForRole(user.role)
    );
    setIsUserModalOpen(true);
  };

  const handleRoleSelect = (newRole: UserRole) => {
    setUserForm(p => ({ ...p, role: newRole }));
    setPermissionsForm(getDefaultPermissionsForRole(newRole));
  };

  const handleTogglePermission = (menuId: string, action: 'view' | 'add' | 'edit' | 'delete') => {
    setPermissionsForm(prev => prev.map(p => {
      if (p.menuId === menuId) {
        const newVal = !p[action];
        if (action === 'view' && !newVal) {
          return { ...p, view: false, add: false, edit: false, delete: false };
        }
        if ((action === 'add' || action === 'edit' || action === 'delete') && newVal) {
          return { ...p, [action]: true, view: true };
        }
        return { ...p, [action]: newVal };
      }
      return p;
    }));
  };

  const handleToggleRowAll = (menuId: string) => {
    setPermissionsForm(prev => prev.map(p => {
      if (p.menuId === menuId) {
        const isAllChecked = p.view && p.add && p.edit && p.delete;
        return {
          ...p,
          view: !isAllChecked,
          add: !isAllChecked,
          edit: !isAllChecked,
          delete: !isAllChecked
        };
      }
      return p;
    }));
  };

  const handleSelectAllPermissions = () => {
    setPermissionsForm(prev => prev.map(p => ({
      ...p,
      view: true,
      add: true,
      edit: true,
      delete: true
    })));
  };

  const handleUnselectAllPermissions = () => {
    setPermissionsForm(prev => prev.map(p => ({
      ...p,
      view: false,
      add: false,
      edit: false,
      delete: false
    })));
  };

  const handleResetToRoleDefaults = () => {
    setPermissionsForm(getDefaultPermissionsForRole(userForm.role));
  };

  const handleUserFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userForm.username.trim() || (!editingUser && !userForm.password.trim()) || !userForm.nama.trim() || !userForm.email.trim()) {
      alert('Username, nama, dan email wajib diisi. Password wajib diisi saat membuat akun baru.');
      return;
    }
    if (userForm.password) {
      const passwordValid =
        userForm.password.length >= 6 &&
        userForm.password.length <= 1024 &&
        /[a-z]/.test(userForm.password) &&
        /[A-Z]/.test(userForm.password) &&
        /[0-9]/.test(userForm.password);
      if (!passwordValid) {
        alert('Password harus minimal 6 karakter dan mengandung huruf besar, huruf kecil, serta angka.');
        return;
      }
    }

    // Check username uniqueness (excluding current user when editing)
    const existingUsername = users.find(
      u => u.username?.toLowerCase() === userForm.username.toLowerCase() && (!editingUser || u.id !== editingUser.id)
    );
    if (existingUsername) {
      alert('Username sudah digunakan! Gunakan username lain.');
      return;
    }

    const payload: Omit<UserAccount, 'id'> & { id?: string } = {
      username: userForm.username.trim(),
      password: userForm.password,
      nama: userForm.nama.trim(),
      email: userForm.email.trim(),
      role: userForm.role,
      nik: userForm.role === 'Karyawan' || userForm.role === 'Manajer' || userForm.role === 'Direktur' ? userForm.nik : undefined,
      permissions: permissionsForm
    };

    if (editingUser) {
      updateUser({
        ...payload,
        id: editingUser.id
      } as UserAccount);
      alert('User berhasil diperbarui dengan hak akses ceklist!');
    } else {
      addUser(payload);
      alert('User baru berhasil ditambahkan dengan hak akses ceklist!');
    }
    setIsUserModalOpen(false);
  };

  const handleDeleteUserClick = (user: UserAccount) => {
    if (user.id === currentUser.id) {
      alert('Gagal menghapus: Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif digunakan.');
      return;
    }
    confirmDelete({
      title: 'Hapus Akun Pengguna',
      itemName: `${user.nama} (${user.username || user.email}) - Role: ${user.role}`,
      message: `Apakah Anda yakin ingin menghapus akun pengguna untuk "${user.nama}"? Hak akses login pengguna ini akan dicabut secara permanen.`,
      confirmButtonText: 'Hapus Akun User',
      dangerDetails: [
        `Nama: ${user.nama}`,
        `Username: ${user.username || '-'}`,
        `Role: ${user.role}`,
        'Pengguna tidak akan dapat login lagi ke dalam sistem HR.'
      ],
      onConfirm: () => {
        deleteUser(user.id);
      }
    });
  };

  // Group permissions by Category for modal rendering
  const permissionCategories = Array.from(new Set(ALL_MENU_ITEMS.map(i => i.category)));

  // --- Database Methods ---
  const handleBackupDownload = () => {
    const rawJson = backupData();
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(rawJson);
    const downloadAnchor = document.createElement('a');
    
    const today = new Date().toISOString().split('T')[0];
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `backup_hr_payroll_${today}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handleBackupToTextarea = () => {
    const rawJson = backupData();
    setBackupText(rawJson);
  };

  const handleCopyBackupText = () => {
    if (!backupText) return;
    navigator.clipboard.writeText(backupText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleFileRestoreClick = () => {
    databaseFileInputRef.current?.click();
  };

  const handleFileRestoreChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const content = event.target?.result as string;
          const success = restoreData(content);
          if (success) {
            e.target.value = ''; // clear input
          }
        } catch (err: any) {
          setFileRestoreError(`Gagal membaca file backup: ${err.message}`);
        }
      };
      reader.readAsText(file);
    }
  };

  const handlePasteRestoreSubmit = () => {
    if (!pasteRestoreText.trim()) {
      alert('Silakan tempel (paste) teks JSON backup terlebih dahulu.');
      return;
    }
    const success = restoreData(pasteRestoreText);
    if (success) {
      setPasteRestoreText('');
    }
  };

  const handleResetDatabaseClick = () => {
    setIsResetModalOpen(true);
    setResetConfirmationInput('');
  };

  const handleConfirmResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (resetConfirmationInput.trim().toUpperCase() !== 'RESET') {
      alert('Silakan ketik "RESET" dengan benar untuk mengonfirmasi tindakan ini.');
      return;
    }

    setIsResetting(true);
    try {
      await resetAllData();
      setIsResetModalOpen(false);
      setResetConfirmationInput('');
      
      // Synchronize local state with reset company profile
      setProfileForm({
        namaPerusahaan: companyProfile.namaPerusahaan,
        slogan: companyProfile.slogan,
        alamat: companyProfile.alamat,
        telepon: companyProfile.telepon,
        email: companyProfile.email,
        website: companyProfile.website,
        logoUrl: companyProfile.logoUrl || ''
      });
      setLogoPreview(companyProfile.logoUrl || '');
    } catch (err: any) {
      alert(`Terjadi kesalahan saat mereset database: ${err.message || err}`);
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6" id="settings-view-root">
      
      {/* Settings Navigation Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 dark:border-slate-800 gap-2">
        <button
          onClick={() => { setActiveSubTab('profil'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'profil'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Profil Perusahaan
        </button>

        <button
          onClick={() => { setActiveSubTab('jamKerja'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'jamKerja'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Jam Kerja & Presensi
        </button>

        <button
          onClick={() => { setActiveSubTab('regulasiKhusus'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'regulasiKhusus'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          REGULASI KHUSUS
        </button>

        <button
          onClick={() => { setActiveSubTab('departemen'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'departemen'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <FolderTree className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          Daftar Departemen / Divisi
        </button>

        <button
          onClick={() => { setActiveSubTab('jabatan'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'jabatan'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          Daftar Jabatan
        </button>

        <button
          onClick={() => { setActiveSubTab('grup'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'grup'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Tag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          Daftar Grup
        </button>

        <button
          onClick={() => { setActiveSubTab('user'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'user'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Users className="w-4 h-4" />
          Manajemen User & Hak Akses
        </button>

        <button
          onClick={() => { setActiveSubTab('database'); setLookupSearch(''); }}
          className={`px-4 py-3 text-xs font-black uppercase tracking-wider transition-all border-b-2 flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'database'
              ? 'border-brand-600 text-brand-600 dark:text-brand-400 font-black'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
          }`}
        >
          <Database className="w-4 h-4" />
          Database Backup & Reset
        </button>
      </div>

      {/* VIEW PANEL CONTENTS */}
      <div className="transition-all duration-300">
        
        {/* TAB 1: COMPANY PROFILE */}
        {activeSubTab === 'profil' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-fade-in">
            {/* Left Col: Logo & Preview Card */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs flex flex-col items-center justify-between space-y-6 text-center">
              <div className="space-y-4 w-full">
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-black uppercase tracking-widest block">Logo Resmi Perusahaan</span>
                
                <div className="mx-auto w-32 h-32 rounded-3xl bg-slate-50 dark:bg-slate-950 border-2 border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center p-3 relative overflow-hidden group">
                  {logoPreview ? (
                    <>
                      <img 
                        src={logoPreview} 
                        alt="Logo Perusahaan Preview" 
                        className="max-w-full max-h-full object-contain rounded-xl"
                        referrerPolicy="no-referrer"
                      />
                      <button 
                        onClick={() => {
                          setLogoPreview('');
                          setProfileForm(p => ({ ...p, logoUrl: '' }));
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        title="Hapus Logo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <Building className="w-12 h-12 text-slate-300 dark:text-slate-700" />
                  )}
                </div>

                <div className="space-y-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleLogoChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleLogoUploadClick}
                    className="inline-flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border border-slate-200 dark:border-slate-600 transition-all"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Unggah Berkas Logo
                  </button>
                  <p className="text-[10px] text-slate-400">Rekomendasi logo PNG transparan ukuran 512x512px (Max 2MB)</p>
                </div>
              </div>

              <div className="w-full border-t border-slate-100 dark:border-slate-700/60 pt-4 text-left space-y-2 font-mono text-[10px] text-slate-500">
                <div className="flex justify-between">
                  <span>Logo Tersemat:</span>
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    {logoPreview ? 'AKTIF (Base64 Encode)' : 'TIDAK ADA'}
                  </span>
                </div>
                <p className="text-[9px] text-slate-400 italic">
                  * Logo yang Anda unggah otomatis disematkan dalam kop surat Slip Gaji karyawan saat diekspor maupun diprintout.
                </p>
              </div>
            </div>

            {/* Right Col: Profile Form */}
            <div className="lg:col-span-2 bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs">
              <div className="border-b border-slate-100 dark:border-slate-700/60 pb-4 mb-5">
                <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">Identitas Legal Perusahaan</h3>
                <p className="text-xs text-slate-500 mt-1">Sesuaikan nama, alamat, kontak, dan slogan PT untuk diintegrasikan ke dalam ekspor rekap maupun printout slip gaji.</p>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Nama Perusahaan */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Nama Perusahaan / Instansi</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Building2 className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        name="namaPerusahaan"
                        value={profileForm.namaPerusahaan}
                        onChange={handleProfileChange}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-bold focus:outline-none focus:border-brand-500"
                        required
                      />
                    </div>
                  </div>

                  {/* Slogan */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Slogan / Tagline</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Globe className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        name="slogan"
                        value={profileForm.slogan}
                        onChange={handleProfileChange}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-semibold focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>

                  {/* Telepon */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">No. Telepon Resmi</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Phone className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        name="telepon"
                        value={profileForm.telepon}
                        onChange={handleProfileChange}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-semibold focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Email Kantor</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        type="email"
                        name="email"
                        value={profileForm.email}
                        onChange={handleProfileChange}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-semibold focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>

                  {/* Website */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Situs Web (URL)</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Globe className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        name="website"
                        value={profileForm.website}
                        onChange={handleProfileChange}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-semibold focus:outline-none focus:border-brand-500"
                      />
                    </div>
                  </div>

                  {/* Alamat */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Alamat Kantor Pusat</label>
                    <div className="relative">
                      <span className="absolute top-2.5 left-3 text-slate-400">
                        <MapPin className="w-4 h-4" />
                      </span>
                      <textarea
                        name="alamat"
                        rows={3}
                        value={profileForm.alamat}
                        onChange={handleProfileChange}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-700 dark:text-slate-300 font-semibold focus:outline-none focus:border-brand-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-700 flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md hover:shadow-lg transition-all"
                  >
                    <Save className="w-4 h-4" />
                    Simpan Perubahan Profil
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 2: PENGATURAN JAM KERJA MULTI-SHIFT, SABTU DAYSHIFT & JADWAL ISTIRAHAT */}
        {activeSubTab === 'jamKerja' && (
          <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
            {scheduleSavedMsg && (
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2 shadow-xs">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                <span>Pengaturan Jam Kerja Multi-Shift, Sabtu Dayshift & Jadwal Istirahat Berhasil Disimpan!</span>
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-700/80">
              <div>
                <h3 className="text-base font-extrabold uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                  Pengaturan Jam Kerja Standar, Multi-Shift & Jadwal Istirahat Presensi
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Atur jam kerja untuk Dayshift, Shift 1, 2, 3, jadwal khusus hari Sabtu Dayshift, serta pembedaan durasi istirahat Senin–Kamis dan hari Jum'at.
                </p>
              </div>

              <div className="flex items-center gap-2 bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800/60 px-3 py-1.5 rounded-xl shrink-0">
                <Calendar className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                <span className="text-xs font-bold text-brand-900 dark:text-brand-200">Total 4 Kategori Shift</span>
              </div>
            </div>

            <form onSubmit={handleSaveSchedule} className="space-y-8">
              {/* SECTION 1: SHIFT CONFIGURATIONS (DAYSHIFT, SHIFT 1, SHIFT 2, SHIFT 3) */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-indigo-600" />
                    1. Konfigurasi Jam Kerja Multi-Shift (Dayshift, Shift 1, 2, 3)
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Bisa disesuaikan untuk kebutuhan operasional pabrik/perkantoran
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* DAYSHIFT */}
                  <div className="bg-slate-50/80 dark:bg-slate-900/60 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 relative overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block"></span>
                        <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                          DAYSHIFT (Perkantoran / Standard)
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                        Default Utama
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Masuk
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.dayshift?.jamMasuk || scheduleForm.jamMasukStandard || '08:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                jamMasukStandard: val,
                                shifts: {
                                  ...norm.shifts,
                                  dayshift: { ...norm.shifts.dayshift, jamMasuk: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Pulang
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.dayshift?.jamPulang || scheduleForm.jamPulangStandard || '17:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                jamPulangStandard: val,
                                shifts: {
                                  ...norm.shifts,
                                  dayshift: { ...norm.shifts.dayshift, jamPulang: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-500">Toleransi Telat:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={scheduleForm.shifts?.dayshift?.toleransiKeterlambatanMenit ?? scheduleForm.toleransiKeterlambatanMenit ?? 15}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                toleransiKeterlambatanMenit: val,
                                shifts: {
                                  ...norm.shifts,
                                  dayshift: { ...norm.shifts.dayshift, toleransiKeterlambatanMenit: val }
                                }
                              };
                            });
                          }}
                          className="w-16 p-1 text-center bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg text-xs font-bold font-mono"
                        />
                        <span className="text-[10px] text-slate-500 font-bold">Menit</span>
                      </div>
                    </div>
                  </div>

                  {/* SHIFT 1 */}
                  <div className="bg-slate-50/80 dark:bg-slate-900/60 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 relative overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span>
                        <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                          SHIFT 1 (Pagi Operasional)
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300">
                        Shift 01
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Masuk
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.shift1?.jamMasuk || '07:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift1: { ...norm.shifts.shift1, jamMasuk: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Pulang
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.shift1?.jamPulang || '15:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift1: { ...norm.shifts.shift1, jamPulang: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-500">Toleransi Telat:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={scheduleForm.shifts?.shift1?.toleransiKeterlambatanMenit ?? 15}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift1: { ...norm.shifts.shift1, toleransiKeterlambatanMenit: val }
                                }
                              };
                            });
                          }}
                          className="w-16 p-1 text-center bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg text-xs font-bold font-mono"
                        />
                        <span className="text-[10px] text-slate-500 font-bold">Menit</span>
                      </div>
                    </div>
                  </div>

                  {/* SHIFT 2 */}
                  <div className="bg-slate-50/80 dark:bg-slate-900/60 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 relative overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-amber-500 inline-block"></span>
                        <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                          SHIFT 2 (Siang / Sore)
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                        Shift 02
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Masuk
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.shift2?.jamMasuk || '15:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift2: { ...norm.shifts.shift2, jamMasuk: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Pulang
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.shift2?.jamPulang || '23:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift2: { ...norm.shifts.shift2, jamPulang: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-500">Toleransi Telat:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={scheduleForm.shifts?.shift2?.toleransiKeterlambatanMenit ?? 15}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift2: { ...norm.shifts.shift2, toleransiKeterlambatanMenit: val }
                                }
                              };
                            });
                          }}
                          className="w-16 p-1 text-center bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg text-xs font-bold font-mono"
                        />
                        <span className="text-[10px] text-slate-500 font-bold">Menit</span>
                      </div>
                    </div>
                  </div>

                  {/* SHIFT 3 */}
                  <div className="bg-slate-50/80 dark:bg-slate-900/60 p-4.5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3.5 relative overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-indigo-500 inline-block"></span>
                        <span className="text-xs font-black uppercase text-slate-900 dark:text-white">
                          SHIFT 3 (Malam)
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300">
                        Shift 03
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Masuk
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.shift3?.jamMasuk || '23:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift3: { ...norm.shifts.shift3, jamMasuk: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
                          Jam Pulang
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.shifts?.shift3?.jamPulang || '07:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift3: { ...norm.shifts.shift3, jamPulang: val }
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-500">Toleransi Telat:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={scheduleForm.shifts?.shift3?.toleransiKeterlambatanMenit ?? 15}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                shifts: {
                                  ...norm.shifts,
                                  shift3: { ...norm.shifts.shift3, toleransiKeterlambatanMenit: val }
                                }
                              };
                            });
                          }}
                          className="w-16 p-1 text-center bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg text-xs font-bold font-mono"
                        />
                        <span className="text-[10px] text-slate-500 font-bold">Menit</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: PENGATURAN JAM KERJA HARI SABTU KHUSUS DAYSHIFT */}
              <div className="bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/40 p-5 rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-purple-200/60 dark:border-purple-900/40 pb-3">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-purple-900 dark:text-purple-200 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      2. Pengaturan Jam Kerja Hari Sabtu Khusus Dayshift
                    </h4>
                    <p className="text-[11px] text-purple-700 dark:text-purple-300 mt-0.5">
                      Atur ketentuan jam kerja singkat untuk karyawan kelompok Dayshift yang bekerja pada hari Sabtu.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-purple-900 dark:text-purple-200">Status Sabtu Dayshift:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleForm(prev => {
                          const norm = normalizeWorkSchedule(prev);
                          return {
                            ...norm,
                            sabtuDayshift: {
                              ...norm.sabtuDayshift,
                              aktifkan: !norm.sabtuDayshift.aktifkan
                            }
                          };
                        });
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-extrabold cursor-pointer border transition-colors ${
                        (scheduleForm.sabtuDayshift?.aktifkan ?? true)
                          ? 'bg-purple-600 text-white border-purple-600'
                          : 'bg-white dark:bg-slate-900 text-slate-500 border-slate-300'
                      }`}
                    >
                      {(scheduleForm.sabtuDayshift?.aktifkan ?? true) ? 'AKTIF (KERJA)' : 'NONAKTIF (LIBUR)'}
                    </button>
                  </div>
                </div>

                {(scheduleForm.sabtuDayshift?.aktifkan ?? true) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                    <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-purple-200/80 dark:border-purple-900/40">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Jam Masuk Sabtu
                      </label>
                      <input
                        type="time"
                        required
                        value={scheduleForm.sabtuDayshift?.jamMasuk || '08:00'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setScheduleForm(prev => {
                            const norm = normalizeWorkSchedule(prev);
                            return {
                              ...norm,
                              sabtuDayshift: {
                                ...norm.sabtuDayshift,
                                jamMasuk: val
                              }
                            };
                          });
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                      />
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-purple-200/80 dark:border-purple-900/40">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Jam Pulang Sabtu
                      </label>
                      <input
                        type="time"
                        required
                        value={scheduleForm.sabtuDayshift?.jamPulang || '13:00'}
                        onChange={(e) => {
                          const val = e.target.value;
                          setScheduleForm(prev => {
                            const norm = normalizeWorkSchedule(prev);
                            return {
                              ...norm,
                              sabtuDayshift: {
                                ...norm.sabtuDayshift,
                                jamPulang: val
                              }
                            };
                          });
                        }}
                        className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                      />
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-purple-200/80 dark:border-purple-900/40">
                      <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Durasi Istirahat Sabtu (Menit)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          max="120"
                          value={scheduleForm.sabtuDayshift?.durasiIstirahatMenit ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                sabtuDayshift: {
                                  ...norm.sabtuDayshift,
                                  durasiIstirahatMenit: val
                                }
                              };
                            });
                          }}
                          className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                        <span className="text-xs font-bold text-slate-400">Menit</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 3: PENGATURAN JAM ISTIRAHAT SENIN-KAMIS VS HARI JUMAT */}
              <div className="space-y-4">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Timer className="w-4 h-4 text-amber-600" />
                  3. Pengaturan Jam Istirahat Kerja (Senin–Kamis vs Hari Jum'at)
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* SENIN - KAMIS */}
                  <div className="bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 p-4.5 rounded-2xl space-y-3.5">
                    <div className="flex items-center justify-between border-b border-amber-200/60 dark:border-amber-900/40 pb-2">
                      <span className="text-xs font-black text-amber-900 dark:text-amber-200 uppercase tracking-wider">
                        SENIN - KAMIS (ISTIRAHAT STANDAR)
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200">
                        {scheduleForm.jadwalIstirahat?.durasiSeninKamisMenit || 60} Menit
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          Mulai Istirahat
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.jadwalIstirahat?.jamMulaiSeninKamis || '12:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                jadwalIstirahat: {
                                  ...norm.jadwalIstirahat,
                                  jamMulaiSeninKamis: val
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          Selesai Istirahat
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.jadwalIstirahat?.jamSelesaiSeninKamis || '13:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                jadwalIstirahat: {
                                  ...norm.jadwalIstirahat,
                                  jamSelesaiSeninKamis: val
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Durasi Menit Istirahat:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="180"
                          value={scheduleForm.jadwalIstirahat?.durasiSeninKamisMenit ?? scheduleForm.durasiIstirahatMenit ?? 60}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                durasiIstirahatMenit: val,
                                jadwalIstirahat: {
                                  ...norm.jadwalIstirahat,
                                  durasiSeninKamisMenit: val
                                }
                              };
                            });
                          }}
                          className="w-16 p-1 text-center bg-white dark:bg-slate-950 border border-amber-300 dark:border-amber-800 rounded-lg text-xs font-bold font-mono"
                        />
                        <span className="text-[10px] text-slate-500 font-bold">Menit</span>
                      </div>
                    </div>
                  </div>

                  {/* HARI JUMAT */}
                  <div className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 p-4.5 rounded-2xl space-y-3.5">
                    <div className="flex items-center justify-between border-b border-emerald-200/60 dark:border-emerald-900/40 pb-2">
                      <span className="text-xs font-black text-emerald-900 dark:text-emerald-200 uppercase tracking-wider flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        HARI JUM'AT (ISTIRAHAT & IBADAH)
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-200 dark:bg-emerald-900 text-emerald-900 dark:text-emerald-200">
                        {scheduleForm.jadwalIstirahat?.durasiJumatMenit || 90} Menit
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          Mulai Istirahat Jum'at
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.jadwalIstirahat?.jamMulaiJumat || '11:30'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                jadwalIstirahat: {
                                  ...norm.jadwalIstirahat,
                                  jamMulaiJumat: val
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          Selesai Istirahat Jum'at
                        </label>
                        <input
                          type="time"
                          required
                          value={scheduleForm.jadwalIstirahat?.jamSelesaiJumat || '13:00'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                jadwalIstirahat: {
                                  ...norm.jadwalIstirahat,
                                  jamSelesaiJumat: val
                                }
                              };
                            });
                          }}
                          className="w-full bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 rounded-xl px-3 py-2 text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Durasi Menit Istirahat Jum'at:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="0"
                          max="240"
                          value={scheduleForm.jadwalIstirahat?.durasiJumatMenit ?? 90}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                jadwalIstirahat: {
                                  ...norm.jadwalIstirahat,
                                  durasiJumatMenit: val
                                }
                              };
                            });
                          }}
                          className="w-16 p-1 text-center bg-white dark:bg-slate-950 border border-emerald-300 dark:border-emerald-800 rounded-lg text-xs font-bold font-mono"
                        />
                        <span className="text-[10px] text-slate-500 font-bold">Menit</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 4: PENGATURAN PERIODE PERHITUNGAN HARI KERJA & CUT-OFF PAYROLL */}
              <div className="bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 p-5 rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-blue-200/60 dark:border-blue-900/40 pb-3">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-blue-900 dark:text-blue-200 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      4. Pengaturan Periode Perhitungan Hari Kerja & Cut-Off Payroll
                    </h4>
                    <p className="text-[11px] text-blue-700 dark:text-blue-300 mt-0.5">
                      Tentukan rentang tanggal awal dan tutup buku bulanan untuk sinkronisasi rekap absensi, gaji, lembur, dan slip gaji di semua modul.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-bold text-blue-900 dark:text-blue-200 mr-1">Preset Cepat:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleForm(prev => {
                          const norm = normalizeWorkSchedule(prev);
                          return {
                            ...norm,
                            periodeCutoff: {
                              ...norm.periodeCutoff,
                              tanggalMulaiCutoff: 26,
                              tanggalTutupBuku: 25,
                              keterangan: 'Default Perusahaan: Mulai Tgl 26 bulan lalu s/d Tutup Buku Tgl 25 bulan berjalan.'
                            }
                          };
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer border transition-colors ${
                        (scheduleForm.periodeCutoff?.tanggalMulaiCutoff ?? 26) === 26 && (scheduleForm.periodeCutoff?.tanggalTutupBuku ?? 25) === 25
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-300 hover:bg-blue-50'
                      }`}
                    >
                      Default (26 - 25)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleForm(prev => {
                          const norm = normalizeWorkSchedule(prev);
                          return {
                            ...norm,
                            periodeCutoff: {
                              ...norm.periodeCutoff,
                              tanggalMulaiCutoff: 1,
                              tanggalTutupBuku: 31,
                              keterangan: 'Bulan Kalender: Mulai Tgl 1 s/d Akhir Bulan (Tgl 30/31).'
                            }
                          };
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer border transition-colors ${
                        (scheduleForm.periodeCutoff?.tanggalMulaiCutoff ?? 26) === 1 && (scheduleForm.periodeCutoff?.tanggalTutupBuku ?? 25) >= 28
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-300 hover:bg-blue-50'
                      }`}
                    >
                      Bulan Kalender (1 - 31)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleForm(prev => {
                          const norm = normalizeWorkSchedule(prev);
                          return {
                            ...norm,
                            periodeCutoff: {
                              ...norm.periodeCutoff,
                              tanggalMulaiCutoff: 21,
                              tanggalTutupBuku: 20,
                              keterangan: 'Skema Tutup Buku Tgl 20: Mulai Tgl 21 bulan lalu s/d Tgl 20 bulan berjalan.'
                            }
                          };
                        });
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer border transition-colors ${
                        (scheduleForm.periodeCutoff?.tanggalMulaiCutoff ?? 26) === 21 && (scheduleForm.periodeCutoff?.tanggalTutupBuku ?? 25) === 20
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-slate-600 border-slate-300 hover:bg-blue-50'
                      }`}
                    >
                      Tutup Buku 20 (21 - 20)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-blue-200/80 dark:border-blue-900/40 space-y-2">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Tanggal Awal Periode Perhitungan
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={scheduleForm.periodeCutoff?.tanggalMulaiCutoff ?? 26}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(31, Number(e.target.value)));
                          setScheduleForm(prev => {
                            const norm = normalizeWorkSchedule(prev);
                            return {
                              ...norm,
                              periodeCutoff: {
                                ...norm.periodeCutoff,
                                tanggalMulaiCutoff: val
                              }
                            };
                          });
                        }}
                        className="w-24 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-center"
                      />
                      <span className="text-xs font-medium text-slate-500">
                        (e.g. Tanggal <strong className="text-slate-900 dark:text-white">26</strong> bulan lalu)
                      </span>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-blue-200/80 dark:border-blue-900/40 space-y-2">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                      Tanggal Tutup Buku / Akhir Periode
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={scheduleForm.periodeCutoff?.tanggalTutupBuku ?? 25}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(31, Number(e.target.value)));
                          setScheduleForm(prev => {
                            const norm = normalizeWorkSchedule(prev);
                            return {
                              ...norm,
                              periodeCutoff: {
                                ...norm.periodeCutoff,
                                tanggalTutupBuku: val
                              }
                            };
                          });
                        }}
                        className="w-24 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-mono font-bold text-center"
                      />
                      <span className="text-xs font-medium text-slate-500">
                        (e.g. Tanggal <strong className="text-slate-900 dark:text-white">25</strong> bulan berikutnya)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-blue-100/70 dark:bg-blue-900/40 p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      Ilustrasi Perhitungan Otomatis Periode Penggajian Saat Ini:
                    </p>
                    <p className="font-mono text-[11px] text-blue-800 dark:text-blue-300">
                      {(scheduleForm.periodeCutoff?.tanggalMulaiCutoff ?? 26) === 1 && (scheduleForm.periodeCutoff?.tanggalTutupBuku ?? 25) >= 28
                        ? `Awal Bulan s/d Akhir Bulan: 01 s/d 30/31 setiap bulan.`
                        : `Dihitung dari Tanggal ${scheduleForm.periodeCutoff?.tanggalMulaiCutoff ?? 26} Bulan Lalu sampai Tanggal ${scheduleForm.periodeCutoff?.tanggalTutupBuku ?? 25} Bulan Berjalan (Tutup Buku).`}
                    </p>
                    <p className="text-[10px] text-blue-600 dark:text-blue-400 italic">
                      *Pengaturan ini disinkronkan secara otomatis pada modul Rekap Payroll, Slip Gaji, Presensi, Lembur, dan Cuti.
                    </p>
                  </div>
                </div>
              </div>

              {/* Informational Summary Card */}
              <div className="bg-brand-50/50 dark:bg-brand-950/20 border border-brand-200/80 dark:border-brand-800/40 rounded-2xl p-5 space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-brand-900 dark:text-brand-300 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-brand-600" />
                  Matriks Ringkasan Dampak Jadwal Presensi Operasional
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs text-slate-700 dark:text-slate-300 font-medium pt-1">
                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-extrabold block">Dayshift (Senin-Jumat)</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                      {scheduleForm.shifts?.dayshift?.jamMasuk || scheduleForm.jamMasukStandard || '08:00'} - {scheduleForm.shifts?.dayshift?.jamPulang || scheduleForm.jamPulangStandard || '17:00'}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-extrabold block">Sabtu Dayshift</span>
                    <span className="font-mono font-bold text-purple-700 dark:text-purple-400 text-sm">
                      {(scheduleForm.sabtuDayshift?.aktifkan ?? true)
                        ? `${scheduleForm.sabtuDayshift?.jamMasuk || '08:00'} - ${scheduleForm.sabtuDayshift?.jamPulang || '13:00'}`
                        : 'Libur Operasional'}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-extrabold block">Istirahat Senin-Kamis</span>
                    <span className="font-bold text-amber-700 dark:text-amber-400 text-sm font-mono">
                      {scheduleForm.jadwalIstirahat?.jamMulaiSeninKamis || '12:00'} - {scheduleForm.jadwalIstirahat?.jamSelesaiSeninKamis || '13:00'} ({scheduleForm.jadwalIstirahat?.durasiSeninKamisMenit || 60}m)
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200/60 dark:border-slate-800 shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-extrabold block">Istirahat Hari Jum'at</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400 text-sm font-mono">
                      {scheduleForm.jadwalIstirahat?.jamMulaiJumat || '11:30'} - {scheduleForm.jadwalIstirahat?.jamSelesaiJumat || '13:00'} ({scheduleForm.jadwalIstirahat?.durasiJumatMenit || 90}m)
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-blue-200/60 dark:border-blue-800 shadow-2xs">
                    <span className="text-[10px] text-blue-500 uppercase font-extrabold block">Cut-Off Payroll</span>
                    <span className="font-bold text-blue-700 dark:text-blue-400 text-sm font-mono">
                      Tgl {scheduleForm.periodeCutoff?.tanggalMulaiCutoff ?? 26} s/d {scheduleForm.periodeCutoff?.tanggalTutupBuku ?? 25}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white px-7 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md hover:shadow-lg transition-all"
                >
                  <Save className="w-4 h-4" />
                  Simpan Pengaturan Jam Kerja & Presensi
                </button>
              </div>
            </form>
          </div>
        )}

        {/* SUB TAB: REGULASI KHUSUS */}
        {activeSubTab === 'regulasiKhusus' && (
          <div className="space-y-6 animate-fade-in">
            {scheduleSavedMsg && (
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2 shadow-xs">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                <span>Aturan Regulasi Khusus & Regulasi Lembur Istirahat Berhasil Disimpan!</span>
              </div>
            )}

            {/* Section Header Banner */}
            <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 p-5 rounded-2xl border border-purple-700/40 shadow-md text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-500/20 border border-purple-400/30 flex items-center justify-center shrink-0 text-purple-300">
                  <Shield className="w-6 h-6 text-purple-300" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                    SUB MENU REGULASI KHUSUS ATURAN BAKU OPERASIONAL
                  </h2>
                  <p className="text-xs text-purple-200/90 mt-1 leading-relaxed">
                    Pengaturan parameter aturan baku kepulangan awal sebelum jam pulang kerja standar ({scheduleForm.jamPulangStandard || '17:00'} WIB) dan regulasi batas durasi lembur jam istirahat karyawan.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  updateWorkSchedule(scheduleForm);
                  setScheduleSavedMsg(true);
                  if (speakText) speakText('Regulasi khusus berhasil disimpan');
                  setTimeout(() => setScheduleSavedMsg(false), 4000);
                }}
                className="px-5 py-2.5 bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-2 shrink-0 cursor-pointer transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Simpan Regulasi Khusus</span>
              </button>
            </div>

            {/* Aturan Baku Cards Grid */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="border-b border-slate-100 dark:border-slate-700/80 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <Timer className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                    1. Aturan Baku Absen Pulang Sebelum Jam Pulang Kerja ({scheduleForm.jamPulangStandard || '17:00'} WIB)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Penetapan status kehadiran otomatis berdasarkan total durasi jam kerja karyawan saat absen pulang lebih awal dari jam pulang kerja standar.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Status Aturan:</span>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleForm(prev => {
                        const norm = normalizeWorkSchedule(prev);
                        return {
                          ...norm,
                          regulasiKhusus: {
                            ...norm.regulasiKhusus,
                            aktifkanAturanPulangAwal: !norm.regulasiKhusus.aktifkanAturanPulangAwal
                          }
                        };
                      });
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-extrabold cursor-pointer border transition-colors ${
                      (scheduleForm.regulasiKhusus?.aktifkanAturanPulangAwal ?? true)
                        ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/30'
                        : 'bg-slate-100 text-slate-500 border-slate-300'
                    }`}
                  >
                    {(scheduleForm.regulasiKhusus?.aktifkanAturanPulangAwal ?? true) ? 'AKTIF' : 'NONAKTIF'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Rule 1 Card: <= 240 Minutes */}
                <div className="bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-2xl p-4 space-y-3 relative">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-black text-[10px] uppercase tracking-wider">
                      ATURAN 1 (≤ 240 Menit)
                    </span>
                    <span className="text-[10px] font-mono text-rose-700 dark:text-rose-400 font-bold">≤ 4 Jam Kerja</span>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-rose-900 dark:text-rose-200">
                      Dianggap Ijin Tidak Hadir
                    </h4>
                    <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 leading-relaxed">
                      Jika karyawan absen pulang sebelum jam pulang kerja dengan durasi kerja <strong>≤ 240 menit</strong> (kurang dari sama dengan 4 jam), maka dianggap <strong>Ijin Tidak Hadir</strong>.
                    </p>
                  </div>

                  <div className="pt-2 border-t border-rose-200/60 dark:border-rose-900/40 flex items-center justify-between text-xs font-mono font-bold text-rose-900 dark:text-rose-200">
                    <span>Batas Max Ijin:</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="1"
                        max="300"
                        value={scheduleForm.regulasiKhusus?.maxMenitIjinTidakHadir ?? 240}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setScheduleForm(prev => {
                            const norm = normalizeWorkSchedule(prev);
                            return {
                              ...norm,
                              regulasiKhusus: {
                                ...norm.regulasiKhusus,
                                maxMenitIjinTidakHadir: val,
                                minMenitSetengahHari: val + 1
                              }
                            };
                          });
                        }}
                        className="w-20 p-1 text-center bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 rounded-lg text-xs font-bold font-mono focus:outline-none focus:ring-1 focus:ring-rose-500"
                      />
                      <span className="text-[10px] text-slate-500">Menit</span>
                    </div>
                  </div>
                </div>

                {/* Rule 2 Card: 241 - 360 Minutes */}
                <div className="bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-2xl p-4 space-y-3 relative">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-black text-[10px] uppercase tracking-wider">
                      ATURAN 2 (241 - 360 Menit)
                    </span>
                    <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 font-bold">4 - 6 Jam Kerja</span>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-amber-900 dark:text-amber-200">
                      Masuk Setengah Hari Kerja
                    </h4>
                    <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 leading-relaxed">
                      Jika durasi kerja <strong>241 s/d 360 menit</strong>, dianggap <strong>Masuk Setengah Hari Kerja</strong> dan <strong>TIDAK MENDAPATKAN LEMBUR ISTIRAHAT</strong> (Hak Lembur Istirahat = 0).
                    </p>
                  </div>

                  <div className="pt-2 border-t border-amber-200/60 dark:border-amber-900/40 space-y-1.5 text-xs font-mono font-bold text-amber-900 dark:text-amber-200">
                    <div className="flex items-center justify-between">
                      <span>Rentang Min:</span>
                      <span className="text-amber-600 font-black">{scheduleForm.regulasiKhusus?.minMenitSetengahHari ?? 241} Menit</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Rentang Max:</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="241"
                          max="480"
                          value={scheduleForm.regulasiKhusus?.maxMenitSetengahHari ?? 360}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setScheduleForm(prev => {
                              const norm = normalizeWorkSchedule(prev);
                              return {
                                ...norm,
                                regulasiKhusus: {
                                  ...norm.regulasiKhusus,
                                  maxMenitSetengahHari: val,
                                  minMenitFullHari: val + 1
                                }
                              };
                            });
                          }}
                          className="w-20 p-1 text-center bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 rounded-lg text-xs font-bold font-mono focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                        <span className="text-[10px] text-slate-500">Menit</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Rule 3 Card: >= 361 Minutes */}
                <div className="bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 rounded-2xl p-4 space-y-3 relative">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-black text-[10px] uppercase tracking-wider">
                      ATURAN 3 (≥ 361 Menit)
                    </span>
                    <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-bold">&gt; 6 Jam Kerja</span>
                  </div>

                  <div className="space-y-1">
                    <h4 className="text-xs font-black text-emerald-900 dark:text-emerald-200">
                      Masuk Full 1 Hari Kerja
                    </h4>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 leading-relaxed">
                      Jika durasi kerja <strong>≥ 361 menit</strong>, dianggap masuk <strong>Full 1 Hari Kerja</strong> dan <strong>TIDAK MENDAPATKAN LEMBUR ISTIRAHAT</strong>.
                    </p>
                  </div>

                  <div className="pt-2 border-t border-emerald-200/60 dark:border-emerald-900/40 flex items-center justify-between text-xs font-mono font-bold text-emerald-900 dark:text-emerald-200">
                    <span>Batas Min Full:</span>
                    <span className="text-emerald-600 font-black">{scheduleForm.regulasiKhusus?.minMenitFullHari ?? 361} Menit</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 2: Regulasi Lembur Jam Istirahat */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-4">
              <div className="border-b border-slate-100 dark:border-slate-700/80 pb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    2. Regulasi Kategori Lembur Jam Istirahat (Minimal 30 Menit)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Aturan dasar perhitungan waktu kerja lembur pada jam istirahat. Dapat disetel manual dengan batas durasi minimal 30 menit.
                  </p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 dark:bg-slate-900/80 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    Batas Minimal Durasi Lembur Jam Istirahat (Menit)
                  </label>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Standar acuan durasi lembur istirahat yang berlaku pada modul manajemen lembur dan absensi.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="10"
                      max="180"
                      value={scheduleForm.regulasiKhusus?.minimalDurasiLemburIstirahatMenit ?? 30}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setScheduleForm(prev => {
                          const norm = normalizeWorkSchedule(prev);
                          return {
                            ...norm,
                            regulasiKhusus: {
                              ...norm.regulasiKhusus,
                              minimalDurasiLemburIstirahatMenit: val
                            }
                          };
                        });
                      }}
                      className="w-24 p-2.5 text-center bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-black font-mono focus:outline-none focus:ring-2 focus:ring-purple-500"
                    />
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Menit</span>
                  </div>

                  <div className="flex items-center gap-1">
                    {[15, 30, 45, 60].map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setScheduleForm(prev => {
                            const norm = normalizeWorkSchedule(prev);
                            return {
                              ...norm,
                              regulasiKhusus: {
                                ...norm.regulasiKhusus,
                                minimalDurasiLemburIstirahatMenit: m
                              }
                            };
                          });
                        }}
                        className={`px-2.5 py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition-all ${
                          (scheduleForm.regulasiKhusus?.minimalDurasiLemburIstirahatMenit ?? 30) === m
                            ? 'bg-purple-600 text-white border-purple-600 font-mono'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-purple-500'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Regulasi Baku Kehadiran & Insentif Bulanan */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-6">
              <div className="border-b border-slate-100 dark:border-slate-700/80 pb-4">
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  3. Regulasi Baku Insentif & Kehadiran (Periode Buku 1 Bulan)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Aturan baku perhitungan insentif kehadiran, insentif tambahan, dan denda ketidakhadiran dalam satu periode presensi 1 bulan dari tanggal buka buku sampai tutup buku.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Full Attendance Card */}
                <div className="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-white font-black text-[9px] uppercase tracking-wider">
                      Full Kehadiran
                    </span>
                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  </div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white">Dapat Tambahan Penuh</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    Karyawan yang masuk <strong>Full</strong> dalam sebulan tanpa ada ijin tidak hadir mendapat tambahan <strong>Tunjangan Kehadiran Rp 65.000,00</strong> dan <strong>Insentif Tambahan Rp 35.000,00</strong>.
                  </p>
                </div>

                {/* 2. Ijin Lelayu & Keluarga Card */}
                <div className="p-4 bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/40 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-md bg-purple-500 text-white font-black text-[9px] uppercase tracking-wider">
                      Lelayu & Keluarga
                    </span>
                    <Shield className="w-5 h-5 text-purple-500" />
                  </div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white">Maksimal 2x Ketentuan</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    • <strong>Akumulasi ≤ 1 kali</strong>: Tunjangan Kehadiran gugur, hanya mendapatkan <strong>Insentif Tambahan Rp 35.000,00</strong>.<br/>
                    • <strong>Akumulasi ≥ 2 kali</strong>: Tunjangan Kehadiran & Insentif Tambahan <strong>gugur sepenuhnya (Rp 0)</strong>.
                  </p>
                </div>

                {/* 3. Sakit Surat Dokter Card */}
                <div className="p-4 bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-900/40 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-md bg-teal-500 text-white font-black text-[9px] uppercase tracking-wider">
                      Ijin Sakit (Dokter)
                    </span>
                    <CheckSquare className="w-5 h-5 text-teal-500" />
                  </div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white">Maksimal 3x Ketentuan</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    • <strong>Sakit ≤ 3 kali</strong>: Tunjangan Kehadiran gugur, hanya mendapatkan <strong>Insentif Tambahan Rp 35.000,00</strong>.<br/>
                    • <strong>Sakit &gt; 3 kali</strong>: Kedua tambahan tunjangan & insentif <strong>gugur sepenuhnya (Rp 0)</strong>.
                  </p>
                </div>

                {/* 4. Alpha Card */}
                <div className="p-4 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-2xl space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white font-black text-[9px] uppercase tracking-wider">
                      Alpha / Mangkir
                    </span>
                    <AlertTriangle className="w-5 h-5 text-rose-500" />
                  </div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white">Potong Gaji 2x Lipat</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    Karyawan yang Alpha/Mangkir, tunjangan kehadiran & insentif tambahan langsung <strong>gugur (Rp 0)</strong>, serta gaji <strong>dipotong sebesar 2 kali Gaji Pokok Harian</strong> per hari absen.
                  </p>
                </div>
              </div>

              {/* Real-time synchronization notice */}
              <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-2xl flex items-start gap-3">
                <Sliders className="w-5 h-5 text-blue-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-xs font-black text-blue-900 dark:text-blue-200">Sistem Sinkronisasi Terintegrasi</h4>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    Aturan ini secara otomatis disinkronisasikan secara real-time dengan modul presensi masuk/pulang, log absensi harian karyawan, slip gaji, laporan rekap gaji bulanan, serta rekapitulasi data dashboard operasional manajemen.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DAFTAR DEPARTEMEN / DIVISI */}
        {activeSubTab === 'departemen' && (() => {
          const filteredDepartments = departments.filter(d => d.toLowerCase().includes(lookupSearch.toLowerCase()));
          const allSelected = filteredDepartments.length > 0 && filteredDepartments.every(d => selectedDepartments.includes(d));
          const toggleSelectAll = () => {
            if (allSelected) {
              setSelectedDepartments(prev => prev.filter(d => !filteredDepartments.includes(d)));
            } else {
              setSelectedDepartments(prev => Array.from(new Set([...prev, ...filteredDepartments])));
            }
          };
          const toggleSelectOne = (dept: string) => {
            setSelectedDepartments(prev => prev.includes(dept) ? prev.filter(d => d !== dept) : [...prev, dept]);
          };

          return (
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-2">
                    <FolderTree className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    Daftar Departemen / Divisi
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Master data divisi dan departemen perusahaan. Otomatis tersinkronisasi dari hasil import Excel karyawan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari departemen..."
                      value={lookupSearch}
                      onChange={(e) => setLookupSearch(e.target.value)}
                      className="pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-brand-500 text-slate-800 dark:text-slate-200 font-medium"
                    />
                  </div>
                  {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                    <>
                      {selectedDepartments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleBulkDeleteLookupClick('departemen', selectedDepartments)}
                          className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Terpilih ({selectedDepartments.length})
                        </button>
                      )}
                      {departments.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleBulkDeleteLookupClick('departemen', [...departments])}
                          className="inline-flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all shrink-0"
                          title="Kosongkan seluruh daftar departemen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Semua
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => { setNewLookupInput(''); setIsAddLookupOpen(true); }}
                        className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        Tambah Departemen
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                        <th className="px-4 py-3.5 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleSelectAll}
                            className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                            title="Pilih Semua Departemen"
                          />
                        </th>
                      )}
                      <th className="px-4 py-3.5 w-12 text-center">No</th>
                      <th className="px-4 py-3.5">Nama Departemen / Divisi</th>
                      <th className="px-4 py-3.5">Jumlah Karyawan</th>
                      <th className="px-4 py-3.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                    {filteredDepartments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          Belum ada data departemen / divisi. Tambahkan manual atau import dari Excel Karyawan.
                        </td>
                      </tr>
                    ) : (
                      filteredDepartments.map((dept, index) => {
                        const count = employees.filter(e => e.departemen === dept).length;
                        const isSelected = selectedDepartments.includes(dept);
                        return (
                          <tr key={dept} className={`transition-colors ${isSelected ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : 'hover:bg-slate-50/50 dark:hover:bg-slate-900/30'}`}>
                            {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                              <td className="px-4 py-3.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectOne(dept)}
                                  className="w-3.5 h-3.5 rounded accent-emerald-600 cursor-pointer"
                                />
                              </td>
                            )}
                            <td className="px-4 py-3.5 text-center font-mono font-bold text-slate-400">{index + 1}</td>
                            <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <FolderTree className="w-3.5 h-3.5 text-emerald-500" />
                              {dept}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                                <Users className="w-3 h-3" />
                                {count} Karyawan
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center">
                              {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                                <div className="flex justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => { setEditingLookup({ type: 'departemen', oldValue: dept }); setEditLookupInput(dept); }}
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer transition-colors"
                                    title="Edit Departemen"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLookupClick('departemen', dept)}
                                    className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/25 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-lg cursor-pointer transition-colors"
                                    title="Hapus Departemen"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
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
          );
        })()}

        {/* TAB 3: DAFTAR JABATAN */}
        {activeSubTab === 'jabatan' && (() => {
          const filteredJabatans = jabatans.filter(j => j.toLowerCase().includes(lookupSearch.toLowerCase()));
          const allSelected = filteredJabatans.length > 0 && filteredJabatans.every(j => selectedJabatans.includes(j));
          const toggleSelectAll = () => {
            if (allSelected) {
              setSelectedJabatans(prev => prev.filter(j => !filteredJabatans.includes(j)));
            } else {
              setSelectedJabatans(prev => Array.from(new Set([...prev, ...filteredJabatans])));
            }
          };
          const toggleSelectOne = (jab: string) => {
            setSelectedJabatans(prev => prev.includes(jab) ? prev.filter(j => j !== jab) : [...prev, jab]);
          };

          return (
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Daftar Jabatan Perusahaan
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Master data posisi dan jabatan pekerjaan. Otomatis tersinkronisasi dari hasil import Excel karyawan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari jabatan..."
                      value={lookupSearch}
                      onChange={(e) => setLookupSearch(e.target.value)}
                      className="pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-brand-500 text-slate-800 dark:text-slate-200 font-medium"
                    />
                  </div>
                  {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                    <>
                      {selectedJabatans.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleBulkDeleteLookupClick('jabatan', selectedJabatans)}
                          className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Terpilih ({selectedJabatans.length})
                        </button>
                      )}
                      {jabatans.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleBulkDeleteLookupClick('jabatan', [...jabatans])}
                          className="inline-flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all shrink-0"
                          title="Kosongkan seluruh daftar jabatan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Semua
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => { setNewLookupInput(''); setIsAddLookupOpen(true); }}
                        className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        Tambah Jabatan
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                        <th className="px-4 py-3.5 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleSelectAll}
                            className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                            title="Pilih Semua Jabatan"
                          />
                        </th>
                      )}
                      <th className="px-4 py-3.5 w-12 text-center">No</th>
                      <th className="px-4 py-3.5">Nama Jabatan</th>
                      <th className="px-4 py-3.5">Jumlah Karyawan</th>
                      <th className="px-4 py-3.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                    {filteredJabatans.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          Belum ada data jabatan. Tambahkan manual atau import dari Excel Karyawan.
                        </td>
                      </tr>
                    ) : (
                      filteredJabatans.map((jab, index) => {
                        const count = employees.filter(e => e.jabatan === jab).length;
                        const isSelected = selectedJabatans.includes(jab);
                        return (
                          <tr key={jab} className={`transition-colors ${isSelected ? 'bg-indigo-50/40 dark:bg-indigo-950/20' : 'hover:bg-slate-50/50 dark:hover:bg-slate-900/30'}`}>
                            {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                              <td className="px-4 py-3.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectOne(jab)}
                                  className="w-3.5 h-3.5 rounded accent-indigo-600 cursor-pointer"
                                />
                              </td>
                            )}
                            <td className="px-4 py-3.5 text-center font-mono font-bold text-slate-400">{index + 1}</td>
                            <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <Briefcase className="w-3.5 h-3.5 text-indigo-500" />
                              {jab}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                                <Users className="w-3 h-3" />
                                {count} Karyawan
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center">
                              {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                                <div className="flex justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => { setEditingLookup({ type: 'jabatan', oldValue: jab }); setEditLookupInput(jab); }}
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer transition-colors"
                                    title="Edit Jabatan"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLookupClick('jabatan', jab)}
                                    className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/25 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-lg cursor-pointer transition-colors"
                                    title="Hapus Jabatan"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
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
          );
        })()}

        {/* TAB 4: DAFTAR GRUP */}
        {activeSubTab === 'grup' && (() => {
          const filteredGroups = groups.filter(g => g.toLowerCase().includes(lookupSearch.toLowerCase()));
          const allSelected = filteredGroups.length > 0 && filteredGroups.every(g => selectedGroups.includes(g));
          const toggleSelectAll = () => {
            if (allSelected) {
              setSelectedGroups(prev => prev.filter(g => !filteredGroups.includes(g)));
            } else {
              setSelectedGroups(prev => Array.from(new Set([...prev, ...filteredGroups])));
            }
          };
          const toggleSelectOne = (grp: string) => {
            setSelectedGroups(prev => prev.includes(grp) ? prev.filter(g => g !== grp) : [...prev, grp]);
          };

          return (
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-2">
                    <Tag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    Daftar Grup Kerja / Shift
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Master grup kerja dan shift operasional Karyawan. Otomatis tersinkronisasi dari hasil import Excel karyawan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari grup..."
                      value={lookupSearch}
                      onChange={(e) => setLookupSearch(e.target.value)}
                      className="pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-brand-500 text-slate-800 dark:text-slate-200 font-medium"
                    />
                  </div>
                  {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                    <>
                      {selectedGroups.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleBulkDeleteLookupClick('grup', selectedGroups)}
                          className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Terpilih ({selectedGroups.length})
                        </button>
                      )}
                      {groups.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleBulkDeleteLookupClick('grup', [...groups])}
                          className="inline-flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all shrink-0"
                          title="Kosongkan seluruh daftar grup"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Hapus Semua
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => { setNewLookupInput(''); setIsAddLookupOpen(true); }}
                        className="inline-flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        Tambah Grup
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                        <th className="px-4 py-3.5 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleSelectAll}
                            className="w-3.5 h-3.5 rounded accent-amber-600 cursor-pointer"
                            title="Pilih Semua Grup"
                          />
                        </th>
                      )}
                      <th className="px-4 py-3.5 w-12 text-center">No</th>
                      <th className="px-4 py-3.5">Nama Grup Kerja / Shift</th>
                      <th className="px-4 py-3.5">Jumlah Karyawan</th>
                      <th className="px-4 py-3.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                    {filteredGroups.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          Belum ada data grup kerja / shift. Tambahkan manual atau import dari Excel Karyawan.
                        </td>
                      </tr>
                    ) : (
                      filteredGroups.map((group, index) => {
                        const count = employees.filter(e => e.grup === group).length;
                        const isSelected = selectedGroups.includes(group);
                        return (
                          <tr key={group} className={`transition-colors ${isSelected ? 'bg-amber-50/40 dark:bg-amber-950/20' : 'hover:bg-slate-50/50 dark:hover:bg-slate-900/30'}`}>
                            {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                              <td className="px-4 py-3.5 text-center">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelectOne(group)}
                                  className="w-3.5 h-3.5 rounded accent-amber-600 cursor-pointer"
                                />
                              </td>
                            )}
                            <td className="px-4 py-3.5 text-center font-mono font-bold text-slate-400">{index + 1}</td>
                            <td className="px-4 py-3.5 font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              <Tag className="w-3.5 h-3.5 text-amber-500" />
                              {group}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60">
                                <Users className="w-3 h-3" />
                                {count} Karyawan
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center">
                              {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                                <div className="flex justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => { setEditingLookup({ type: 'grup', oldValue: group }); setEditLookupInput(group); }}
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer transition-colors"
                                    title="Edit Grup"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteLookupClick('grup', group)}
                                    className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/25 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-lg cursor-pointer transition-colors"
                                    title="Hapus Grup"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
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
          );
        })()}

        {/* TAB 5: USER MANAGEMENT */}
        {activeSubTab === 'user' && (() => {
          const deletableUsers = users.filter(u => u.id !== currentUser.id);
          const allSelected = deletableUsers.length > 0 && deletableUsers.every(u => selectedUsers.includes(u.id));
          const toggleSelectAllUsers = () => {
            if (allSelected) {
              setSelectedUsers([]);
            } else {
              setSelectedUsers(deletableUsers.map(u => u.id));
            }
          };
          const toggleSelectUser = (id: string) => {
            setSelectedUsers(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
          };

          return (
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-6 animate-fade-in">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700/60 pb-4">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">Daftar Akun Pengguna & Hak Akses</h3>
                  <p className="text-xs text-slate-500 mt-1">Konfigurasikan peran (Admin, Manajer, Direktur, Karyawan) beserta username dan kata sandi akses. Konfigurasi akun terkunci permanen & tidak akan kembali ke data demo.</p>
                </div>
                
                {/* Only Admin / Manajer can add/delete users */}
                {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                  <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
                    {selectedUsers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleBulkDeleteLookupClick('user', selectedUsers)}
                        className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Akun Terpilih ({selectedUsers.length})
                      </button>
                    )}
                    {deletableUsers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleBulkDeleteLookupClick('user', deletableUsers.map(u => u.id))}
                        className="inline-flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-all"
                        title="Hapus semua akun pengguna lain selain akun aktif Anda"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Kosongkan Akun Lain
                      </button>
                    )}
                    <button
                      onClick={openAddUserModal}
                      className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Akun Pengguna
                    </button>
                  </div>
                )}
              </div>

              {/* Users Table */}
              <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-900 text-[10px] font-black uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                        <th className="px-4 py-3.5 w-10 text-center">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleSelectAllUsers}
                            disabled={deletableUsers.length === 0}
                            className="w-3.5 h-3.5 rounded accent-brand-600 cursor-pointer"
                            title="Pilih Semua Akun Pengguna Lain"
                          />
                        </th>
                      )}
                      <th className="px-4 py-3.5">Nama Lengkap</th>
                      <th className="px-4 py-3.5">Username</th>
                      <th className="px-4 py-3.5">Kata Sandi</th>
                      <th className="px-4 py-3.5">Email</th>
                      <th className="px-4 py-3.5">Hak Akses (Role)</th>
                      <th className="px-4 py-3.5">Link Karyawan</th>
                      <th className="px-4 py-3.5 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                    {users.map(user => {
                      const isSelected = selectedUsers.includes(user.id);
                      const isSelf = user.id === currentUser.id;
                      return (
                        <tr key={user.id} className={`transition-colors ${isSelected ? 'bg-rose-50/40 dark:bg-rose-950/20' : 'hover:bg-slate-50/50 dark:hover:bg-slate-900/30'}`}>
                          {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                            <td className="px-4 py-3.5 text-center">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                disabled={isSelf}
                                onChange={() => toggleSelectUser(user.id)}
                                className="w-3.5 h-3.5 rounded accent-brand-600 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              />
                            </td>
                          )}
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-900 flex items-center justify-center font-bold text-slate-600 dark:text-slate-400">
                                {user.nama.substring(0, 2).toUpperCase()}
                              </div>
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white block">{user.nama}</span>
                                {user.id === currentUser.id && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-400 mt-0.5 uppercase tracking-wide">
                                    Akun Anda Aktif
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-bold font-mono text-slate-900 dark:text-white">{user.username || '-'}</td>
                          <td className="px-4 py-3.5 font-mono">
                            <div className="flex items-center gap-1.5">
                              <span>
                                {showPasswordMap[user.id] ? user.password : '••••••••'}
                              </span>
                              <button
                                onClick={() => togglePasswordVisibility(user.id)}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {showPasswordMap[user.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-mono text-slate-500">{user.email}</td>
                          <td className="px-4 py-3.5">
                            <span className={`inline-flex px-2 py-1 rounded-md text-[9px] font-black uppercase tracking-wider ${
                              user.role === 'Admin'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-400'
                                : user.role === 'Manajer'
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-400'
                                  : user.role === 'Direktur'
                                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400'
                                    : 'bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-400'
                            }`}>
                              {user.role}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono font-bold">
                            {user.nik ? (
                              <span className="text-brand-600 dark:text-brand-400 bg-brand-50 dark:bg-brand-950/30 px-2 py-0.5 rounded">
                                {user.nik}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px] font-normal">Tidak Terhubung</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <div className="flex justify-center gap-2">
                              {/* Restrict action strictly to Admin, Manajer, or edit current user */}
                              {(currentUser.role === 'Admin' || currentUser.role === 'Manajer' || user.id === currentUser.id) && (
                                <button
                                  type="button"
                                  onClick={() => openEditUserModal(user)}
                                  className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg cursor-pointer transition-colors"
                                  title="Ubah Akses Akun"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {/* Deleting allowed for Admin & Manajer */}
                              {(currentUser.role === 'Admin' || currentUser.role === 'Manajer') && (
                                user.id === currentUser.id ? (
                                  <button
                                    type="button"
                                    disabled
                                    className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 rounded-lg cursor-not-allowed"
                                    title="Akun Aktif (Tidak dapat dihapus)"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteUserClick(user)}
                                    className="p-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/25 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-lg cursor-pointer transition-colors"
                                    title="Hapus Akun User"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

            {/* Access control brief visual helper */}
            <div className="bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex gap-3 items-start">
              <ShieldAlert className="w-5 h-5 text-brand-500 shrink-0 mt-0.5" />
              <div className="space-y-1 text-slate-600 dark:text-slate-400">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-300 block">Panduan Matriks Hak Akses Akun</span>
                <ul className="text-[10px] space-y-1 list-disc pl-4 font-medium">
                  <li><strong className="text-slate-800 dark:text-slate-300">Admin</strong>: Memiliki kontrol penuh, manajemen master karyawan, transaksi absensi, payroll config, dan backup database.</li>
                  <li><strong className="text-slate-800 dark:text-slate-300">Manajer</strong>: Memiliki hak mengubah/mencatat rekap absensi harian dan melakukan input master, namun dibatasi untuk menu konfigurasi database inti.</li>
                  <li><strong className="text-slate-800 dark:text-slate-300">Direktur</strong>: Memiliki hak melihat dashboard, statistik rekapitulasi, cetak/ekspor payroll, tanpa melakukan entri transaksi harian.</li>
                  <li><strong className="text-slate-800 dark:text-slate-300">Karyawan</strong>: Dibatasi hanya dapat melihat Dashboard personal dan slip gaji bulanan mereka sendiri (terhubung via NIK).</li>
                </ul>
              </div>
            </div>

            {/* Direksi Secret Password Card */}
            {(currentUser.role === 'Admin' || currentUser.role === 'Direktur' || hasPermission(currentUser, 'rekap_payroll_manajemen', 'view')) && (
              <div className="bg-indigo-50/50 dark:bg-slate-900/80 p-5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-600 text-white rounded-xl shadow-xs">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wide text-slate-900 dark:text-white">
                      Password Pengaman Payroll Khusus Direksi
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Password ini diperlukan saat membuka sub-menu rahasia Payroll Khusus Direksi.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="relative flex-1 w-full">
                    <input
                      type="text"
                      value={direksiPasswordSettingsInput}
                      onChange={(e) => setDireksiPasswordSettingsInput(e.target.value)}
                      placeholder="Password khusus direksi..."
                      className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!direksiPasswordSettingsInput.trim()) {
                        alert('Password tidak boleh kosong!');
                        return;
                      }
                      updateDireksiPassword(direksiPasswordSettingsInput.trim());
                      setDireksiPasswordSavedMsg(true);
                      setTimeout(() => setDireksiPasswordSavedMsg(false), 3000);
                    }}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer whitespace-nowrap"
                  >
                    Perbarui Password Direksi
                  </button>
                </div>

                {direksiPasswordSavedMsg && (
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1.5 animate-fade-in">
                    <CheckCircle2 className="w-4 h-4" /> Password khusus direksi berhasil disimpan ke database!
                  </p>
                )}
              </div>
            )}

          </div>
          );
        })()}

        {/* TAB 3: DATABASE BACKUP & RESTORE */}
        {activeSubTab === 'database' && (
          <div className="space-y-6 animate-fade-in">

            {/* Unified Cloud Database Info Card (Prototype AI Studio & Production Deployment) */}
            <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-700/80 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">
                      Sinkronisasi Database Terpadu (Prototype AI Studio &amp; Production)
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Aplikasi Prototype AI Studio dan Production Deployment terhubung langsung ke satu instance Cloud Firestore yang sama tanpa auto-seeding agar tidak terjadi bentrok data.
                    </p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider shrink-0 ${
                  dbConnectionStatus === 'connected'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                    : dbConnectionStatus === 'offline'
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                }`}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {dbConnectionStatus === 'connected' ? 'Cloud Firestore Terhubung' : dbConnectionStatus === 'offline' ? 'Koneksi Offline' : 'Memeriksa Koneksi...'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Lingkungan Aktif</span>
                  <span className="font-black text-slate-800 dark:text-white mt-1 block">{runtimeEnv.envLabel}</span>
                  <span className="text-[10px] font-mono text-slate-400 truncate block mt-0.5">{runtimeEnv.hostname}</span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Firebase Project ID</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-white mt-1 block break-all">{FIREBASE_DB_INFO.projectId}</span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Firestore Database ID</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-white mt-1 block break-all">{FIREBASE_DB_INFO.firestoreDatabaseId}</span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Namespace Koleksi Bersama</span>
                  <span className="font-mono font-bold text-brand-600 dark:text-brand-400 mt-1 block break-all">{FIREBASE_DB_INFO.rootPath}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-slate-700/80">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Pembersihan Sisa Data Demo Bawaan di Cloud Firestore
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-2xl">
                    Aplikasi sudah tidak memiliki data demo bawaan. Jika masih terdapat sisa dokumen contoh lama di Cloud Firestore, klik tombol di samping untuk menghapus khusus sisa data demo lama tanpa menghapus data produksi asli Anda.
                  </p>
                  {cleanDemoFeedback && (
                    <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 pt-1">
                      {cleanDemoFeedback}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isCleaningDemo}
                  onClick={() => confirmDelete({
                    title: 'Bersihkan Sisa Data Demo Bawaan?',
                    message: 'Hanya dokumen dengan ID/signature data contoh lama yang akan dihapus dari Cloud Firestore. Data karyawan, absensi, dan akun asli Anda tetap aman.',
                    itemName: 'Sisa Data Demo Bawaan Lama',
                    onConfirm: async () => {
                      setIsCleaningDemo(true);
                      setCleanDemoFeedback(null);
                      try {
                        const result = await cleanLegacyDemoData();
                        setCleanDemoFeedback(
                          result.deletedCount > 0
                            ? `Berhasil membersihkan ${result.deletedCount} sisa dokumen demo lama dari Cloud Firestore.`
                            : 'Database sudah bersih — tidak ditemukan sisa data demo bawaan.'
                        );
                      } finally {
                        setIsCleaningDemo(false);
                      }
                    }
                  })}
                  className="inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-xs transition-all shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${isCleaningDemo ? 'animate-spin' : ''}`} />
                  {isCleaningDemo ? 'Membersihkan...' : 'Bersihkan Sisa Data Demo'}
                </button>
              </div>
            </div>
            
            {/* Bento Grid layout */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Back up Box */}
              <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-500 flex items-center justify-center font-bold">
                      <Download className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">Amankan Database (Backup)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Ekspor semua data karyawan, database absensi, konfigurasi gaji, dan profil perusahaan.</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                    Kami merekomendasikan melakukan ekspor/backup database secara berkala sebelum melakukan reset data atau tutup buku bulanan untuk mencegah kehilangan histori.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={handleBackupDownload}
                    className="flex-1 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-sm hover:shadow-md transition-all"
                  >
                    <Download className="w-4 h-4" />
                    Unduh File Cadangan (.json)
                  </button>
                  <button
                    onClick={handleBackupToTextarea}
                    className="inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-white px-4 py-3 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border border-slate-200 dark:border-slate-600 transition-all"
                  >
                    <FileCode className="w-4 h-4" />
                    Tampilkan Kode JSON
                  </button>
                </div>

                {backupText && (
                  <div className="space-y-2 mt-4 animate-fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 uppercase font-bold font-mono">Kode JSON Cadangan (Raw Backup)</span>
                      <button
                        onClick={handleCopyBackupText}
                        className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 px-2 py-1 rounded text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        {copied ? 'Tersalin' : 'Salin Kode'}
                      </button>
                    </div>
                    <textarea
                      readOnly
                      value={backupText}
                      rows={6}
                      className="w-full bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-emerald-400 font-mono text-[10px] p-3 rounded-xl border border-slate-200 dark:border-slate-800 focus:outline-none resize-none"
                    />
                  </div>
                )}
              </div>

              {/* Restore Box */}
              <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-6 shadow-xs flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-500 flex items-center justify-center font-bold">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">Pulihkan Database (Restore)</h4>
                      <p className="text-xs text-slate-500 mt-0.5">Unggah berkas JSON atau tempel kode cadangan untuk memulihkan seluruh status database.</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                    <strong className="text-rose-500">PENTING:</strong> Tindakan ini akan sepenuhnya menimpa seluruh status data saat ini dengan isi file cadangan yang Anda masukkan.
                  </p>
                </div>

                <div className="space-y-4">
                  <input
                    type="file"
                    ref={databaseFileInputRef}
                    onChange={handleFileRestoreChange}
                    accept=".json"
                    className="hidden"
                  />
                  <button
                    onClick={handleFileRestoreClick}
                    className="w-full inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-950 dark:bg-slate-700 dark:hover:bg-slate-600 text-white px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border border-transparent dark:border-slate-600 transition-all"
                  >
                    <Upload className="w-4 h-4" />
                    Unggah File Backup (.json)
                  </button>

                  <div className="relative flex py-2 items-center text-slate-300 dark:text-slate-700">
                    <div className="flex-grow border-t border-slate-200 dark:border-slate-700"></div>
                    <span className="flex-shrink mx-4 text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest">ATAU TEMPEL KODE</span>
                    <div className="flex-grow border-t border-slate-200 dark:border-slate-700"></div>
                  </div>

                  <div className="space-y-2">
                    <textarea
                      placeholder="Tempel (paste) kode JSON cadangan di sini..."
                      value={pasteRestoreText}
                      onChange={(e) => setPasteRestoreText(e.target.value)}
                      rows={3}
                      className="w-full bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 font-mono text-[10px] p-3 rounded-xl border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-brand-500 h-20"
                    />
                    <button
                      onClick={handlePasteRestoreSubmit}
                      className="w-full inline-flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer border border-slate-200 dark:border-slate-700 transition-all"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Pulihkan dari Teks JSON
                    </button>
                  </div>
                </div>
              </div>

            </div>

            {/* Danger Zone: Factory Reset */}
            <div className="bg-rose-50/40 dark:bg-rose-950/10 border border-rose-200/50 dark:border-rose-900/30 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center font-bold">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wide text-rose-900 dark:text-rose-400">Zona Bahaya (Reset Database Operational)</h4>
                  <p className="text-xs text-rose-600/80 dark:text-rose-400/80 mt-0.5">Menghapus seluruh database transaksi, log absensi, dan master data karyawan.</p>
                </div>
              </div>
              
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-rose-100 dark:border-rose-900/30">
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xl font-medium">
                  Tindakan ini akan menghapus semua database master karyawan, log absensi, pengajuan cuti, lembur, dan rekap payroll. <strong className="text-slate-700 dark:text-slate-200">Daftar akun pengguna (Users) dan hak akses (Role & Permissions) AKAN TETAP AMAN DIPELIHARA dan TIDAK DIHAPUS.</strong>
                </p>
                <button
                  onClick={handleResetDatabaseClick}
                  className="inline-flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-700 text-white px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md hover:shadow-lg transition-all shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                  Reset Database Sistem HR
                </button>
              </div>
            </div>

          </div>
        )}

      </div>

      {/* MODAL TAMBAH/EDIT USER BARU WITH GRANULAR PERMISSION CHECKLIST */}
      {isUserModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full max-w-4xl max-h-[90vh] rounded-2xl overflow-hidden shadow-2xl flex flex-col transition-all">
            
            {/* Modal Header */}
            <div className="bg-slate-900 px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-brand-500/20 text-brand-400 rounded-xl">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider text-white">
                    {editingUser ? 'Ubah Akun Pengguna & Hak Akses' : 'Tambah User Akun Baru & Hak Akses'}
                  </h4>
                  <p className="text-[10px] text-slate-400">Atur kredensial login dan sesuaikan ceklist izin menu & sub-menu secara rinci.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUserModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleUserFormSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
              
              {/* SECTION 1: ACCOUNT INFORMATIONS */}
              <div className="space-y-4 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center gap-2 text-xs font-black uppercase text-slate-800 dark:text-slate-200 tracking-wide border-b border-slate-200 dark:border-slate-800 pb-2">
                  <Shield className="w-4 h-4 text-brand-500" />
                  Identitas & Kredensial Pengguna
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Username */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Username Akses</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <UserCheck className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        value={userForm.username}
                        onChange={(e) => setUserForm(p => ({ ...p, username: e.target.value }))}
                        className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
                        placeholder="e.g. joni88"
                        required
                      />
                    </div>
                  </div>

                  {/* Password */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Kata Sandi (Password)</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Lock className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        value={userForm.password}
                        onChange={(e) => setUserForm(p => ({ ...p, password: e.target.value }))}
                        className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-brand-500"
                        placeholder="e.g. rahasia123"
                        required
                      />
                    </div>
                  </div>

                  {/* Nama Lengkap */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Nama Lengkap</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Building2 className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        value={userForm.nama}
                        onChange={(e) => setUserForm(p => ({ ...p, nama: e.target.value }))}
                        className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:border-brand-500"
                        placeholder="e.g. Joni Pranata"
                        required
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Email Kantor</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        type="email"
                        value={userForm.email}
                        onChange={(e) => setUserForm(p => ({ ...p, email: e.target.value }))}
                        className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:border-brand-500"
                        placeholder="e.g. joni@kantor.co.id"
                        required
                      />
                    </div>
                  </div>

                  {/* Role Preset Select */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Peran Utama (Role Preset)</label>
                    <select
                      value={userForm.role}
                      onChange={(e) => handleRoleSelect(e.target.value as UserRole)}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-bold focus:outline-none focus:border-brand-500 cursor-pointer"
                    >
                      <option value="Admin">Admin (Akses Penuh Seluruh Sistem)</option>
                      <option value="Manajer">Manajer (Edit Operational & Absensi)</option>
                      <option value="Direktur">Direktur (Laporan & Summary Executive)</option>
                      <option value="Karyawan">Karyawan (Dashboard & Slip Personal)</option>
                    </select>
                  </div>

                  {/* NIK Link */}
                  {(userForm.role === 'Karyawan' || userForm.role === 'Manajer' || userForm.role === 'Direktur') && (
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-black tracking-widest">Hubungkan Ke Data Karyawan</label>
                      <select
                        value={userForm.nik}
                        onChange={(e) => setUserForm(p => ({ ...p, nik: e.target.value }))}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-semibold focus:outline-none focus:border-brand-500 cursor-pointer"
                        required
                      >
                        <option value="">-- Pilih Karyawan --</option>
                        {employees.map(emp => (
                          <option key={emp.id} value={emp.nik}>
                            [{emp.nik}] {emp.nama} - {emp.jabatan}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* SECTION 2: GRANULAR MENU PERMISSION CHECKLIST */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-black uppercase text-slate-900 dark:text-white tracking-wide">
                      <Layers className="w-4 h-4 text-brand-500" />
                      Ceklist Hak Akses Menu & Sub-Menu
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Berikan tanda centang pada menu dan izin aksi (<strong className="text-slate-700 dark:text-slate-300">Akses/Lihat</strong>, <strong className="text-slate-700 dark:text-slate-300">Tambah Data</strong>, <strong className="text-slate-700 dark:text-slate-300">Edit Data</strong>, <strong className="text-slate-700 dark:text-slate-300">Hapus Data</strong>) untuk pengguna ini.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleSelectAllPermissions}
                      className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 px-2.5 py-1.5 rounded-lg text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      <CheckSquare className="w-3 h-3 text-emerald-500" />
                      Centang Semua
                    </button>
                    <button
                      type="button"
                      onClick={handleUnselectAllPermissions}
                      className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 px-2.5 py-1.5 rounded-lg text-[10px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                    >
                      <Square className="w-3 h-3 text-slate-400" />
                      Kosongkan
                    </button>
                    <button
                      type="button"
                      onClick={handleResetToRoleDefaults}
                      className="inline-flex items-center gap-1 bg-brand-50 hover:bg-brand-100 dark:bg-brand-950/40 dark:hover:bg-brand-900/40 border border-brand-200 dark:border-brand-800 px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase text-brand-700 dark:text-brand-300 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3 h-3 text-brand-500" />
                      Reset Preset Role
                    </button>
                  </div>
                </div>

                {/* Matrix Table */}
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-x-auto bg-white dark:bg-slate-900">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100 dark:bg-slate-800/80 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="px-4 py-3">Nama Menu / Sub-Menu</th>
                        <th className="px-3 py-3 text-center">Akses / Lihat</th>
                        <th className="px-3 py-3 text-center">Tambah Data</th>
                        <th className="px-3 py-3 text-center">Edit Data</th>
                        <th className="px-3 py-3 text-center">Hapus Data</th>
                        <th className="px-3 py-3 text-center">Pilih Baris</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {permissionCategories.map(cat => {
                        const catItems = permissionsForm.filter(p => p.category === cat);
                        return (
                          <React.Fragment key={cat}>
                            {/* Category Header Row */}
                            <tr className="bg-slate-50 dark:bg-slate-950 font-black text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              <td colSpan={6} className="px-4 py-2 bg-slate-100/70 dark:bg-slate-900/90 border-y border-slate-200 dark:border-slate-800">
                                📂 {cat}
                              </td>
                            </tr>
                            {/* Category Items Rows */}
                            {catItems.map(item => {
                              const isAllRowChecked = item.view && item.add && item.edit && item.delete;
                              return (
                                <tr key={item.menuId} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                  <td className="px-4 py-2.5 font-bold text-slate-800 dark:text-slate-200">
                                    {item.menuLabel}
                                  </td>
                                  
                                  {/* View Checkbox */}
                                  <td className="px-3 py-2.5 text-center">
                                    <input
                                      type="checkbox"
                                      checked={item.view}
                                      onChange={() => handleTogglePermission(item.menuId, 'view')}
                                      className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 cursor-pointer"
                                    />
                                  </td>

                                  {/* Add Checkbox */}
                                  <td className="px-3 py-2.5 text-center">
                                    <input
                                      type="checkbox"
                                      checked={item.add}
                                      onChange={() => handleTogglePermission(item.menuId, 'add')}
                                      className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 cursor-pointer"
                                    />
                                  </td>

                                  {/* Edit Checkbox */}
                                  <td className="px-3 py-2.5 text-center">
                                    <input
                                      type="checkbox"
                                      checked={item.edit}
                                      onChange={() => handleTogglePermission(item.menuId, 'edit')}
                                      className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 cursor-pointer"
                                    />
                                  </td>

                                  {/* Delete Checkbox */}
                                  <td className="px-3 py-2.5 text-center">
                                    <input
                                      type="checkbox"
                                      checked={item.delete}
                                      onChange={() => handleTogglePermission(item.menuId, 'delete')}
                                      className="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 cursor-pointer"
                                    />
                                  </td>

                                  {/* Row Toggle All Button */}
                                  <td className="px-3 py-2.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() => handleToggleRowAll(item.menuId)}
                                      className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase transition-colors cursor-pointer ${
                                        isAllRowChecked
                                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 hover:bg-slate-200'
                                      }`}
                                    >
                                      {isAllRowChecked ? 'Semua Aktif' : 'Pilih Semua'}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsUserModalOpen(false)}
                  className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="bg-brand-600 hover:bg-brand-700 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {editingUser ? 'Simpan Perubahan Akun' : 'Tambah Akun Pengguna'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH MASTER LOOKUP */}
      {isAddLookupOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl flex flex-col transition-all">
            <div className="bg-brand-600 dark:bg-brand-700 px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 text-white rounded-xl">
                  {activeSubTab === 'departemen' ? <FolderTree className="w-5 h-5" /> : activeSubTab === 'jabatan' ? <Briefcase className="w-5 h-5" /> : <Tag className="w-5 h-5" />}
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider text-white">
                    Tambah {activeSubTab === 'departemen' ? 'Departemen / Divisi' : activeSubTab === 'jabatan' ? 'Jabatan Baru' : 'Grup Kerja / Shift'}
                  </h4>
                  <p className="text-[10px] text-brand-100 font-medium">Input entitas baru ke dalam sistem master lookup HR</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddLookupOpen(false)}
                className="p-1.5 rounded-lg text-brand-200 hover:text-white hover:bg-brand-700/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddLookupSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama {activeSubTab === 'departemen' ? 'Departemen / Divisi' : activeSubTab === 'jabatan' ? 'Jabatan' : 'Grup Kerja / Shift'} *
                </label>
                <input
                  type="text"
                  required
                  placeholder={`Masukkan nama ${activeSubTab}...`}
                  value={newLookupInput}
                  onChange={(e) => setNewLookupInput(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddLookupOpen(false)}
                  className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan Master Data
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT MASTER LOOKUP */}
      {editingLookup && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl flex flex-col transition-all">
            <div className="bg-indigo-600 dark:bg-indigo-700 px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 text-white rounded-xl">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider text-white">
                    Ubah {editingLookup.type === 'departemen' ? 'Departemen / Divisi' : editingLookup.type === 'jabatan' ? 'Jabatan' : 'Grup Kerja'}
                  </h4>
                  <p className="text-[10px] text-indigo-100 font-medium">Perubahan akan memperbarui semua data karyawan terkait</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingLookup(null)}
                className="p-1.5 rounded-lg text-indigo-200 hover:text-white hover:bg-indigo-700/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditLookupSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  Nama {editingLookup.type === 'departemen' ? 'Departemen' : editingLookup.type === 'jabatan' ? 'Jabatan' : 'Grup'} Baru *
                </label>
                <input
                  type="text"
                  required
                  value={editLookupInput}
                  onChange={(e) => setEditLookupInput(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl text-[11px] text-amber-800 dark:text-amber-300">
                <strong>Catatan:</strong> Mengubah nama master ini akan otomatis memperbarui {employees.filter(e => (
                  editingLookup.type === 'departemen' ? e.departemen === editingLookup.oldValue :
                  editingLookup.type === 'jabatan' ? e.jabatan === editingLookup.oldValue :
                  e.grup === editingLookup.oldValue
                )).length} karyawan yang terdaftar.
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingLookup(null)}
                  className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* MODAL POPUP KONFIRMASI RESET DATABASE SISTEM HR */}
      {isResetModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl flex flex-col transition-all">
            
            {/* Modal Header */}
            <div className="bg-rose-600 dark:bg-rose-700 px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 text-white rounded-xl">
                  <ShieldAlert className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <h4 className="text-sm font-black uppercase tracking-wider text-white">
                    Konfirmasi Reset Database Sistem HR
                  </h4>
                  <p className="text-[10px] text-rose-100 font-medium">
                    PERINGATAN KERAS: Pengembalian Ke Setelan Awal Pabrik
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsResetModalOpen(false)}
                className="p-1.5 rounded-lg text-rose-200 hover:text-white hover:bg-rose-700/60 dark:hover:bg-rose-800/60 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleConfirmResetSubmit} className="p-6 space-y-5">
              
              <div className="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 font-black text-xs uppercase tracking-wide">
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  Dampak Reset Database
                </div>
                <p className="text-xs text-rose-700 dark:text-rose-300/90 leading-relaxed font-medium">
                  Seluruh data operasional & log akan dihapus secara permanen, <strong>kecuali daftar akun pengguna dan hak akses:</strong>
                </p>
                <ul className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1.5 pl-4 list-disc font-medium">
                  <li className="text-emerald-700 dark:text-emerald-400 font-bold">✓ TETAP DIPELIHARA: Daftar Akun Pengguna & Hak Akses (Role & Permissions)</li>
                  <li><strong>DIHAPUS:</strong> Database Master Karyawan</li>
                  <li><strong>DIHAPUS:</strong> Log Absensi Harian, Foto Biometrik & Log Presensi</li>
                  <li><strong>DIHAPUS:</strong> Log Pengajuan Cuti & Daftar Lembur Karyawan</li>
                  <li><strong>DIHAPUS:</strong> Rekap Slip Gaji Bulanan & Histori Payroll</li>
                </ul>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Untuk mengonfirmasi, ketik kata <span className="font-mono text-rose-600 dark:text-rose-400 font-black">"RESET"</span> di bawah ini:
                </label>
                <input
                  type="text"
                  value={resetConfirmationInput}
                  onChange={(e) => setResetConfirmationInput(e.target.value)}
                  placeholder="Ketik RESET untuk mengonfirmasi"
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-rose-500 uppercase tracking-wider"
                  required
                />
              </div>

              {/* Modal Footer */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsResetModalOpen(false)}
                  disabled={isResetting}
                  className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-5 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resetConfirmationInput.trim().toUpperCase() !== 'RESET' || isResetting}
                  className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all flex items-center gap-2 ${
                    resetConfirmationInput.trim().toUpperCase() === 'RESET' && !isResetting
                      ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-rose-500/20 hover:shadow-rose-500/30'
                      : 'bg-slate-300 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {isResetting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Mereset Database...
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      Ya, Reset Database Sekarang
                    </>
                  )}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}
