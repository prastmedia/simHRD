import React from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Table2,
  RefreshCw
} from 'lucide-react';

export interface WorksheetInfo {
  name: string;
  rowCount: number;
  colCount: number;
  headers: string[];
  isEmpty: boolean;
}

/**
 * Mengidentifikasi seluruh worksheet dalam file Excel (.xlsx/.xls/.csv),
 * menghitung jumlah baris data non-kosong dan mendeteksi nama kolom header.
 */
export function inspectWorkbookSheets(workbook: XLSX.WorkBook): WorksheetInfo[] {
  return workbook.SheetNames.map((name) => {
    const ws = workbook.Sheets[name];
    if (!ws) {
      return {
        name,
        rowCount: 0,
        colCount: 0,
        headers: [],
        isEmpty: true,
      };
    }

    const rawJson = XLSX.utils.sheet_to_json<Record<string, any>>(ws, { defval: '' });
    const nonEmptyRows = rawJson.filter((row) =>
      Object.values(row).some((v) => v !== null && v !== undefined && String(v).trim() !== '')
    );

    let headers: string[] = [];
    if (rawJson.length > 0) {
      headers = Object.keys(rawJson[0])
        .map((k) => k.trim())
        .filter((k) => k !== '' && !k.startsWith('__EMPTY'));
      if (headers.length === 0) {
        headers = Object.keys(rawJson[0]).map((k) => k.trim()).filter(Boolean);
      }
    } else {
      const aoa = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
      if (aoa.length > 0 && Array.isArray(aoa[0])) {
        headers = aoa[0].map((v) => String(v ?? '').trim()).filter(Boolean);
      }
    }

    return {
      name,
      rowCount: nonEmptyRows.length,
      colCount: headers.length,
      headers,
      isEmpty: nonEmptyRows.length === 0,
    };
  });
}

/**
 * Memilih worksheet default terbaik: worksheet pertama yang memiliki data,
 * atau worksheet pertama jika semua kosong.
 */
export function getDefaultWorksheetName(sheets: WorksheetInfo[]): string {
  const firstNonEmpty = sheets.find((s) => !s.isEmpty);
  return firstNonEmpty ? firstNonEmpty.name : (sheets[0]?.name || '');
}

interface ExcelWorksheetSelectorProps {
  fileName: string;
  sheets: WorksheetInfo[];
  selectedSheet: string;
  onSelectSheet: (sheetName: string) => void;
  accentColor?: 'emerald' | 'purple' | 'teal';
  onResetFile?: () => void;
}

const ACCENT_STYLES = {
  emerald: {
    container: 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70',
    iconBg: 'bg-emerald-600 text-white',
    badge: 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700',
    activeTab: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    inactiveTab: 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-600',
    selectFocus: 'focus:border-emerald-500 focus:ring-emerald-500/20',
    headerChip: 'bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/60',
  },
  purple: {
    container: 'bg-purple-50/60 dark:bg-purple-950/20 border-purple-200 dark:border-purple-800/70',
    iconBg: 'bg-purple-600 text-white',
    badge: 'bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-700',
    activeTab: 'bg-purple-600 text-white border-purple-600 shadow-sm',
    inactiveTab: 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-purple-400 dark:hover:border-purple-600',
    selectFocus: 'focus:border-purple-500 focus:ring-purple-500/20',
    headerChip: 'bg-purple-100/80 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/60',
  },
  teal: {
    container: 'bg-teal-50/60 dark:bg-teal-950/20 border-teal-200 dark:border-teal-800/70',
    iconBg: 'bg-teal-600 text-white',
    badge: 'bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-700',
    activeTab: 'bg-teal-600 text-white border-teal-600 shadow-sm',
    inactiveTab: 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-400 dark:hover:border-teal-600',
    selectFocus: 'focus:border-teal-500 focus:ring-teal-500/20',
    headerChip: 'bg-teal-100/80 dark:bg-teal-900/40 text-teal-800 dark:text-teal-300 border-teal-200/80 dark:border-teal-800/60',
  },
};

