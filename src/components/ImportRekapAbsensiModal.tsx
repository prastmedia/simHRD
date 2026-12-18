import React, { useState, useRef, useMemo } from 'react';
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
  Calendar,
  Sparkles,
  Check,
  Clock,
  Info,
  ArrowRight,
  Layers
} from 'lucide-react';
import { useApp } from './AppContext';
import { AttendanceRecord, AttendanceStatus } from '../types';
import { getCutoffDateRange, formatIndonesianDate } from '../utils';
import ExcelWorksheetSelector, {
  WorksheetInfo,
  inspectWorkbookSheets,
  getDefaultWorksheetName,
} from './ExcelWorksheetSelector';

interface ImportRekapAbsensiModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportSuccess?: (startDate: string, endDate: string) => void;
}

interface ParsedRekapRow {
  rowNum: number;
  nik: string;
  nama: string;
  jabatan: string;
  departemen: string;
  totalKehadiran: number;
  totalJamLemburIstirahat: number;
  ijin: number;
  ijinLelayu: number;
  ijinKepentinganKeluarga: number;
  ijinSakitSuratDokter: number;
  alpha: number;
  cuti: number;
  isValid: boolean;
  errors: string[];
  warnings: string[];
  generatedRecords: Omit<AttendanceRecord, 'id'>[];
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

export default function ImportRekapAbsensiModal({ isOpen, onClose, onImportSuccess }: ImportRekapAbsensiModalProps) {
  const { employees, holidays, workSchedule, bulkImportAttendance, speakText } = useApp();

  const cutoffStartDay = workSchedule?.periodeCutoff?.tanggalMulaiCutoff ?? 26;
  const cutoffEndDay = workSchedule?.periodeCutoff?.tanggalTutupBuku ?? 25;

  // Default to current period (e.g. June 2026 -> 2026-06)
  const [selectedMonth, setSelectedMonth] = useState<number>(6);
  const [selectedYear, setSelectedYear] = useState<number>(2026);

  const initialDates = useMemo(() => {
    return getCutoffDateRange(2026, 6, cutoffStartDay, cutoffEndDay);
  }, [cutoffStartDay, cutoffEndDay]);

  const [tanggalBukaBuku, setTanggalBukaBuku] = useState<string>(initialDates.startDate);
  const [tanggalTutupBuku, setTanggalTutupBuku] = useState<string>(initialDates.endDate);
  const [excludeSundaysAndHolidays, setExcludeSundaysAndHolidays] = useState<boolean>(true);
  const [overwriteDuplicates, setOverwriteDuplicates] = useState<boolean>(true);

  const [rawExcelData, setRawExcelData] = useState<Record<string, any>[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [loadedWorkbook, setLoadedWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetsInfo, setSheetsInfo] = useState<WorksheetInfo[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [searchPreview, setSearchPreview] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'VALID' | 'ERROR'>('ALL');
  const [selectedDetailRow, setSelectedDetailRow] = useState<ParsedRekapRow | null>(null);

  const resetUploadState = () => {
    setRawExcelData([]);
    setFileName('');
    setLoadedWorkbook(null);
    setSheetsInfo([]);
    setSelectedSheet('');
    setSearchPreview('');
    setStatusFilter('ALL');
    setSelectedDetailRow(null);
    setIsImportDone(false);
  };

  const [isImportDone, setIsImportDone] = useState<boolean>(false);
  const [importStats, setImportStats] = useState<{
    totalEmployees: number;
    totalDailyRecords: number;
    totalHadirGenerated: number;
    totalLeaveGenerated: number;
  }>({ totalEmployees: 0, totalDailyRecords: 0, totalHadirGenerated: 0, totalLeaveGenerated: 0 });

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Update dates when Periode Gaji (Bulan/Tahun) changes
  const handlePeriodChange = (newMonth: number, newYear: number) => {
    setSelectedMonth(newMonth);
    setSelectedYear(newYear);
    const range = getCutoffDateRange(newYear, newMonth, cutoffStartDay, cutoffEndDay);
    setTanggalBukaBuku(range.startDate);
    setTanggalTutupBuku(range.endDate);
  };

  // Compute working dates between Tanggal Buka Buku and Tanggal Tutup Buku
  const workingDatesInfo = useMemo(() => {
    if (!tanggalBukaBuku || !tanggalTutupBuku) {
      return { allDates: [] as string[], workingDates: [] as string[] };
    }
    const start = new Date(tanggalBukaBuku);
    const end = new Date(tanggalTutupBuku);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
      return { allDates: [] as string[], workingDates: [] as string[] };
    }

    const allDates: string[] = [];
    const workingDates: string[] = [];
    const holidaySet = new Set((holidays || []).map(h => h.date));

    const curr = new Date(start);
    while (curr <= end) {
      const y = curr.getFullYear();
      const m = String(curr.getMonth() + 1).padStart(2, '0');
      const d = String(curr.getDate()).padStart(2, '0');
      const dStr = `${y}-${m}-${d}`;
      allDates.push(dStr);

      const isSunday = curr.getDay() === 0;
      const isHoliday = holidaySet.has(dStr);

      if (excludeSundaysAndHolidays) {
        if (!isSunday && !isHoliday) {
          workingDates.push(dStr);
        }
      } else {
        workingDates.push(dStr);
      }

      curr.setDate(curr.getDate() + 1);
    }

    return {
      allDates,
      workingDates: workingDates.length > 0 ? workingDates : allDates
    };
  }, [tanggalBukaBuku, tanggalTutupBuku, holidays, excludeSundaysAndHolidays]);

  const parseNumber = (val: any): number => {
    if (val === undefined || val === null || val === '') return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    const cleanStr = String(val).replace(',', '.').replace(/[^0-9.-]/g, '');
    const num = parseFloat(cleanStr);
    return isNaN(num) ? 0 : num;
  };

  // Dynamically generate daily AttendanceRecords from rawExcelData + Period Date Range
  const parsedRows: ParsedRekapRow[] = useMemo(() => {
    if (!rawExcelData || rawExcelData.length === 0) return [];

    const availDates = workingDatesInfo.workingDates;
    const allDates = workingDatesInfo.allDates;

    const stdIn = workSchedule?.jamMasukStandard || '08:00';
    const stdOut = workSchedule?.jamPulangStandard || '17:00';
    const stdBreakStart = workSchedule?.jadwalIstirahat?.jamMulaiSeninKamis || '12:00';
    const stdBreakEnd = workSchedule?.jadwalIstirahat?.jamSelesaiSeninKamis || '13:00';

    const periodeLabel = `${MONTH_OPTIONS.find(m => m.value === selectedMonth)?.label || ''} ${selectedYear}`;

    return rawExcelData.map((row, idx) => {
      // Normalize keys for flexible matching
      const getVal = (...candidateKeys: string[]): any => {
        const rowKeys = Object.keys(row);
        // 1. Exact or normalized match
        for (const cand of candidateKeys) {
          const normCand = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
          for (const rk of rowKeys) {
            const normRk = rk.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (normRk === normCand) {
              return row[rk];
            }
          }
        }
        // 2. Partial match if needed
        for (const cand of candidateKeys) {
          const normCand = cand.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (normCand.length < 4) continue;
          for (const rk of rowKeys) {
            const normRk = rk.toLowerCase().replace(/[^a-z0-9]/g, '');
            if (normRk.includes(normCand)) {
              return row[rk];
            }
          }
        }
        return '';
      };

      const rawNik = String(getVal('NIK', 'NO INDUK', 'NO. INDUK', 'ID KARYAWAN')).trim();
      const rawNama = String(getVal('NAMA LENGKAP', 'NAMA KARYAWAN', 'NAMA')).trim();

      const totalKehadiran = Math.max(0, Math.round(parseNumber(getVal('TOTAL KEHADIRAN', 'JUMLAH KEHADIRAN', 'HADIR', 'KEHADIRAN'))));
      const totalJamLemburIstirahat = Math.max(0, parseNumber(getVal('TOTAL JAM LEMBUR ISTIRAHAT', 'LEMBUR ISTIRAHAT', 'JAM LEMBUR ISTIRAHAT')));
      
      // Careful matching for IJIN so it doesn't accidentally match IJIN LELAYU first
      const getExactIjinVal = (): any => {
        for (const rk of Object.keys(row)) {
          const clean = rk.trim().toUpperCase();
          if (clean === 'IJIN' || clean === 'IZIN' || clean === 'IJIN UMUM') {
            return row[rk];
          }
        }
        return 0;
      };

      const ijin = Math.max(0, Math.round(parseNumber(getExactIjinVal())));
      const ijinLelayu = Math.max(0, Math.round(parseNumber(getVal('IJIN LELAYU', 'IJIN LELALU', 'IZIN LELAYU', 'IZIN LELALU', 'LELAYU', 'LELALU'))));
      const ijinKepentinganKeluarga = Math.max(0, Math.round(parseNumber(getVal('IJIN KEPENTINGAN KELUARGA', 'IZIN KEPENTINGAN KELUARGA', 'KEPENTINGAN KELUARGA'))));
      const ijinSakitSuratDokter = Math.max(0, Math.round(parseNumber(getVal('IJIN SAKIT (SURAT DOKTER)', 'IJIN SAKIT (SURAT DOKTER', 'IJIN SAKIT SURAT DOKTER', 'IJIN SAKIT', 'SAKIT SURAT DOKTER', 'SAKIT'))));
      const alpha = Math.max(0, Math.round(parseNumber(getVal('ALPHA', 'ALFA', 'MANGKIR', 'TANPA KETERANGAN'))));
      const cuti = Math.max(0, Math.round(parseNumber(getVal('CUTI', 'TOTAL CUTI'))));

      const errors: string[] = [];
      const warnings: string[] = [];

      if (!rawNik && !rawNama) {
        errors.push('NIK dan Nama Lengkap kosong');
      }

      // Match employee by NIK first, or fallback to Nama Lengkap
      let employee = employees.find(e => e.nik.trim().toLowerCase() === rawNik.toLowerCase());
      if (!employee && rawNama) {
        employee = employees.find(e => e.nama.trim().toLowerCase() === rawNama.toLowerCase());
      }

      if (!employee) {
        errors.push(`Karyawan (${rawNik || rawNama}) tidak ditemukan di Master Karyawan`);
      }

      const totalScheduledDays = totalKehadiran + ijin + ijinLelayu + ijinKepentinganKeluarga + ijinSakitSuratDokter + alpha + cuti;

      if (availDates.length === 0) {
        errors.push('Rentang Tanggal Buka Buku s/d Tutup Buku tidak valid');
      } else if (totalScheduledDays > allDates.length) {
        warnings.push(`Total hari rekap (${totalScheduledDays} hr) melebihi jumlah hari kalender periode (${allDates.length} hr). Akan disesuaikan ke ${allDates.length} hari.`);
      } else if (totalScheduledDays > availDates.length) {
        warnings.push(`Total hari rekap (${totalScheduledDays} hr) melebihi hari kerja aktif (${availDates.length} hr). Hari Minggu/Libur akan turut diisi.`);
      }

      // Generate daily attendance records across the period dates
      const generatedRecords: Omit<AttendanceRecord, 'id'>[] = [];
      if (employee && allDates.length > 0) {
        // Pool of dates: prioritize workingDates first, then remaining calendar dates if needed
        const workingSet = new Set(availDates);
        const extraDates = allDates.filter(d => !workingSet.has(d));
        const datePool = [...availDates, ...extraDates];

        let dateCursor = 0;

        // Distribute totalJamLemburIstirahat across Hadir days
        // If totalJamLemburIstirahat is e.g. 5 hours over 20 days, assign 1 hour to the first 5 days (or fractional on last day)
        let remainingLemburIstirahat = totalJamLemburIstirahat;

        // 1. Generate TOTAL KEHADIRAN records
        for (let i = 0; i < totalKehadiran && dateCursor < datePool.length; i++) {
          const tgl = datePool[dateCursor++];
          const dayOfWeek = new Date(tgl).getDay();
          const isSaturday = dayOfWeek === 6 && workSchedule?.sabtuDayshift?.aktifkan;

          const jamMasuk = isSaturday ? (workSchedule?.sabtuDayshift?.jamMasuk || '08:00') : stdIn;
          const jamKeluar = isSaturday ? (workSchedule?.sabtuDayshift?.jamPulang || '13:00') : stdOut;
          const jamIstirahat = isSaturday ? '' : stdBreakStart;
          const jamKembali = isSaturday ? '' : stdBreakEnd;
          const jamKerja = isSaturday ? 5 : 8;
          const istirahat = isSaturday ? 0 : 1;

          let lemburIst = 0;
          if (remainingLemburIstirahat > 0) {
            lemburIst = remainingLemburIstirahat >= 1 ? 1 : Number(remainingLemburIstirahat.toFixed(2));
            remainingLemburIstirahat = Number((remainingLemburIstirahat - lemburIst).toFixed(2));
          }

          generatedRecords.push({
            nik: employee.nik,
            nama: employee.nama,
            timestamp: `${tgl} ${jamMasuk}:00`,
            tanggal: tgl,
            jamMasuk,
            jamKeluar,
            jamIstirahat,
            jamKembali,
            jamKerja,
            istirahat,
            totalJamKerja: Number((jamKerja + lemburIst).toFixed(2)),
            status: 'Hadir',
            lemburIstirahat: lemburIst,
            kategoriIjin: '',
            keterangan: `Auto-Generate Rekap Absensi (${periodeLabel}) - Hadir Ke-${i + 1}/${totalKehadiran}${lemburIst > 0 ? ` (+${lemburIst}j Lembur Istirahat)` : ''}`,
            jamLembur: lemburIst,
            metodePresensi: 'Manual'
          });
        }

        // If there is still remaining lemburIstirahat and at least 1 Hadir record exists, add the remainder to the first Hadir record
        if (remainingLemburIstirahat > 0 && generatedRecords.length > 0) {
          generatedRecords[0].lemburIstirahat = Number((generatedRecords[0].lemburIstirahat + remainingLemburIstirahat).toFixed(2));
          generatedRecords[0].jamLembur = Number((generatedRecords[0].jamLembur + remainingLemburIstirahat).toFixed(2));
          generatedRecords[0].totalJamKerja = Number((generatedRecords[0].jamKerja + generatedRecords[0].jamLembur).toFixed(2));
        }

        // Helper for non-Hadir status records
        const pushStatusRecords = (count: number, status: AttendanceStatus, kategoriIjin: string, labelDesc: string) => {
          for (let i = 0; i < count && dateCursor < datePool.length; i++) {
            const tgl = datePool[dateCursor++];
            generatedRecords.push({
              nik: employee!.nik,
              nama: employee!.nama,
              timestamp: `${tgl} 08:00:00`,
              tanggal: tgl,
              jamMasuk: '',
              jamKeluar: '',
              jamIstirahat: '',
              jamKembali: '',
              jamKerja: 0,
              istirahat: 0,
              totalJamKerja: 0,
              status,
              lemburIstirahat: 0,
              kategoriIjin,
              keterangan: `Auto-Generate Rekap Absensi (${periodeLabel}) - ${labelDesc} (${i + 1}/${count})`,
              jamLembur: 0,
              metodePresensi: 'Manual'
            });
          }
        };

        // 2. IJIN
        pushStatusRecords(ijin, 'Ijin', 'Ijin Umum', 'Ijin Umum');
        // 3. IJIN LELAYU / IJIN LELALU
        pushStatusRecords(ijinLelayu, 'Ijin Lelayu', 'Ijin Lelayu', 'Ijin Lelayu');
        // 4. IJIN KEPENTINGAN KELUARGA
        pushStatusRecords(ijinKepentinganKeluarga, 'Ijin Kepentingan Keluarga', 'Ijin Kepentingan Keluarga', 'Ijin Kepentingan Keluarga');
        // 5. IJIN SAKIT (SURAT DOKTER)
        pushStatusRecords(ijinSakitSuratDokter, 'Ijin Sakit (Surat Dokter)', 'Ijin Sakit (Surat Dokter)', 'Ijin Sakit (Surat Dokter)');
        // 6. ALPHA
        pushStatusRecords(alpha, 'Alpha', '', 'Alpha / Tanpa Keterangan');
        // 7. CUTI
        pushStatusRecords(cuti, 'Cuti', 'Cuti Tahunan', 'Cuti Resmi');
      }

      return {
        rowNum: idx + 2,
        nik: employee ? employee.nik : rawNik,
        nama: employee ? employee.nama : rawNama,
        jabatan: employee?.jabatan || '-',
        departemen: employee?.departemen || '-',
        totalKehadiran,
        totalJamLemburIstirahat,
        ijin,
        ijinLelayu,
        ijinKepentinganKeluarga,
        ijinSakitSuratDokter,
        alpha,
        cuti,
        isValid: errors.length === 0 && generatedRecords.length > 0,
        errors: errors.length === 0 && generatedRecords.length === 0 ? ['Total seluruh kolom kehadiran & ketidakhadiran bernilai 0'] : errors,
        warnings,
        generatedRecords
      };
    });
  }, [rawExcelData, employees, workingDatesInfo, workSchedule, selectedMonth, selectedYear]);

  if (!isOpen) return null;

  // Download Excel Template Rekap Absensi with exact requested headers (zero demo data)
  const downloadTemplateRekap = (format: 'xlsx' | 'csv') => {
    const activeEmployees = employees.filter(e => (e.statusKaryawan || 'Aktif') === 'Aktif');
    const sourceRows = activeEmployees.length > 0
      ? activeEmployees.map(emp => ({ nik: emp.nik, nama: emp.nama }))
      : [{ nik: '', nama: '' }];

    const templateData = sourceRows.map((emp) => ({
      'NIK': emp.nik,
      'NAMA LENGKAP': emp.nama,
      'TOTAL KEHADIRAN': 0,
      'TOTAL JAM LEMBUR ISTIRAHAT': 0,
      'IJIN': 0,
      'IJIN LELALU': 0,
      'IJIN KEPENTINGAN KELUARGA': 0,
      'IJIN SAKIT (surat dokter': 0,
      'ALPHA': 0,
      'CUTI': 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(templateData);
    worksheet['!cols'] = [
      { wch: 14 }, // NIK
      { wch: 26 }, // NAMA LENGKAP
      { wch: 18 }, // TOTAL KEHADIRAN
      { wch: 28 }, // TOTAL JAM LEMBUR ISTIRAHAT
      { wch: 10 }, // IJIN
      { wch: 16 }, // IJIN LELALU
      { wch: 28 }, // IJIN KEPENTINGAN KELUARGA
      { wch: 26 }, // IJIN SAKIT (surat dokter
      { wch: 10 }, // ALPHA
      { wch: 10 }, // CUTI
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Rekap Absensi');

    const monthName = MONTH_OPTIONS.find(m => m.value === selectedMonth)?.label || 'Bulan';
    if (format === 'csv') {
      XLSX.writeFile(workbook, `Template_Rekap_Absensi_${monthName}_${selectedYear}.csv`, { bookType: 'csv' });
    } else {
      XLSX.writeFile(workbook, `Template_Rekap_Absensi_${monthName}_${selectedYear}.xlsx`);
    }
  };

  // Load a specific worksheet into rawExcelData
  const loadWorksheetData = (workbook: XLSX.WorkBook, sheetName: string): number => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) {
      setRawExcelData([]);
      return 0;
    }
    const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });
    setRawExcelData(rawJson || []);
    return rawJson ? rawJson.length : 0;
  };

  // Switch active worksheet
  const handleSelectSheet = (sheetName: string) => {
    setSelectedSheet(sheetName);
    setSelectedDetailRow(null);
    setSearchPreview('');
    setStatusFilter('ALL');
    if (loadedWorkbook) {
      loadWorksheetData(loadedWorkbook, sheetName);
    }
  };

  // Parse Uploaded Excel File & Identify Worksheets
  const processFile = (file: File) => {
    setFileName(file.name);
    setIsLoading(true);
    setIsImportDone(false);
    setSelectedDetailRow(null);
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

        const rowCount = defaultSheet ? loadWorksheetData(workbook, defaultSheet) : 0;
        setIsLoading(false);
        speakText(`File rekap absensi berhasil dibaca. Ditemukan ${identifiedSheets.length} worksheet dan ${rowCount} baris data pada worksheet ${defaultSheet}.`);
      } catch (err: any) {
        console.error(err);
        alert('Gagal membaca file Excel: ' + err.message);
        setLoadedWorkbook(null);
        setSheetsInfo([]);
        setSelectedSheet('');
        setRawExcelData([]);
        setIsLoading(false);
      }
    };

    reader.onerror = () => {
      alert('Gagal membaca file dari penyimpanan!');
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
    if (file) processFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  // Submit & Generate Daily Attendance Records
  const handleGenerateAndSave = () => {
    const validRows = parsedRows.filter(r => r.isValid);
    if (validRows.length === 0) {
      alert('Tidak ada baris rekap karyawan yang valid untuk digenerate!');
      return;
    }

    const allGeneratedRecords: Omit<AttendanceRecord, 'id'>[] = [];
    let hadirCount = 0;
    let leaveCount = 0;

    validRows.forEach(row => {
      row.generatedRecords.forEach(rec => {
        allGeneratedRecords.push(rec);
        if (rec.status === 'Hadir') hadirCount++;
        else leaveCount++;
      });
    });

    bulkImportAttendance(allGeneratedRecords, overwriteDuplicates);
    if (onImportSuccess) {
      onImportSuccess(tanggalBukaBuku, tanggalTutupBuku);
    }

    setImportStats({
      totalEmployees: validRows.length,
      totalDailyRecords: allGeneratedRecords.length,
      totalHadirGenerated: hadirCount,
      totalLeaveGenerated: leaveCount
    });

    setIsImportDone(true);
    speakText(`Berhasil men-generate otomatis ${allGeneratedRecords.length} log absensi harian untuk ${validRows.length} karyawan.`);
  };

  const filteredPreviewRows = parsedRows.filter(r => {
    const matchesSearch =
      searchPreview === '' ||
      r.nik.toLowerCase().includes(searchPreview.toLowerCase()) ||
      r.nama.toLowerCase().includes(searchPreview.toLowerCase()) ||
      r.departemen.toLowerCase().includes(searchPreview.toLowerCase());

    if (statusFilter === 'VALID') return matchesSearch && r.isValid;
    if (statusFilter === 'ERROR') return matchesSearch && !r.isValid;
    return matchesSearch;
  });

  const validEmployeeCount = parsedRows.filter(r => r.isValid).length;
  const errorEmployeeCount = parsedRows.filter(r => !r.isValid).length;
  const totalGeneratedDailyLogs = parsedRows
    .filter(r => r.isValid)
    .reduce((acc, r) => acc + r.generatedRecords.length, 0);

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-3 md:p-6 animate-fade-in" id="import-rekap-absensi-modal">
      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 w-full max-w-6xl rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[94vh] transition-all">
        
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-teal-600 via-emerald-600 to-cyan-700 px-6 py-4 text-white flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="p-2.5 bg-white/20 text-white rounded-xl shadow-xs">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black uppercase tracking-wider text-white flex items-center gap-2">
                Import Rekap Absensi Excel & Auto-Generate Kehadiran Harian
              </h3>
              <p className="text-xs text-emerald-50 font-medium">
                Otomatis men-generate log kehadiran harian sesuai jumlah Total Kehadiran, Lembur Istirahat, Ijin, Alpha & Cuti pada rentang periode gaji.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-emerald-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          
          {isImportDone ? (
            /* SUCCESS SCREEN */
            <div className="py-8 px-4 text-center space-y-6 animate-fade-in">
              <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-950/60 border-2 border-emerald-500 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-lg">
                <CheckCircle2 className="w-10 h-10" />
              </div>

              <div>
                <h4 className="text-xl font-black text-slate-900 dark:text-white uppercase tracking-wide">
                  Generate Kehadiran Harian dari Rekap Berhasil!
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Periode Gaji: <strong>{MONTH_OPTIONS.find(m => m.value === selectedMonth)?.label} {selectedYear}</strong> ({formatIndonesianDate(tanggalBukaBuku)} s/d {formatIndonesianDate(tanggalTutupBuku)})
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto">
                <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-center">
                  <span className="text-[10px] font-black uppercase text-slate-400 block">Total Karyawan</span>
                  <span className="text-2xl font-black text-slate-800 dark:text-white">{importStats.totalEmployees}</span>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/40 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800 text-center">
                  <span className="text-[10px] font-black uppercase text-emerald-600 dark:text-emerald-400 block">Total Log Harian</span>
                  <span className="text-2xl font-black text-emerald-700 dark:text-emerald-300">{importStats.totalDailyRecords} Hari</span>
                </div>
                <div className="bg-teal-50 dark:bg-teal-950/40 p-4 rounded-2xl border border-teal-200 dark:border-teal-800 text-center">
                  <span className="text-[10px] font-black uppercase text-teal-600 dark:text-teal-400 block">Log Hadir</span>
                  <span className="text-2xl font-black text-teal-700 dark:text-teal-300">{importStats.totalHadirGenerated} Hari</span>
                </div>
                <div className="bg-amber-50 dark:bg-amber-950/40 p-4 rounded-2xl border border-amber-200 dark:border-amber-800 text-center">
                  <span className="text-[10px] font-black uppercase text-amber-600 dark:text-amber-400 block">Ijin / Sakit / Alpha / Cuti</span>
                  <span className="text-2xl font-black text-amber-700 dark:text-amber-300">{importStats.totalLeaveGenerated} Hari</span>
                </div>
              </div>

              <div className="pt-4 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={resetUploadState}
                  className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-white rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Upload Rekap Lain
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md transition-all cursor-pointer inline-flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Selesai & Lihat Log Harian
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* STEP 1: FORM PERIODE GAJI, TANGGAL BUKA BUKU & TANGGAL TUTUP BUKU */}
              <div className="bg-slate-50 dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700/80 pb-3">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      1. Form Konfigurasi Periode Gaji & Rentang Tanggal Generate
                    </h4>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/60 px-3 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Tersedia {workingDatesInfo.workingDates.length} Hari Kerja ({workingDatesInfo.allDates.length} Hari Kalender)</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Periode Gaji (Bulan & Tahun) */}
                  <div className="md:col-span-1">
                    <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-slate-300 mb-1.5">
                      Periode Gaji (Bulan)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={selectedMonth}
                        onChange={(e) => handlePeriodChange(Number(e.target.value), selectedYear)}
                        className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                      >
                        {MONTH_OPTIONS.map(m => (
                          <option key={m.value} value={m.value} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">
                            {m.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={selectedYear}
                        onChange={(e) => handlePeriodChange(selectedMonth, Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                      >
                        {[2024, 2025, 2026, 2027, 2028].map(yr => (
                          <option key={yr} value={yr} className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white">
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Tanggal Buka Buku (Tanggal Awal) */}
                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-slate-300 mb-1.5">
                      Tanggal Buka Buku (Awal)
                    </label>
                    <input
                      type="date"
                      value={tanggalBukaBuku}
                      onChange={(e) => setTanggalBukaBuku(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Tanggal Tutup Buku (Tanggal Akhir) */}
                  <div>
                    <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-slate-300 mb-1.5">
                      Tanggal Tutup Buku (Akhir)
                    </label>
                    <input
                      type="date"
                      value={tanggalTutupBuku}
                      onChange={(e) => setTanggalTutupBuku(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Opsi Hari Kerja */}
                  <div className="flex flex-col justify-end">
                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer hover:border-emerald-500 transition-colors">
                      <input
                        type="checkbox"
                        checked={excludeSundaysAndHolidays}
                        onChange={(e) => setExcludeSundaysAndHolidays(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
                      />
                      <div className="leading-tight">
                        <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200 block">
                          Lewati Hari Minggu & Libur
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          Isi kehadiran pada hari kerja aktif
                        </span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>

              {/* STEP 2: UPLOAD EXCEL OR PREVIEW TABLE */}
              {!loadedWorkbook ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  
                  {/* Left Column: Required Header Specification & Template Download */}
                  <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl space-y-4">
                    <h4 className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider flex items-center gap-2">
                      <HelpCircle className="w-4.5 h-4.5 text-emerald-600" />
                      Struktur Kolom Header Excel Rekap
                    </h4>

                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Pastikan file Excel memiliki kolom header rekap berikut:
                    </p>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-1.5 font-mono text-[11px]">
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-slate-800 dark:text-slate-200">1. NIK</span>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-sans font-bold">Wajib (No. Induk)</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-slate-800 dark:text-slate-200">2. NAMA LENGKAP</span>
                        <span className="text-[10px] text-slate-500 font-sans">Nama Karyawan</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">3. TOTAL KEHADIRAN</span>
                        <span className="text-[10px] text-emerald-600 font-sans font-bold">Jumlah Hari Hadir</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-teal-700 dark:text-teal-400">4. TOTAL JAM LEMBUR ISTIRAHAT</span>
                        <span className="text-[10px] text-teal-600 font-sans font-bold">Total Jam</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-amber-700 dark:text-amber-400">5. IJIN</span>
                        <span className="text-[10px] text-slate-500 font-sans">Jumlah Hari</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-purple-700 dark:text-purple-400">6. IJIN LELALU</span>
                        <span className="text-[10px] text-slate-500 font-sans">Jumlah Hari</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-blue-700 dark:text-blue-400">7. IJIN KEPENTINGAN KELUARGA</span>
                        <span className="text-[10px] text-slate-500 font-sans">Jumlah Hari</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-cyan-700 dark:text-cyan-400">8. IJIN SAKIT (surat dokter</span>
                        <span className="text-[10px] text-slate-500 font-sans">Jumlah Hari</span>
                      </div>
                      <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-rose-700 dark:text-rose-400">9. ALPHA</span>
                        <span className="text-[10px] text-slate-500 font-sans">Jumlah Hari</span>
                      </div>
                      <div className="flex items-center justify-between py-1">
                        <span className="font-bold text-indigo-700 dark:text-indigo-400">10. CUTI</span>
                        <span className="text-[10px] text-slate-500 font-sans">Jumlah Hari</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block mb-2 uppercase">
                        Unduh Template Rekap Absensi Siap Pakai:
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => downloadTemplateRekap('xlsx')}
                          className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-xs"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Template Rekap (.xlsx)
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadTemplateRekap('csv')}
                          className="py-2.5 px-3 bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          .CSV
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Drag & Drop File Zone */}
                  <div className="lg:col-span-7 flex flex-col justify-center">
                    <div
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className={`h-full min-h-[340px] border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-8 text-center cursor-pointer transition-all ${
                        isDragging
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-500/5'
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
                          <RefreshCw className="w-12 h-12 text-emerald-600 animate-spin mx-auto" />
                          <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                            Memproses & Menghitung Distribusi Kehadiran Harian...
                          </h4>
                          <p className="text-xs text-slate-400">Harap tunggu sebentar</p>
                        </div>
                      ) : (
                        <div className="space-y-4 max-w-md">
                          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto shadow-md">
                            <Upload className="w-8 h-8" />
                          </div>
                          <div>
                            <h4 className="text-base font-black text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                              2. Upload File Excel Rekap Absensi
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                              Tarik & lepaskan file Excel rekap absensi di sini, atau klik untuk memilih file dari komputer. Sistem otomatis men-generate kehadiran harian dari tanggal <strong>{tanggalBukaBuku}</strong> s/d <strong>{tanggalTutupBuku}</strong>.
                            </p>
                          </div>
                          <div className="inline-flex items-center gap-2 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-1.5 rounded-full">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Mendukung .xlsx, .xls, dan .csv</span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* PREVIEW REKAP & GENERATED DAILY LOGS */
                <div className="space-y-4 animate-fade-in">

                  {/* Worksheet Identification & Selector */}
                  <ExcelWorksheetSelector
                    fileName={fileName}
                    sheets={sheetsInfo}
                    selectedSheet={selectedSheet}
                    onSelectSheet={handleSelectSheet}
                    accentColor="teal"
                    onResetFile={resetUploadState}
                  />
                  
                  {/* Top Summary Filter Bar */}
                  <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-slate-50 dark:bg-slate-900/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setStatusFilter('ALL')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          statusFilter === 'ALL'
                            ? 'bg-slate-800 text-white dark:bg-slate-700'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        Semua Karyawan ({parsedRows.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('VALID')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          statusFilter === 'VALID'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Siap Generate ({validEmployeeCount} Karyawan → {totalGeneratedDailyLogs} Log Harian)
                      </button>
                      {errorEmployeeCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setStatusFilter('ERROR')}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                            statusFilter === 'ERROR'
                              ? 'bg-rose-600 text-white'
                              : 'bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50'
                          }`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Tidak Valid ({errorEmployeeCount})
                        </button>
                      )}
                    </div>

                    <div className="relative w-full md:w-64">
                      <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Cari NIK atau nama karyawan..."
                        value={searchPreview}
                        onChange={(e) => setSearchPreview(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 pl-9 pr-4 py-1.5 rounded-xl text-xs focus:outline-none focus:border-emerald-500 text-slate-800 dark:text-slate-200"
                      />
                    </div>
                  </div>

                  {/* Preview Table matching exact Excel Rekap columns */}
                  <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs bg-white dark:bg-slate-900">
                    <div className="overflow-x-auto max-h-[340px]">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[10px] font-black border-b border-slate-200 dark:border-slate-700">
                            <th className="px-3 py-3 text-center">NIK</th>
                            <th className="px-3 py-3">NAMA LENGKAP</th>
                            <th className="px-3 py-3 text-center bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300">TOTAL KEHADIRAN</th>
                            <th className="px-3 py-3 text-center">TOTAL JAM LEMBUR ISTIRAHAT</th>
                            <th className="px-3 py-3 text-center">IJIN</th>
                            <th className="px-3 py-3 text-center">IJIN LELALU</th>
                            <th className="px-3 py-3 text-center">IJIN KEPENTINGAN KELUARGA</th>
                            <th className="px-3 py-3 text-center">IJIN SAKIT (Surat Dokter)</th>
                            <th className="px-3 py-3 text-center">ALPHA</th>
                            <th className="px-3 py-3 text-center">CUTI</th>
                            <th className="px-3 py-3 text-center">HASIL GENERATE HARIAN</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                          {filteredPreviewRows.length === 0 ? (
                            <tr>
                              <td colSpan={11} className="text-center py-10 text-slate-400 font-semibold italic">
                                {parsedRows.length === 0
                                  ? 'Tidak ada baris data pada worksheet yang dipilih. Silakan pilih worksheet lain di atas.'
                                  : 'Tidak ada data yang sesuai filter pencarian.'}
                              </td>
                            </tr>
                          ) : (
                          filteredPreviewRows.map((row) => (
                            <tr key={row.rowNum} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                              <td className="px-3 py-3 font-mono font-bold text-slate-700 dark:text-slate-300 text-center">
                                {row.nik || '-'}
                              </td>
                              <td className="px-3 py-3">
                                <div className="font-bold text-slate-900 dark:text-white">{row.nama || 'Tidak Dikenal'}</div>
                                <div className="text-[10px] text-slate-400">{row.jabatan}</div>
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50/30 dark:bg-emerald-950/20">
                                {row.totalKehadiran} Hr
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-bold text-teal-600 dark:text-teal-400">
                                {row.totalJamLemburIstirahat > 0 ? `${row.totalJamLemburIstirahat} Jam` : '0'}
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-bold text-amber-600 dark:text-amber-400">
                                {row.ijin}
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-bold text-purple-600 dark:text-purple-400">
                                {row.ijinLelayu}
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-bold text-blue-600 dark:text-blue-400">
                                {row.ijinKepentinganKeluarga}
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-bold text-cyan-600 dark:text-cyan-400">
                                {row.ijinSakitSuratDokter}
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-bold text-rose-600 dark:text-rose-400">
                                {row.alpha}
                              </td>
                              <td className="px-3 py-3 text-center font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                {row.cuti}
                              </td>
                              <td className="px-3 py-3">
                                {row.isValid ? (
                                  <div className="flex flex-col items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedDetailRow(selectedDetailRow?.rowNum === row.rowNum ? null : row)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-300 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>{row.generatedRecords.length} Log Tanggal (Lihat)</span>
                                    </button>
                                    {row.warnings.map((w, i) => (
                                      <span key={i} className="text-[9px] text-amber-600 dark:text-amber-400 text-center leading-tight">
                                        ⚠️ {w}
                                      </span>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="space-y-0.5">
                                    {row.errors.map((err, i) => (
                                      <div key={i} className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold text-[10px]">
                                        <XCircle className="w-3.5 h-3.5 shrink-0" />
                                        <span>{err}</span>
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

                  {/* Optional Expandable Daily Schedule Preview for a clicked employee */}
                  {selectedDetailRow && (
                    <div className="bg-emerald-50/50 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-4 space-y-3 animate-fade-in">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Info className="w-4 h-4 text-emerald-600" />
                          <h5 className="text-xs font-black uppercase text-slate-800 dark:text-white">
                            Rincian Tanggal Kehadiran Harian Ter-Generate: {selectedDetailRow.nama} ({selectedDetailRow.nik})
                          </h5>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedDetailRow(null)}
                          className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        >
                          Tutup Rincian ✕
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2 max-h-44 overflow-y-auto p-1">
                        {selectedDetailRow.generatedRecords.map((rec, idx) => (
                          <div
                            key={idx}
                            className={`p-2 rounded-xl border text-[10px] font-mono flex flex-col justify-between ${
                              rec.status === 'Hadir'
                                ? 'bg-white dark:bg-slate-800 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                                : rec.status === 'Alpha'
                                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            <span className="font-bold text-slate-700 dark:text-slate-200">{rec.tanggal}</span>
                            <span className="font-black uppercase mt-0.5">{rec.status}</span>
                            {rec.jamMasuk && (
                              <span className="text-[9px] text-slate-500">{rec.jamMasuk}-{rec.jamKeluar}</span>
                            )}
                            {rec.lemburIstirahat > 0 && (
                              <span className="text-[9px] text-teal-600 dark:text-teal-400 font-bold">+{rec.lemburIstirahat}j L.Ist</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bottom Overwrite & Execute Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overwriteDuplicates}
                        onChange={(e) => setOverwriteDuplicates(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500 mt-0.5 cursor-pointer"
                      />
                      <span className="text-xs text-slate-700 dark:text-slate-300">
                        <strong className="font-bold text-slate-900 dark:text-white block">
                          Timpa (Overwrite) log absensi harian pada tanggal yang sama
                        </strong>
                        Menggantikan data kehadiran lama pada periode {tanggalBukaBuku} s/d {tanggalTutupBuku} dengan hasil generate rekap ini.
                      </span>
                    </label>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={resetUploadState}
                        className="px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Ganti File Excel
                      </button>
                      <button
                        type="button"
                        onClick={handleGenerateAndSave}
                        disabled={validEmployeeCount === 0}
                        className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer inline-flex items-center gap-2"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>Generate {totalGeneratedDailyLogs} Kehadiran Harian</span>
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
        <div className="bg-slate-50 dark:bg-slate-900 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Periode Aktif: <strong>{MONTH_OPTIONS.find(m => m.value === selectedMonth)?.label} {selectedYear}</strong> ({tanggalBukaBuku} s/d {tanggalTutupBuku})
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-200/80 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-black uppercase tracking-wider transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>

      </div>
    </div>
  );
}
