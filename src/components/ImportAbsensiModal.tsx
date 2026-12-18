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
  RefreshCw, 
  HelpCircle,
  Search,
  ArrowRight
} from 'lucide-react';
import { useApp } from './AppContext';
import { AttendanceRecord, AttendanceStatus } from '../types';
import ExcelWorksheetSelector, {
  WorksheetInfo,
  inspectWorkbookSheets,
  getDefaultWorksheetName,
} from './ExcelWorksheetSelector';

interface ImportAbsensiModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ParsedRow {
  rowNum: number;
  data: Omit<AttendanceRecord, 'id'>;
  isValid: boolean;
  isDuplicate: boolean;
  errors: string[];
  warnings: string[];
}

export default function ImportAbsensiModal({ isOpen, onClose }: ImportAbsensiModalProps) {
  const { employees, attendance, bulkImportAttendance, speakText } = useApp();

  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [loadedWorkbook, setLoadedWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetsInfo, setSheetsInfo] = useState<WorksheetInfo[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [overwriteDuplicates, setOverwriteDuplicates] = useState<boolean>(true);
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

  // Helper time formatter HH:mm
  const formatTimeString = (val: any): string => {
    if (val === undefined || val === null || val === '') return '';
    
    if (typeof val === 'number') {
      // Excel serial time fraction (e.g. 0.33333 is 08:00)
      try {
        const totalSeconds = Math.round(val * 24 * 60 * 60);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
      } catch (e) {
        // fallback
      }
    }

    const str = String(val).trim();
    if (!str) return '';

    // If matches standard HH:mm or HH:mm:ss
    const match = str.match(/^(\d{1,2}):(\d{1,2})/);
    if (match) {
      return `${String(match[1]).padStart(2, '0')}:${String(match[2]).padStart(2, '0')}`;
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

  // Download Excel Template (Clean header-only template without demo data)
  const downloadTemplate = (format: 'xlsx' | 'csv') => {
    const templateData = [
      {
        'NIK': '',
        'Nama Lengkap': '',
        'Tanggal': '',
        'Jam Masuk': '',
        'Jam Keluar': '',
        'Jam Istirahat': '',
        'Jam Kembali': '',
        'Status': 'Hadir',
        'Jam Lembur': 0,
        'Lembur Istirahat': 0,
        'Kategori Ijin': '',
        'Keterangan': ''
      }
    ];

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    
    // Set column widths
    worksheet['!cols'] = [
      { wch: 12 }, // NIK
      { wch: 22 }, // Nama Lengkap
      { wch: 14 }, // Tanggal
      { wch: 12 }, // Jam Masuk
      { wch: 12 }, // Jam Keluar
      { wch: 14 }, // Jam Istirahat
      { wch: 14 }, // Jam Kembali
      { wch: 22 }, // Status
      { wch: 12 }, // Jam Lembur
      { wch: 16 }, // Lembur Istirahat
      { wch: 24 }, // Kategori Ijin
      { wch: 36 }, // Keterangan
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Presensi');

    if (format === 'csv') {
      XLSX.writeFile(workbook, 'Template_Import_Presensi_HR.csv', { bookType: 'csv' });
    } else {
      XLSX.writeFile(workbook, 'Template_Import_Presensi_HR.xlsx');
    }
  };

  // Parse a specific worksheet from loaded workbook
  const parseWorksheet = (workbook: XLSX.WorkBook, sheetName: string): number => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) {
      setParsedRows([]);
      return 0;
    }

    const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

    if (!rawJson || rawJson.length === 0) {
      setParsedRows([]);
      return 0;
    }

    const seenNiksDatesInFile = new Set<string>();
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

          const rawNik = String(getVal('NIK', 'No Induk', 'No. Induk', 'Kode Karyawan')).trim();
          const rawTanggal = formatDateString(getVal('Tanggal', 'Tgl', 'Date'));
          const rawJamMasuk = formatTimeString(getVal('Jam Masuk', 'Masuk', 'Time In', 'Check In'));
          const rawJamKeluar = formatTimeString(getVal('Jam Keluar', 'Keluar', 'Time Out', 'Check Out'));
          const rawJamIstirahat = formatTimeString(getVal('Jam Istirahat', 'Istirahat', 'Break Start'));
          const rawJamKembali = formatTimeString(getVal('Jam Kembali', 'Kembali', 'Break End'));
          
          let rawStatusStr = String(getVal('Status', 'Status Kehadiran', 'Kehadiran')).trim();
          const rawJamLembur = parseNumber(getVal('Jam Lembur', 'Lembur', 'Overtime'));
          const rawLemburIstirahat = parseNumber(getVal('Lembur Istirahat', 'Lembur Istirahat'));
          const rawKategoriIjin = String(getVal('Kategori Ijin', 'Kategori', 'Keperluan Ijin')).trim();
          const rawKeterangan = String(getVal('Keterangan', 'Keterangan Absen', 'Catatan')).trim();

          const errors: string[] = [];
          const warnings: string[] = [];

          // Validation
          if (!rawNik) {
            errors.push('NIK tidak boleh kosong');
          }
          if (!rawTanggal) {
            errors.push('Tanggal tidak boleh kosong');
          }

          // Check if employee exists
          const employee = employees.find(e => e.nik.trim().toLowerCase() === rawNik.toLowerCase());
          if (rawNik && !employee) {
            errors.push(`Karyawan dengan NIK "${rawNik}" tidak ditemukan di database`);
          }

          // Map and validate status
          let mappedStatus: AttendanceStatus = 'Hadir';
          const cleanStatusStr = rawStatusStr.toLowerCase().replace(/[^a-zA-Z]/g, '');

          if (cleanStatusStr.includes('lelayu')) {
            mappedStatus = 'Ijin Lelayu';
          } else if (cleanStatusStr.includes('keluarga')) {
            mappedStatus = 'Ijin Kepentingan Keluarga';
          } else if (cleanStatusStr.includes('sakitdokter') || cleanStatusStr.includes('suratdokter')) {
            mappedStatus = 'Ijin Sakit (Surat Dokter)';
          } else if (cleanStatusStr.includes('sakit')) {
            mappedStatus = 'Sakit';
          } else if (cleanStatusStr.includes('ijin') || cleanStatusStr.includes('izin')) {
            mappedStatus = 'Ijin';
          } else if (cleanStatusStr.includes('alpha') || cleanStatusStr.includes('mangkir')) {
            mappedStatus = 'Alpha';
          } else if (cleanStatusStr.includes('cuti')) {
            mappedStatus = 'Cuti';
          } else if (cleanStatusStr.includes('terlambat')) {
            mappedStatus = 'Terlambat';
          } else if (cleanStatusStr.includes('setengah')) {
            mappedStatus = 'Setengah Hari';
          } else if (cleanStatusStr.includes('hadir') || cleanStatusStr.includes('masuk')) {
            mappedStatus = 'Hadir';
          } else {
            // Default based on times
            if (rawJamMasuk && rawJamKeluar) {
              mappedStatus = 'Hadir';
            } else {
              mappedStatus = 'Alpha';
              warnings.push(`Status tidak dikenali ("${rawStatusStr}"). Menggunakan default "Alpha" karena jam kerja kosong.`);
            }
          }

          // Auto calculate durations if it's a working status
          let istirahat = 0;
          let jamKerja = 0;
          let totalJamKerja = 0;

          if (mappedStatus === 'Hadir' || mappedStatus === 'Terlambat' || mappedStatus === 'Setengah Hari') {
            const tIn = rawJamMasuk || '08:00';
            const tOut = rawJamKeluar || '17:00';
            const tIst = rawJamIstirahat || '12:00';
            const tKem = rawJamKembali || '13:00';

            const [inH, inM] = tIn.split(':').map(Number);
            const [outH, outM] = tOut.split(':').map(Number);
            const [istH, istM] = tIst.split(':').map(Number);
            const [kemH, kemM] = tKem.split(':').map(Number);

            const totalMinutes = (outH * 60 + outM) - (inH * 60 + inM);
            const breakMinutes = (kemH * 60 + kemM) - (istH * 60 + istM);
            
            istirahat = Number((breakMinutes / 60).toFixed(2));
            jamKerja = Number(((totalMinutes - breakMinutes) / 60).toFixed(2));
            totalJamKerja = Number((jamKerja + rawJamLembur).toFixed(2));

            if (isNaN(totalJamKerja) || totalJamKerja < 0) {
              warnings.push('Perhitungan total jam kerja menghasilkan nilai negatif atau tidak valid. Silakan periksa jam masuk & keluar.');
              istirahat = 0;
              jamKerja = 0;
              totalJamKerja = 0;
            }
          }

          let isDuplicate = false;
          if (rawNik && rawTanggal) {
            const existsInDb = attendance.some(
              r => r.nik.toLowerCase() === rawNik.toLowerCase() && r.tanggal === rawTanggal
            );
            if (existsInDb) {
              isDuplicate = true;
              warnings.push('Data presensi NIK & Tanggal ini sudah ada di database sistem');
            }

            const uniqueKey = `${rawNik.toLowerCase()}_${rawTanggal}`;
            if (seenNiksDatesInFile.has(uniqueKey)) {
              isDuplicate = true;
              warnings.push('Duplikat data presensi NIK & Tanggal dalam file Excel');
            } else {
              seenNiksDatesInFile.add(uniqueKey);
            }
          }

          const recordData: Omit<AttendanceRecord, 'id'> = {
            nik: rawNik,
            nama: employee ? employee.nama : '',
            timestamp: `${rawTanggal} ${mappedStatus === 'Hadir' || mappedStatus === 'Terlambat' || mappedStatus === 'Setengah Hari' ? (rawJamMasuk || '08:00') : '00:00'}:00`,
            tanggal: rawTanggal,
            jamMasuk: (mappedStatus === 'Hadir' || mappedStatus === 'Terlambat' || mappedStatus === 'Setengah Hari') ? rawJamMasuk : '',
            jamKeluar: (mappedStatus === 'Hadir' || mappedStatus === 'Terlambat' || mappedStatus === 'Setengah Hari') ? rawJamKeluar : '',
            jamIstirahat: (mappedStatus === 'Hadir' || mappedStatus === 'Terlambat' || mappedStatus === 'Setengah Hari') ? rawJamIstirahat : '',
            jamKembali: (mappedStatus === 'Hadir' || mappedStatus === 'Terlambat' || mappedStatus === 'Setengah Hari') ? rawJamKembali : '',
            jamKerja,
            istirahat,
            totalJamKerja,
            status: mappedStatus,
            lemburIstirahat: rawLemburIstirahat,
            kategoriIjin: (mappedStatus !== 'Hadir' && mappedStatus !== 'Terlambat' && mappedStatus !== 'Setengah Hari') ? (rawKategoriIjin || mappedStatus) : '',
            keterangan: rawKeterangan,
            jamLembur: (mappedStatus === 'Hadir' || mappedStatus === 'Terlambat' || mappedStatus === 'Setengah Hari') ? rawJamLembur : 0
          };

          const isValid = errors.length === 0;

          parsedList.push({
            rowNum: idx + 2, // Excel row starts at 2 (1 is header)
            data: recordData,
            isValid,
            isDuplicate,
            errors,
            warnings
          });
        });

        setParsedRows(parsedList);
        return parsedList.length;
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

        const count = defaultSheet ? parseWorksheet(workbook, defaultSheet) : 0;
        setIsLoading(false);
        speakText(`Selesai menganalisis file spreadsheet. Ditemukan ${identifiedSheets.length} worksheet dan ${count} baris data pada worksheet ${defaultSheet}.`);
      } catch (err: any) {
        console.error(err);
        alert('Gagal memproses file excel: ' + err.message);
        setLoadedWorkbook(null);
        setSheetsInfo([]);
        setSelectedSheet('');
        setParsedRows([]);
        setIsLoading(false);
      }
    };

    reader.onerror = () => {
      alert('Gagal membaca file!');
      setIsLoading(false);
    };

    reader.readAsArrayBuffer(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) {
      processFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
    e.target.value = '';
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const handleImportSubmit = () => {
    const rowsToImport = parsedRows.filter(r => {
      if (!r.isValid) return false;
      if (r.isDuplicate && !overwriteDuplicates) return false;
      return true;
    });

    if (rowsToImport.length === 0) {
      alert('Tidak ada data presensi valid yang dapat diimpor dengan opsi pilihan Anda!');
      return;
    }

    const payload = rowsToImport.map(r => r.data);
    bulkImportAttendance(payload, overwriteDuplicates);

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
    speakText(`Berhasil mengimpor ${newCount} log presensi baru dan memperbarui ${updatedCount} data`);
  };

  const filteredPreviewRows = parsedRows.filter(r => {
    const matchesSearch = searchPreview === '' || 
      r.data.nik.toLowerCase().includes(searchPreview.toLowerCase()) ||
      r.data.nama.toLowerCase().includes(searchPreview.toLowerCase()) ||
      r.data.tanggal.includes(searchPreview) ||
      r.data.status.toLowerCase().includes(searchPreview.toLowerCase());

    if (statusFilter === 'VALID') return matchesSearch && r.isValid && !r.isDuplicate;
    if (statusFilter === 'DUPLICATE') return matchesSearch && r.isDuplicate;
    if (statusFilter === 'ERROR') return matchesSearch && !r.isValid;
    return matchesSearch;
  });

  const validCount = parsedRows.filter(r => r.isValid && !r.isDuplicate).length;
  const duplicateCount = parsedRows.filter(r => r.isValid && r.isDuplicate).length;
  const errorCount = parsedRows.filter(r => !r.isValid).length;

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-3 md:p-6 animate-fade-in" id="import-absensi-modal">
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full max-w-5xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh] transition-all">
        
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-purple-600 to-indigo-700 dark:from-purple-700 dark:to-indigo-800 px-6 py-4 text-white flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/20 text-white rounded-xl shadow-xs">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black uppercase tracking-wider text-white flex items-center gap-2">
                Import Data Presensi Periode Sebelumnya (.xlsx / .csv)
              </h3>
              <p className="text-xs text-purple-100 font-medium">
                Upload file spreadsheet untuk memasukkan data logs presensi harian secara manual dan instan.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-purple-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            id="close-import-absensi-modal-btn"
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
                  Proses Import Presensi Berhasil!
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Data log presensi manual telah tersimpan secara presisi ke dalam database sistem & Firebase.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-2xl mx-auto">
                <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-center">
                  <span className="text-[10px] font-black uppercase text-slate-400 block">Total Baris</span>
                  <span className="text-xl font-black text-slate-800 dark:text-white">{importStats.total}</span>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/40 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-center">
                  <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 block">Presensi Baru</span>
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
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                >
                  Selesai & Tutup
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* FILE CHOOSE SECTION */}
              {!loadedWorkbook ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  
                  {/* Left Column: Guidelines & Instruction */}
                  <div className="lg:col-span-1 bg-slate-50 dark:bg-slate-900/40 border border-slate-100 dark:border-slate-800 p-5 rounded-2xl space-y-4">
                    <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider flex items-center gap-2">
                      <HelpCircle className="w-4.5 h-4.5 text-purple-600" />
                      Panduan Format Spreadsheet
                    </h4>
                    
                    <ul className="text-xs text-slate-600 dark:text-slate-400 space-y-3 leading-relaxed list-disc list-inside">
                      <li>Gunakan format file <strong>.xlsx</strong> (Microsoft Excel) atau <strong>.csv</strong>.</li>
                      <li><strong>NIK</strong> harus cocok persis dengan data karyawan terdaftar di sistem.</li>
                      <li>Kolom <strong>Nama Lengkap</strong> bersifat opsional sebagai pembantu visual.</li>
                      <li>Format kolom <strong>Tanggal</strong> wajib: <code className="bg-slate-200/60 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px]">YYYY-MM-DD</code> (contoh: 2026-07-15).</li>
                      <li>Format kolom <strong>Jam</strong> wajib: <code className="bg-slate-200/60 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-[11px]">HH:mm</code> (contoh: 08:00, 17:00).</li>
                      <li>
                        Kolom <strong>Status</strong> bernilai salah satu dari: <br/>
                        <code className="text-purple-600 dark:text-purple-400 font-semibold font-mono text-[10px]">Hadir, Terlambat, Ijin, Ijin Lelayu, Ijin Kepentingan Keluarga, Ijin Sakit (Surat Dokter), Sakit, Alpha, Cuti, Setengah Hari</code>.
                      </li>
                      <li>Sistem secara otomatis akan menghitung total durasi kerja dan istirahat berdasarkan input jam masuk/keluar Anda.</li>
                    </ul>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[10px] text-slate-400 font-bold block mb-2 uppercase">Download Template Kosong:</span>
                      <div className="flex gap-2">
                        <button
                          onClick={() => downloadTemplate('xlsx')}
                          className="flex-1 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Template.xlsx
                        </button>
                        <button
                          onClick={() => downloadTemplate('csv')}
                          className="flex-1 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Template.csv
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Drag and Drop Area */}
                  <div className="lg:col-span-2 flex flex-col justify-center">
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={triggerFileInput}
                      className={`h-80 border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-6 text-center cursor-pointer transition-all ${
                        isDragging 
                          ? 'border-purple-500 bg-purple-500/5' 
                          : 'border-slate-300 dark:border-slate-700 hover:border-purple-500 hover:bg-purple-500/5'
                      }`}
                    >
                      <input 
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        accept=".xlsx, .xls, .csv"
                        className="hidden"
                      />
                      
                      {isLoading ? (
                        <div className="space-y-3 animate-pulse">
                          <RefreshCw className="w-12 h-12 text-purple-600 animate-spin mx-auto" />
                          <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">Membaca & Memvalidasi File...</h4>
                          <p className="text-xs text-slate-400">Harap tunggu sementara sistem menganalisis baris spreadsheet</p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="w-16 h-16 bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 rounded-full flex items-center justify-center mx-auto shadow-md">
                            <Upload className="w-8 h-8" />
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                              Drag & Drop File Di Sini
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                              Atau klik untuk memilih file dari penyimpanan komputer Anda
                            </p>
                          </div>
                          <div className="text-[10px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-900 px-3 py-1 rounded-full inline-block">
                            Format yang didukung: .xlsx, .xls, .csv
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                
                /* PREVIEW DATA SCREEN */
                <div className="space-y-4 animate-fade-in">
                  
                  {/* Worksheet Identification & Selector */}
                  <ExcelWorksheetSelector
                    fileName={fileName}
                    sheets={sheetsInfo}
                    selectedSheet={selectedSheet}
                    onSelectSheet={handleSelectSheet}
                    accentColor="purple"
                    onResetFile={resetUploadState}
                  />

                  {/* Filter & Actions Board */}
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-150 dark:border-slate-700/80">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setStatusFilter('ALL')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          statusFilter === 'ALL' 
                            ? 'bg-slate-800 text-white dark:bg-slate-700' 
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Semua ({parsedRows.length})
                      </button>
                      <button
                        onClick={() => setStatusFilter('VALID')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          statusFilter === 'VALID' 
                            ? 'bg-emerald-600 text-white' 
                            : 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Valid ({validCount})
                      </button>
                      <button
                        onClick={() => setStatusFilter('DUPLICATE')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          statusFilter === 'DUPLICATE' 
                            ? 'bg-indigo-600 text-white' 
                            : 'bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50'
                        }`}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Duplikat / Overwrite ({duplicateCount})
                      </button>
                      <button
                        onClick={() => setStatusFilter('ERROR')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          statusFilter === 'ERROR' 
                            ? 'bg-rose-600 text-white' 
                            : 'bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50'
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Error ({errorCount})
                      </button>
                    </div>

                    <div className="relative w-full md:w-64">
                      <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari NIK, nama, status..."
                        value={searchPreview}
                        onChange={(e) => setSearchPreview(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-9 pr-4 py-1.5 rounded-xl text-xs focus:outline-none focus:border-purple-500 text-slate-700 dark:text-slate-200"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs bg-purple-500/5 border border-purple-500/20 p-4 rounded-2xl">
                    <FileCheck className="w-5 h-5 text-purple-600 shrink-0" />
                    <div className="flex-1">
                      <span className="font-bold text-slate-800 dark:text-purple-200 block">
                        Review Spreadsheet Teranalisis: "{fileName}" — Worksheet: "{selectedSheet}"
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">Silakan periksa daftar di bawah. Data yang berwarna hijau/biru siap dimasukkan ke database.</span>
                    </div>
                  </div>

                  {/* Datatable preview */}
                  <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs bg-white dark:bg-slate-900">
                    <div className="overflow-x-auto max-h-[360px]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px] font-black border-b border-slate-100 dark:border-slate-700">
                            <th className="px-4 py-3 text-center">Baris</th>
                            <th className="px-4 py-3">Karyawan</th>
                            <th className="px-4 py-3">Tanggal</th>
                            <th className="px-4 py-3">Jam Masuk/Pulang</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3">Total Jam</th>
                            <th className="px-4 py-3">Lembur</th>
                            <th className="px-4 py-3">Status Verifikasi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                          {filteredPreviewRows.length === 0 ? (
                            <tr>
                              <td colSpan={8} className="text-center py-12 text-slate-400 font-semibold italic">
                                Tidak ada data yang sesuai filter pilihan Anda.
                              </td>
                            </tr>
                          ) : (
                            filteredPreviewRows.map((row) => (
                              <tr key={row.rowNum} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                                <td className="px-4 py-3.5 text-center font-mono font-bold text-slate-400 bg-slate-50/30 dark:bg-slate-900/10">
                                  {row.rowNum}
                                </td>
                                <td className="px-4 py-3.5">
                                  <div>
                                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                                      {row.data.nama || 'Tidak Dikenal'}
                                    </span>
                                    <span className="font-mono text-[10px] text-slate-400">NIK: {row.data.nik || '-'}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 font-mono text-slate-600 dark:text-slate-400">
                                  {row.data.tanggal}
                                </td>
                                <td className="px-4 py-3.5 font-mono">
                                  {row.data.jamMasuk ? (
                                    <div>
                                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">{row.data.jamMasuk}</span>
                                      <span className="text-slate-400 mx-1">s/d</span>
                                      <span className="text-rose-600 dark:text-rose-400 font-bold">{row.data.jamKeluar || '--:--'}</span>
                                    </div>
                                  ) : (
                                    <span className="text-slate-400 dark:text-slate-500 italic">-</span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5">
                                  <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] uppercase tracking-wide ${
                                    row.data.status === 'Hadir' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400' :
                                    row.data.status === 'Terlambat' ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400' :
                                    row.data.status === 'Alpha' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400' :
                                    'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-400'
                                  }`}>
                                    {row.data.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 font-mono font-bold text-slate-700 dark:text-slate-300">
                                  {row.data.jamKerja > 0 ? `${row.data.jamKerja} Jam` : '-'}
                                </td>
                                <td className="px-4 py-3.5 font-mono text-slate-600 dark:text-slate-400">
                                  {row.data.jamLembur > 0 ? `${row.data.jamLembur} Jam` : '-'}
                                </td>
                                <td className="px-4 py-3.5">
                                  {row.isValid ? (
                                    row.isDuplicate ? (
                                      <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 font-bold">
                                        <AlertTriangle className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                        <span>Update (Ganti)</span>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                        <span>Siap Simpan</span>
                                      </div>
                                    )
                                  ) : (
                                    <div className="space-y-1">
                                      {row.errors.map((err, i) => (
                                        <div key={i} className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                                          <XCircle className="w-3 h-3 text-rose-500 shrink-0" />
                                          <span className="text-[10px] leading-tight">{err}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  
                                  {/* Render warnings */}
                                  {row.warnings.length > 0 && row.isValid && (
                                    <div className="mt-1 space-y-0.5">
                                      {row.warnings.map((warn, i) => (
                                        <div key={i} className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                          <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                                          <span className="text-[9px] leading-tight">{warn}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Overwrite Toggle */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-900/30 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        id="overwrite-check"
                        checked={overwriteDuplicates}
                        onChange={(e) => setOverwriteDuplicates(e.target.checked)}
                        className="w-4 h-4 text-purple-600 border-slate-300 rounded focus:ring-purple-500 mt-0.5 cursor-pointer"
                      />
                      <label htmlFor="overwrite-check" className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <strong className="font-bold text-slate-800 dark:text-white block mb-0.5">Timpa (Overwrite) jika data presensi sudah ada</strong>
                        Centang opsi ini untuk menggantikan log presensi lama jika ditemukan NIK & Tanggal yang sama pada database.
                      </label>
                    </div>

                    <div className="flex gap-2.5 shrink-0">
                      <button
                        onClick={resetUploadState}
                        className="px-4 py-2 bg-white hover:bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Ganti File
                      </button>
                      <button
                        onClick={handleImportSubmit}
                        disabled={parsedRows.filter(r => r.isValid && (overwriteDuplicates || !r.isDuplicate)).length === 0}
                        className="px-5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer inline-flex items-center gap-1.5"
                      >
                        Selesai Import
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

        </div>
        
        {/* Modal Footer */}
        <div className="bg-slate-50 dark:bg-slate-900 px-6 py-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
}
