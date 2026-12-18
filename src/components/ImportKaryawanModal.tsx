import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { 
  Upload, 
  Download, 
  FileSpreadsheet, 
  X, 
  CheckCircle2, 
  AlertTriangle, 
  XCircle, 
  FileCheck, 
  Users, 
  RefreshCw, 
  HelpCircle,
  Search,
  Building,
  Briefcase,
  Layers,
  ArrowRight
} from 'lucide-react';
import { useApp } from './AppContext';
import { Employee } from '../types';
import ExcelWorksheetSelector, {
  WorksheetInfo,
  inspectWorkbookSheets,
  getDefaultWorksheetName,
} from './ExcelWorksheetSelector';

interface ImportKaryawanModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ParsedRow {
  rowNum: number;
  data: Omit<Employee, 'id'>;
  isValid: boolean;
  isDuplicate: boolean;
  errors: string[];
  warnings: string[];
}

export default function ImportKaryawanModal({ isOpen, onClose }: ImportKaryawanModalProps) {
  const { employees, bulkImportEmployees, departments, jabatans, groups, speakText } = useApp();

  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [loadedWorkbook, setLoadedWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetsInfo, setSheetsInfo] = useState<WorksheetInfo[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [overwriteDuplicates, setOverwriteDuplicates] = useState<boolean>(false);
  const [searchPreview, setSearchPreview] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'VALID' | 'DUPLICATE' | 'ERROR'>('ALL');
  const [isImportDone, setIsImportDone] = useState<boolean>(false);
  const [importStats, setImportStats] = useState<{ total: number; success: number; updated: number; skipped: number }>({ total: 0, success: 0, updated: 0, skipped: 0 });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetUploadState = () => {
    setParsedRows([]);
    setFileName('');
    setLoadedWorkbook(null);
    setSheetsInfo([]);
    setSelectedSheet('');
    setSearchPreview('');
    setStatusFilter('ALL');
    setIsImportDone(false);
  };

  if (!isOpen) return null;

  // Helper date formatter YYYY-MM-DD
  const formatDateString = (val: any): string => {
    if (!val) return '';
    if (val instanceof Date) {
      if (isNaN(val.getTime())) return '';
      const year = val.getFullYear();
      const month = String(val.getMonth() + 1).padStart(2, '0');
      const day = String(val.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    if (typeof val === 'number') {
      try {
        const dateObj = XLSX.SSF.parse_date_code(val);
        if (dateObj) {
          const year = dateObj.y;
          const month = String(dateObj.m).padStart(2, '0');
          const day = String(dateObj.d).padStart(2, '0');
          return `${year}-${month}-${day}`;
        }
      } catch (e) {
        // fallback
      }
    }
    const str = String(val).trim();
    // Handle DD/MM/YYYY or DD-MM-YYYY
    if (str.includes('/') || str.includes('-')) {
      const parts = str.split(/[/|-]/);
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          // YYYY-MM-DD
          return `${parts[0]}-${String(parts[1]).padStart(2, '0')}-${String(parts[2]).padStart(2, '0')}`;
        } else if (parts[2].length === 4) {
          // DD-MM-YYYY
          return `${parts[2]}-${String(parts[1]).padStart(2, '0')}-${String(parts[0]).padStart(2, '0')}`;
        }
      }
    }
    return str;
  };

  // Number parser
  const parseNumber = (val: any): number => {
    if (val === undefined || val === null || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const cleanStr = String(val).replace(/[^0-9.-]/g, '');
    const num = parseFloat(cleanStr);
    return isNaN(num) ? 0 : num;
  };

  // Calculate age
  const calculateAge = (birthDateStr: string): number => {
    if (!birthDateStr) return 25;
    const birth = new Date(birthDateStr);
    if (isNaN(birth.getTime())) return 25;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age > 0 ? age : 25;
  };

  // Calculate masa kerja
  const calculateMasaKerja = (joinDateStr: string): string => {
    if (!joinDateStr) return '0 Tahun 0 Bulan';
    const join = new Date(joinDateStr);
    if (isNaN(join.getTime())) return '0 Tahun 0 Bulan';
    const today = new Date();
    let years = today.getFullYear() - join.getFullYear();
    let months = today.getMonth() - join.getMonth();
    if (months < 0) {
      years--;
      months += 12;
    }
    if (years < 0) return '0 Bulan';
    if (years === 0) return `${months} Bulan`;
    return `${years} Tahun ${months} Bulan`;
  };

  // Download Excel Template (Clean header-only template without demo data)
  const downloadTemplate = (format: 'xlsx' | 'csv') => {
    const templateData = [
      {
        'NIK': '',
        'Nomor KTP': '',
        'Nama Lengkap': '',
        'Departemen': departments[0] || '',
        'Jabatan': jabatans[0] || '',
        'Grup Kerja': groups[0] || '',
        'Status Pekerjaan': '',
        'Tanggal Masuk': '',
        'Tempat Lahir': '',
        'Tanggal Lahir': '',
        'Alamat KTP': '',
        'Desa': '',
        'Kecamatan': '',
        'Kabupaten': '',
        'Nama Bank': '',
        'Nomor Rekening': '',
        'Tipe Gaji Pokok': 'Bulanan',
        'Gaji Pokok': 0,
        'Tunjangan Kehadiran': 0,
        'Tunjangan Ekstra': 0,
        'Tunjangan Prestasi': 0,
        'Tunjangan Jabatan': 0,
        'Tunjangan Skill': 0,
        'Tunjangan Lain': 0,
        'Bonus': 0,
        'Potongan BPJS TK': 0,
        'Potongan BPJS Kesehatan': 0,
        'Potongan Koperasi': 0,
        'Potongan Toko': 0,
        'Tanggal Mulai Kontrak': '',
        'Tanggal Akhir Kontrak': '',
        'Durasi Kontrak': ''
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    
    // Set column widths
    worksheet['!cols'] = [
      { wch: 12 }, // NIK
      { wch: 20 }, // No KTP
      { wch: 24 }, // Nama
      { wch: 24 }, // Departemen
      { wch: 22 }, // Jabatan
      { wch: 22 }, // Grup Kerja
      { wch: 18 }, // Status
      { wch: 14 }, // Tgl Masuk
      { wch: 16 }, // Tempat Lahir
      { wch: 14 }, // Tgl Lahir
      { wch: 28 }, // Alamat KTP
      { wch: 16 }, // Desa
      { wch: 16 }, // Kecamatan
      { wch: 16 }, // Kabupaten
      { wch: 14 }, // Bank
      { wch: 18 }, // No Rekening
      { wch: 16 }, // Tipe Gaji Pokok
      { wch: 16 }, // Gaji Pokok
      { wch: 20 }, // Tunjangan Kehadiran
      { wch: 18 }, // Tunjangan Ekstra
      { wch: 18 }, // Tunjangan Prestasi
      { wch: 18 }, // Tunjangan Jabatan
      { wch: 18 }, // Tunjangan Skill
      { wch: 18 }, // Tunjangan Lain
      { wch: 16 }, // Bonus
      { wch: 18 }, // BPJS TK
      { wch: 20 }, // BPJS Kesehatan
      { wch: 18 }, // Potongan Koperasi
      { wch: 16 }, // Potongan Toko
      { wch: 20 }, // Tgl Mulai Kontrak
      { wch: 20 }, // Tgl Akhir Kontrak
      { wch: 16 }, // Durasi Kontrak
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Master Karyawan');

    if (format === 'csv') {
      XLSX.writeFile(workbook, 'Template_Import_Karyawan_HR.csv', { bookType: 'csv' });
    } else {
      XLSX.writeFile(workbook, 'Template_Import_Karyawan_HR.xlsx');
    }
  };

  // Parse a specific worksheet from a loaded workbook
  const parseWorksheet = (workbook: XLSX.WorkBook, sheetName: string) => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) {
      setParsedRows([]);
      return;
    }

    const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

    if (!rawJson || rawJson.length === 0) {
      setParsedRows([]);
      return;
    }

    const seenNiksInFile = new Set<string>();
    const parsedList: ParsedRow[] = [];

        rawJson.forEach((row, idx) => {
          // Flexible key lookup
          const getVal = (...keys: string[]): any => {
            for (const k of keys) {
              for (const rowKey of Object.keys(row)) {
                if (rowKey.trim().toLowerCase() === k.trim().toLowerCase()) {
                  return row[rowKey];
                }
              }
            }
            return '';
          };

          const rawNik = String(getVal('NIK', 'No. Induk', 'No Induk', 'Kode Karyawan', 'ID Karyawan')).trim();
          const rawNoKtp = String(getVal('Nomor KTP', 'No KTP', 'No. KTP', 'NIK KTP', 'KTP')).trim();
          const rawNama = String(getVal('Nama Lengkap', 'Nama', 'Nama Karyawan')).trim();
          const rawDept = String(getVal('Departemen', 'Departemen / Divisi', 'Divisi', 'Bagian', 'Unit Kerja')).trim() || (departments[0] || 'Produksi & Manufaktur');
          const rawJabatan = String(getVal('Jabatan', 'Posisi', 'Pekerjaan', 'Jabatan Karyawan')).trim() || (jabatans[0] || 'Operator Produksi');
          const rawGrup = String(getVal('Grup Kerja', 'Grup', 'Shift', 'Grup Shift', 'Kelompok Kerja')).trim() || (groups[0] || 'Grup Non-Shift (Office)');
          const rawStatus = String(getVal('Status Pekerjaan', 'Status', 'Status Karyawan', 'Status Kontrak')).trim() || 'Kontrak';

          const rawTglMasuk = formatDateString(getVal('Tanggal Masuk', 'Tgl Masuk', 'TglMasuk', 'Mulai Kerja'));
          const rawTempatLahir = String(getVal('Tempat Lahir', 'Kota Lahir')).trim() || 'Surakarta';
          const rawTglLahir = formatDateString(getVal('Tanggal Lahir', 'Tgl Lahir', 'TglLahir'));

          const rawAlamat = String(getVal('Alamat KTP', 'Alamat', 'Alamat Lengkap')).trim();
          const rawDesa = String(getVal('Desa', 'Desa / Kelurahan', 'Kelurahan')).trim();
          const rawKecamatan = String(getVal('Kecamatan')).trim();
          const rawKabupaten = String(getVal('Kabupaten', 'Kabupaten / Kota', 'Kota')).trim();
          const rawNamaBank = String(getVal('Nama Bank', 'Bank', 'NamaBank')).trim();
          const rawNomorRekening = String(getVal('Nomor Rekening', 'No Rekening', 'No. Rekening', 'No Rek', 'Rekening')).trim();

          const rawTipeGaji = String(getVal('Tipe Gaji Pokok', 'Tipe Gaji', 'Skema Gaji')).trim() || 'Bulanan';
          const rawGajiPokok = parseNumber(getVal('Gaji Pokok', 'Gaji Pokok (Rp)', 'Gaji', 'Upah Pokok'));
          const rawTunjKehadiran = parseNumber(getVal('Tunjangan Kehadiran', 'Tunjangan Kehadiran (Rp)', 'Tunj Kehadiran', 'Insentif Kehadiran'));
          const rawTunjEkstra = parseNumber(getVal('Tunjangan Ekstra', 'Tunjangan Ekstra (Rp)', 'Tunj Ekstra', 'Insentif Tambahan'));
          const rawTunjPrestasi = parseNumber(getVal('Tunjangan Prestasi', 'Tunjangan Prestasi (Rp)', 'Tunj Prestasi'));
          const rawTunjJabatan = parseNumber(getVal('Tunjangan Jabatan', 'Tunjangan Jabatan (Rp)', 'Tunj Jabatan'));
          const rawTunjSkill = parseNumber(getVal('Tunjangan Skill', 'Tunjangan Skill (Rp)', 'Tunj Skill', 'Tunjangan Keahlian'));
          const rawTunjLain = parseNumber(getVal('Tunjangan Lain', 'Tunjangan Lain (Rp)', 'Tunj Lain', 'Tunjangan Lainnya'));
          const rawBonus = parseNumber(getVal('Bonus', 'Bonus / Insentif (Rp)', 'Bonus (Rp)', 'Insentif'));
          const rawBonusKhusus = parseNumber(getVal('Bonus Khusus', 'Bonus Khusus (Rp)'));

          const rawPotBpjsTk = getVal('Potongan BPJS TK', 'Potongan BPJS TK (Rp)', 'BPJS Ketenagakerjaan', 'BPJS TK');
          const rawPotBpjsKes = getVal('Potongan BPJS Kesehatan', 'Potongan BPJS Kesehatan (Rp)', 'BPJS Kesehatan', 'BPJS Kes');
          const rawPotBpjsPensiun = parseNumber(getVal('Potongan BPJS Pensiun', 'Potongan BPJS Pensiun (Rp)', 'BPJS Pensiun'));
          const rawPotKoperasi = parseNumber(getVal('Potongan Koperasi', 'Potongan Koperasi (Rp)', 'Koperasi'));
          const rawPotToko = parseNumber(getVal('Potongan Toko', 'Potongan Toko (Rp)', 'Toko'));

          const rawTglMulaiKontrak = formatDateString(getVal('Tanggal Mulai Kontrak', 'Tgl Mulai Kontrak'));
          const rawTglAkhirKontrak = formatDateString(getVal('Tanggal Akhir Kontrak', 'Tgl Akhir Kontrak'));
          const rawDurasiKontrak = String(getVal('Durasi Kontrak', 'Durasi')).trim();

          const errors: string[] = [];
          const warnings: string[] = [];

          if (!rawNik) {
            errors.push('NIK tidak boleh kosong');
          }
          if (!rawNama) {
            errors.push('Nama tidak boleh kosong');
          }

          let isDuplicate = false;
          if (rawNik) {
            const existsInDb = employees.some(e => e.nik.toLowerCase() === rawNik.toLowerCase());
            if (existsInDb) {
              isDuplicate = true;
              warnings.push('NIK sudah ada di database sistem');
            }
            if (seenNiksInFile.has(rawNik.toLowerCase())) {
              isDuplicate = true;
              warnings.push('NIK duplikat dalam file excel');
            } else {
              seenNiksInFile.add(rawNik.toLowerCase());
            }
          }

          const empData: Omit<Employee, 'id'> = {
            nik: rawNik,
            noKtp: rawNoKtp || '',
            nama: rawNama,
            departemen: rawDept,
            jabatan: rawJabatan,
            grup: rawGrup,
            statusPekerjaan: rawStatus,
            statusKaryawan: 'Aktif',
            tanggalMasuk: rawTglMasuk || new Date().toISOString().split('T')[0],
            masaKerja: calculateMasaKerja(rawTglMasuk),
            tempatLahir: rawTempatLahir,
            tanggalLahir: rawTglLahir || '1995-01-01',
            usia: calculateAge(rawTglLahir),
            alamatKtp: rawAlamat || '-',
            desa: rawDesa || '-',
            kecamatan: rawKecamatan || '-',
            kabupaten: rawKabupaten || '-',
            namaBank: rawNamaBank || 'BCA',
            nomorRekening: rawNomorRekening || '',
            tipeGajiPokok: (rawTipeGaji === 'Harian' || rawTipeGaji === 'Borongan') ? rawTipeGaji : 'Bulanan',
            gajiPokok: rawGajiPokok,
            tunjanganKehadiran: rawTunjKehadiran,
            tunjanganEkstra: rawTunjEkstra,
            tunjanganPrestasi: rawTunjPrestasi,
            tunjanganJabatan: rawTunjJabatan,
            tunjanganSkill: rawTunjSkill,
            tunjanganLain: rawTunjLain,
            bonus: rawBonus,
            bonusKhusus: rawBonusKhusus,
            potonganBpjsKetenagakerjaan: rawPotBpjsTk !== '' ? parseNumber(rawPotBpjsTk) : undefined,
            potonganBpjsKesehatan: rawPotBpjsKes !== '' ? parseNumber(rawPotBpjsKes) : undefined,
            potonganBpjsPensiun: rawPotBpjsPensiun,
            potonganKoperasi: rawPotKoperasi,
            potonganToko: rawPotToko,
            tanggalMulaiKontrak: rawTglMulaiKontrak || undefined,
            tanggalAkhirKontrak: rawTglAkhirKontrak || undefined,
            durasiKontrak: rawDurasiKontrak || undefined
          };

          parsedList.push({
            rowNum: idx + 2, // 1-indexed Excel row after header
            data: empData,
            isValid: errors.length === 0,
            isDuplicate,
            errors,
            warnings
          });
        });

        setParsedRows(parsedList);
  };

  // Switch active worksheet
  const handleSelectSheet = (sheetName: string) => {
    setSelectedSheet(sheetName);
    setSearchPreview('');
    setStatusFilter('ALL');
    if (loadedWorkbook) {
      parseWorksheet(loadedWorkbook, sheetName);
    }
  };

  // Parse Uploaded File & Identify Worksheets
  const processFile = (file: File) => {
    setFileName(file.name);
    setIsLoading(true);
    setIsImportDone(false);
    setSearchPreview('');
    setStatusFilter('ALL');

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const buffer = e.target?.result;
        const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
        const identifiedSheets = inspectWorkbookSheets(workbook);
        const defaultSheet = getDefaultWorksheetName(identifiedSheets);

        setLoadedWorkbook(workbook);
        setSheetsInfo(identifiedSheets);
        setSelectedSheet(defaultSheet);

        if (defaultSheet) {
          parseWorksheet(workbook, defaultSheet);
        } else {
          setParsedRows([]);
        }
        setIsLoading(false);
      } catch (err) {
        console.error('Error parsing excel:', err);
        alert('Gagal membaca file Excel / CSV. Pastikan format file sesuai!');
        setLoadedWorkbook(null);
        setSheetsInfo([]);
        setSelectedSheet('');
        setParsedRows([]);
        setIsLoading(false);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  // Submit Import
  const handleExecuteImport = () => {
    if (parsedRows.length === 0) return;

    // Determine rows to import
    const rowsToImport = parsedRows.filter(r => {
      if (!r.isValid) return false;
      if (r.isDuplicate && !overwriteDuplicates) return false;
      return true;
    });

    if (rowsToImport.length === 0) {
      alert('Tidak ada data karyawan valid yang dapat diimpor dengan opsi pilihan Anda!');
      return;
    }

    const payload = rowsToImport.map(r => r.data);
    bulkImportEmployees(payload, overwriteDuplicates);

    const updatedCount = rowsToImport.filter(r => r.isDuplicate && overwriteDuplicates).length;
    const newCount = rowsToImport.length - updatedCount;
    const skippedCount = parsedRows.length - rowsToImport.length;

    setImportStats({
      total: parsedRows.length,
      success: newCount,
      updated: updatedCount,
      skipped: skippedCount
    });

    setIsImportDone(true);
    speakText(`Berhasil mengimpor ${newCount} karyawan baru, memperbarui ${updatedCount} data, serta menyinkronkan departemen, jabatan, grup, dan pengaturan gaji.`);
  };

  const filteredPreviewRows = parsedRows.filter(r => {
    const matchesSearch = searchPreview === '' || 
      r.data.nik.toLowerCase().includes(searchPreview.toLowerCase()) ||
      r.data.nama.toLowerCase().includes(searchPreview.toLowerCase()) ||
      (r.data.departemen && r.data.departemen.toLowerCase().includes(searchPreview.toLowerCase())) ||
      (r.data.jabatan && r.data.jabatan.toLowerCase().includes(searchPreview.toLowerCase()));

    if (statusFilter === 'VALID') return matchesSearch && r.isValid && !r.isDuplicate;
    if (statusFilter === 'DUPLICATE') return matchesSearch && r.isDuplicate;
    if (statusFilter === 'ERROR') return matchesSearch && !r.isValid;
    return matchesSearch;
  });

  const validCount = parsedRows.filter(r => r.isValid && !r.isDuplicate).length;
  const duplicateCount = parsedRows.filter(r => r.isValid && r.isDuplicate).length;
  const errorCount = parsedRows.filter(r => !r.isValid).length;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-3 md:p-6 animate-fade-in" id="import-excel-modal">
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full max-w-5xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] transition-all">
        
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 dark:from-emerald-700 dark:to-teal-800 px-6 py-4 text-white flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/20 text-white rounded-xl shadow-xs">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black uppercase tracking-wider text-white flex items-center gap-2">
                Import Data Karyawan Masal (.xlsx / .csv)
              </h3>
              <p className="text-xs text-emerald-100 font-medium">
                Upload file spreadsheet untuk menambah atau memperbarui data induk karyawan secara otomatis.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-emerald-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            id="close-import-modal-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {/* SUCCESS SCREEN */}
          {isImportDone ? (
            <div className="py-8 px-4 text-center space-y-6 animate-fade-in">
              <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-950/60 border-2 border-emerald-500 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-lg animate-bounce">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <h4 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-wide">
                  Proses Import Karyawan Berhasil!
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Data karyawan telah tersimpan secara presisi ke dalam database sistem HRD & Firebase.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-2xl mx-auto">
                <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-center">
                  <span className="text-[10px] font-black uppercase text-slate-400 block">Total Baris</span>
                  <span className="text-xl font-black text-slate-800 dark:text-white">{importStats.total}</span>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/40 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-center">
                  <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 block">Karyawan Baru</span>
                  <span className="text-xl font-black text-emerald-700 dark:text-emerald-300">+{importStats.success}</span>
                </div>
                <div className="bg-indigo-50 dark:bg-indigo-950/40 p-4 rounded-2xl border border-indigo-200 dark:border-indigo-800 text-center">
                  <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 block">Ditimpa / Updated</span>
                  <span className="text-xl font-black text-indigo-700 dark:text-indigo-300">{importStats.updated}</span>
                </div>
                <div className="bg-amber-50 dark:bg-amber-950/40 p-4 rounded-2xl border border-amber-200 dark:border-amber-800 text-center">
                  <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 block">Diabaikan</span>
                  <span className="text-xl font-black text-amber-700 dark:text-amber-300">{importStats.skipped}</span>
                </div>
              </div>

              <div className="max-w-2xl mx-auto bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 text-left space-y-2">
                <div className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  Sinkronisasi Otomatis Antar Modul Berhasil:
                </div>
                <ul className="text-[11px] text-slate-700 dark:text-slate-300 space-y-1 pl-6 list-disc font-medium">
                  <li><strong>Pengaturan Gaji & Slip Gaji:</strong> Seluruh komponen gaji pokok, tunjangan, lembur, dan potongan otomatis aktif.</li>
                  <li><strong>Daftar Departemen / Divisi:</strong> Tersinkronisasi otomatis dengan departemen dari file Excel.</li>
                  <li><strong>Daftar Jabatan & Grup Kerja:</strong> Tersinkronisasi otomatis dengan jabatan dan grup dari file Excel.</li>
                  <li><strong>Modul Absensi, Cuti, Lembur & THR:</strong> Siap digunakan langsung untuk seluruh karyawan yang diimpor.</li>
                </ul>
              </div>

              <div className="pt-4 flex justify-center gap-3">
                <button
                  onClick={resetUploadState}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Import File Lain
                </button>
                <button
                  onClick={onClose}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                >
                  Selesai & Lihat Database
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* STEP 1: FILE UPLOADER & TEMPLATE DOWNLOAD */}
              <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-3">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      1. Unduh Template Excel / CSV standar HRD
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Gunakan template resmi ini untuk memastikan semua nama kolom & data finansial sesuai database.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadTemplate('xlsx')}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Unduh .XLSX
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTemplate('csv')}
                      className="inline-flex items-center gap-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh .CSV
                    </button>
                  </div>
                </div>

                {/* Drag and Drop Zone */}
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-2 flex items-center gap-2">
                    <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    2. Upload File Spreadsheet Data Karyawan
                  </h4>
                  
                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                      isDragging 
                        ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30' 
                        : parsedRows.length > 0
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/30 dark:bg-emerald-950/10'
                        : 'border-slate-300 dark:border-slate-700 hover:border-emerald-400 bg-white dark:bg-slate-800'
                    }`}
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept=".xlsx, .xls, .csv"
                      className="hidden"
                    />

                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="p-3 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-full shadow-xs">
                        <Upload className="w-6 h-6" />
                      </div>

                      {fileName ? (
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 justify-center">
                            <FileCheck className="w-4 h-4 text-emerald-500" />
                            File Terpilih: <span className="text-emerald-600 dark:text-emerald-400">{fileName}</span>
                          </p>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Klik atau drag file lain jika ingin mengganti file
                          </p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                            Tarik & Lepas File Excel / CSV di Sini
                          </p>
                          <p className="text-[11px] text-slate-400 mt-1">
                            Format yang didukung: <span className="font-mono font-bold text-slate-600 dark:text-slate-300">.xlsx, .xls, .csv</span>
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* STEP 2: PREVIEW & VALIDATION TABLE */}
              {isLoading && (
                <div className="p-8 text-center space-y-3">
                  <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto" />
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Membaca & Menganalisis Data Spreadsheet...
                  </p>
                </div>
              )}

              {!isLoading && sheetsInfo.length > 0 && (
                <ExcelWorksheetSelector
                  fileName={fileName}
                  sheets={sheetsInfo}
                  selectedSheet={selectedSheet}
                  onSelectSheet={handleSelectSheet}
                  accentColor="emerald"
                  onResetFile={resetUploadState}
                />
              )}

              {!isLoading && parsedRows.length > 0 && (
                <div className="space-y-4">
                  {/* Summary Bar */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-slate-500" />
                        Total: <strong>{parsedRows.length}</strong> Baris
                      </span>

                      <button
                        type="button"
                        onClick={() => setStatusFilter('VALID')}
                        className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                          statusFilter === 'VALID'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Valid (Baru): {validCount}
                      </button>

                      <button
                        type="button"
                        onClick={() => setStatusFilter('DUPLICATE')}
                        className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                          statusFilter === 'DUPLICATE'
                            ? 'bg-amber-600 text-white'
                            : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Duplikat NIK: {duplicateCount}
                      </button>

                      {errorCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setStatusFilter('ERROR')}
                          className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            statusFilter === 'ERROR'
                              ? 'bg-rose-600 text-white'
                              : 'bg-rose-100 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Error: {errorCount}
                        </button>
                      )}

                      {statusFilter !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => setStatusFilter('ALL')}
                          className="text-[11px] font-bold text-slate-500 underline hover:text-slate-800 cursor-pointer"
                        >
                          Tampilkan Semua
                        </button>
                      )}
                    </div>

                    {/* Overwrite Toggle Option */}
                    <div className="flex items-center gap-2 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 rounded-xl border border-amber-200/80 dark:border-amber-800/80">
                      <input
                        type="checkbox"
                        id="overwrite-toggle"
                        checked={overwriteDuplicates}
                        onChange={(e) => setOverwriteDuplicates(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 accent-emerald-600 rounded cursor-pointer"
                      />
                      <label htmlFor="overwrite-toggle" className="text-xs font-bold text-amber-900 dark:text-amber-300 cursor-pointer">
                        Timpa / Update jika NIK sudah ada
                      </label>
                    </div>
                  </div>

                  {/* Search Bar Preview */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Cari dalam pratinjau import (NIK, Nama, Departemen, Jabatan)..."
                      value={searchPreview}
                      onChange={(e) => setSearchPreview(e.target.value)}
                      className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:border-emerald-500 font-medium text-slate-800 dark:text-slate-200"
                    />
                  </div>

                  {/* Table Preview */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 max-h-72">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 dark:bg-slate-900 text-[10px] font-black uppercase tracking-wider text-slate-500 sticky top-0 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="px-3 py-2.5 w-10 text-center">Baris</th>
                          <th className="px-3 py-2.5">Status Validasi</th>
                          <th className="px-3 py-2.5">NIK</th>
                          <th className="px-3 py-2.5">No. KTP</th>
                          <th className="px-3 py-2.5">Nama Lengkap</th>
                          <th className="px-3 py-2.5">Departemen</th>
                          <th className="px-3 py-2.5">Jabatan</th>
                          <th className="px-3 py-2.5">Grup Kerja</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">Gaji Pokok</th>
                          <th className="px-3 py-2.5">Tanggal Masuk</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium text-slate-700 dark:text-slate-300">
                        {filteredPreviewRows.length === 0 ? (
                          <tr>
                            <td colSpan={11} className="py-6 text-center text-slate-400">
                              Tidak ada data yang sesuai filter pencarian.
                            </td>
                          </tr>
                        ) : (
                          filteredPreviewRows.map((r, i) => (
                            <tr key={i} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors">
                              <td className="px-3 py-2 text-center font-mono font-bold text-slate-400">{r.rowNum}</td>
                              
                              <td className="px-3 py-2 whitespace-nowrap">
                                {!r.isValid ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800" title={r.errors.join(', ')}>
                                    <XCircle className="w-3 h-3" />
                                    Error: {r.errors[0]}
                                  </span>
                                ) : r.isDuplicate ? (
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                                    overwriteDuplicates
                                      ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                  }`}>
                                    <AlertTriangle className="w-3 h-3" />
                                    {overwriteDuplicates ? 'Akan Ditimpa' : 'Akan Diabaikan (Duplikat)'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Valid (Baru)
                                  </span>
                                )}
                              </td>

                              <td className="px-3 py-2 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {r.data.nik || '-'}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {r.data.noKtp || '-'}
                              </td>
                              <td className="px-3 py-2 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                {r.data.nama || '-'}
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {r.data.departemen}
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {r.data.jabatan}
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                {r.data.grup}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                                  {r.data.statusPekerjaan}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                Rp {r.data.gajiPokok.toLocaleString('id-ID')}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-500 whitespace-nowrap">
                                {r.data.tanggalMasuk}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

        </div>

        {/* Modal Footer */}
        {!isImportDone && (
          <div className="bg-slate-50 dark:bg-slate-900/90 px-6 py-4 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Batal
            </button>

            {parsedRows.length > 0 && (
              <button
                type="button"
                onClick={handleExecuteImport}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Proses Import Karyawan ({
                  parsedRows.filter(r => r.isValid && (!r.isDuplicate || overwriteDuplicates)).length
                } Data)
              </button>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