export default function ExcelWorksheetSelector({
  fileName,
  sheets,
  selectedSheet,
  onSelectSheet,
  accentColor = 'emerald',
  onResetFile,
}: ExcelWorksheetSelectorProps) {
  if (sheets.length === 0) return null;

  const styles = ACCENT_STYLES[accentColor];
  const activeInfo = sheets.find((s) => s.name === selectedSheet) || sheets[0];
  const nonEmptyCount = sheets.filter((s) => !s.isEmpty).length;

  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${styles.container}`}>
      {/* Header row: Identification summary + Dropdown selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className={`p-2 rounded-xl shrink-0 shadow-xs ${styles.iconBg}`}>
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                Identifikasi & Pilih Worksheet Excel
              </h4>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${styles.badge}`}>
                <FileSpreadsheet className="w-3 h-3" />
                {sheets.length} Worksheet ({nonEmptyCount} berisi data)
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate" title={fileName}>
              File: <strong className="text-slate-800 dark:text-slate-200">{fileName}</strong> — Pilih worksheet yang ingin dibaca dan diimpor.
            </p>
          </div>
        </div>

        {/* Dropdown selector + optional reset */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor={`ws-select-${accentColor}`}
              className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 whitespace-nowrap"
            >
              Worksheet:
            </label>
            <select
              id={`ws-select-${accentColor}`}
              value={selectedSheet}
              onChange={(e) => onSelectSheet(e.target.value)}
              className={`bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 cursor-pointer max-w-[220px] ${styles.selectFocus}`}
            >
              {sheets.map((sheet, idx) => (
                <option
                  key={sheet.name}
                  value={sheet.name}
                  className="bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {idx + 1}. {sheet.name} ({sheet.isEmpty ? 'Kosong' : `${sheet.rowCount} baris`})
                </option>
              ))}
            </select>
          </div>

          {onResetFile && (
            <button
              type="button"
              onClick={onResetFile}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
              title="Ganti File Excel"
            >
              <RefreshCw className="w-3 h-3" />
              Ganti File
            </button>
          )}
        </div>
      </div>

      {/* Interactive worksheet tabs */}
      <div className="flex flex-wrap gap-2">
        {sheets.map((sheet, idx) => {
          const isActive = sheet.name === selectedSheet;
          return (
            <button
              key={sheet.name}
              type="button"
              onClick={() => onSelectSheet(sheet.name)}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                isActive ? styles.activeTab : styles.inactiveTab
              }`}
            >
              {isActive ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <span className="text-[10px] font-mono opacity-60">{idx + 1}.</span>
              )}
              <span className="max-w-[180px] truncate" title={sheet.name}>
                {sheet.name}
              </span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : sheet.isEmpty
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                      : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {sheet.isEmpty ? 'Kosong' : `${sheet.rowCount} brs`}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active sheet identification details / empty warning */}
      {activeInfo && activeInfo.isEmpty ? (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Worksheet "{activeInfo.name}" kosong atau tidak memiliki baris data.</span>{' '}
            {nonEmptyCount > 0
              ? 'Silakan pilih worksheet lain di atas yang memiliki data.'
              : 'Seluruh worksheet dalam file ini tidak berisi baris data. Silakan periksa file Excel Anda atau ganti file lain.'}
          </div>
        </div>
      ) : activeInfo ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px]">
          <span className="inline-flex items-center gap-1 font-bold text-slate-600 dark:text-slate-300 mr-1">
            <Table2 className="w-3.5 h-3.5" />
            Kolom terdeteksi ({activeInfo.colCount}):
          </span>
          {activeInfo.headers.slice(0, 8).map((header, i) => (
            <span
              key={`${header}-${i}`}
              className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold border ${styles.headerChip}`}
            >
              {header}
            </span>
          ))}
          {activeInfo.headers.length > 8 && (
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 px-1">
              +{activeInfo.headers.length - 8} kolom lainnya
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}
