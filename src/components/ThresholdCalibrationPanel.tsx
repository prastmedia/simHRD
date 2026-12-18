import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Employee } from '../types';
import { biometricEngine } from '../lib/biometric/biometricEngine';
import {
  BIOMETRIC_THRESHOLDS,
  THRESHOLD_CALIBRATION_NOTICE,
} from '../lib/biometric/constants';
import { BIOMETRIC_PAD_DISCLOSURE } from '../lib/biometric/livenessDetector';
import {
  buildCalibrationEntriesFromEmployees,
  CalibrationDeviceType,
  CalibrationLightingCondition,
  CalibrationReport,
  CalibrationSampleEntry,
  evaluateCalibrationDataset,
  formatCalibrationMarkdownReport,
} from '../lib/biometric/thresholdCalibration';

interface ThresholdCalibrationPanelProps {
  employees: Employee[];
  isEngineReady: boolean;
  engineError: string | null;
}

const DEVICES: CalibrationDeviceType[] = [
  'Android',
  'iPhone',
  'Laptop',
  'Desktop',
  'Tablet',
];

const LIGHTINGS: CalibrationLightingCondition[] = [
  'Terang Merata',
  'Redup / Indoor',
  'Backlight',
  'Outdoor',
];

export const ThresholdCalibrationPanel: React.FC<ThresholdCalibrationPanelProps> = ({
  employees,
  isEngineReady,
  engineError,
}) => {
  const [samples, setSamples] = useState<CalibrationSampleEntry[]>([]);
  const [consentConfirmed, setConsentConfirmed] = useState<boolean>(false);
  const [selectedNik, setSelectedNik] = useState<string>(() => employees[0]?.nik || '');
  const [deviceType, setDeviceType] = useState<CalibrationDeviceType>('Android');
  const [lightingCondition, setLightingCondition] =
    useState<CalibrationLightingCondition>('Terang Merata');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [report, setReport] = useState<CalibrationReport | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedEmp = useMemo(
    () => employees.find((e) => e.nik === selectedNik) || employees[0],
    [employees, selectedNik]
  );

  const handleLoadFromEnrolledEmployees = () => {
    setExtractError(null);
    if (!consentConfirmed) {
      setExtractError(
        'Centang konfirmasi izin subjek karyawan terlebih dahulu sebelum memasukkan sampel ke dataset kalibrasi.'
      );
      return;
    }
    const loaded = buildCalibrationEntriesFromEmployees(
      employees,
      true,
      deviceType,
      lightingCondition
    );
    if (loaded.length === 0) {
      setExtractError(
        'Belum ada karyawan dengan template SFace 128-D aktif yang memiliki metadata valid.'
      );
      return;
    }
    setSamples((prev) => {
      const existingIds = new Set(prev.map((p) => p.id));
      const merged = [...prev];
      for (const item of loaded) {
        if (!existingIds.has(item.id)) merged.push(item);
      }
      return merged;
    });
  };

  const handleUploadCalibrationPhotos = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setExtractError(null);

    if (!consentConfirmed) {
      setExtractError(
        'Centang konfirmasi izin karyawan terlebih dahulu sebelum mengekstrak foto dataset.'
      );
      e.target.value = '';
      return;
    }
    if (!selectedEmp) {
      setExtractError('Pilih karyawan / subjek NIK terlebih dahulu.');
      e.target.value = '';
      return;
    }
    if (!isEngineReady) {
      setExtractError(
        engineError || 'Engine SFace ONNX belum siap untuk mengekstrak foto dataset.'
      );
      e.target.value = '';
      return;
    }

    setIsExtracting(true);
    try {
      const added: CalibrationSampleEntry[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error(`Gagal membaca ${file.name}`));
          reader.readAsDataURL(file);
        });

        const res = await biometricEngine.extractEmbeddingFromImageUrl(
          dataUrl,
          'verify'
        );
        if (!res.success || !res.embedding) {
          setExtractError(
            `${file.name}: ${res.error || 'Wajah tidak memenuhi kualitas ekstraksi SFace.'}`
          );
          continue;
        }
        added.push({
          id: `cal-${selectedEmp.nik}-${Date.now()}-${i}`,
          subjectNik: selectedEmp.nik,
          subjectName: selectedEmp.nama,
          deviceType,
          lightingCondition,
          consentConfirmed: true,
          embedding: Array.from(res.embedding),
          qualityScore: res.quality.score,
          capturedAt: new Date().toISOString(),
        });
      }
      if (added.length > 0) {
        setSamples((prev) => [...prev, ...added]);
      }
    } catch (err: any) {
      setExtractError(err?.message || 'Gagal mengekstrak foto kalibrasi.');
    } finally {
      setIsExtracting(false);
      e.target.value = '';
    }
  };

  const handleRunCalibration = () => {
    setExtractError(null);
    if (samples.length < 2) {
      setExtractError('Minimal 2 sampel berizin diperlukan untuk menghitung pasangan genuine/impostor.');
      return;
    }
    const result = evaluateCalibrationDataset(samples);
    setReport(result);
  };

  const handleDownloadMarkdown = () => {
    if (!report) return;
    const md = formatCalibrationMarkdownReport(report);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalibrasi-threshold-sface-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalibrasi-threshold-sface-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Build SVG path for ROC curve (x = FAR 0..1, y = 1 - TAR)
  const rocPath = useMemo(() => {
    if (!report || report.rocCurve.length === 0) return '';
    const sorted = [...report.rocCurve].sort((a, b) => a.far - b.far);
    return sorted
      .map((pt, idx) => {
        const x = 32 + pt.far * 240;
        const y = 212 - pt.tar * 180;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [report]);

  const farPath = useMemo(() => {
    if (!report || report.rocCurve.length === 0) return '';
    return report.rocCurve
      .map((pt, idx) => {
        const normX = (pt.threshold - 0.1) / 0.8;
        const x = 32 + normX * 240;
        const y = 212 - pt.far * 180;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [report]);

  const frrPath = useMemo(() => {
    if (!report || report.rocCurve.length === 0) return '';
    return report.rocCurve
      .map((pt, idx) => {
        const normX = (pt.threshold - 0.1) / 0.8;
        const x = 32 + normX * 240;
        const y = 212 - pt.frr * 180;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [report]);

  return (
    <div className="space-y-6">
      {/* Honest Disclosure Banner */}
      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-2xl p-4 space-y-2">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-900 dark:text-amber-200">
            <p className="font-black uppercase tracking-wider text-[11px]">
              Pengungkapan Baseline Threshold &amp; Batasan PAD
            </p>
            <p>{THRESHOLD_CALIBRATION_NOTICE}</p>
            <p className="text-[11px] opacity-90">
              • <strong>Passive PAD:</strong> {BIOMETRIC_PAD_DISCLOSURE.passiveLimitation}
            </p>
            <p className="text-[11px] opacity-90">
              • <strong>Active Liveness:</strong> {BIOMETRIC_PAD_DISCLOSURE.activeLimitation}
            </p>
          </div>
        </div>
      </div>

      {/* Dataset Builder Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-sky-500" />
            1. Kumpulkan Sampel Kalibrasi Berizin
          </h3>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={consentConfirmed}
              onChange={(e) => setConsentConfirmed(e.target.checked)}
              className="mt-0.5 rounded border-slate-400"
            />
            <span className="text-[11px] text-slate-700 dark:text-slate-300 font-medium leading-snug">
              Saya menyatakan seluruh foto &amp; sampel karyawan pada sesi kalibrasi ini telah memiliki izin tertulis internal perusahaan untuk pengujian akurasi (FAR / FRR / EER).
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Subjek Karyawan (NIK)
              </label>
              <select
                value={selectedNik}
                onChange={(e) => setSelectedNik(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                {employees.map((e) => (
                  <option key={e.id || e.nik} value={e.nik}>
                    [{e.nik}] {e.nama}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Perangkat Uji
              </label>
              <select
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value as CalibrationDeviceType)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                {DEVICES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                Kondisi Pencahayaan
              </label>
              <select
                value={lightingCondition}
                onChange={(e) =>
                  setLightingCondition(e.target.value as CalibrationLightingCondition)
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold"
              >
                {LIGHTINGS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleUploadCalibrationPhotos}
          />

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              disabled={!consentConfirmed || isExtracting || !isEngineReady}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 py-2.5 px-3 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {isExtracting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Mengekstrak...
                </>
              ) : (
                <>
                  <Upload className="w-3.5 h-3.5" />
                  Unggah Foto Uji
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!consentConfirmed}
              onClick={handleLoadFromEnrolledEmployees}
              className="flex-1 py-2.5 px-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Muat Sampel SFace DB
            </button>
          </div>

          {extractError && (
            <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
              {extractError}
            </p>
          )}

          {/* Sample List */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                Dataset Aktif: {samples.length} sampel
              </span>
              {samples.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSamples([]);
                    setReport(null);
                  }}
                  className="text-[10px] font-bold text-rose-500 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Kosongkan
                </button>
              )}
            </div>

            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl">
              {samples.length === 0 ? (
                <p className="p-4 text-center text-[11px] text-slate-400">
                  Belum ada sampel kalibrasi dimuat.
                </p>
              ) : (
                samples.map((s) => (
                  <div
                    key={s.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-200 truncate">
                        [{s.subjectNik}] {s.subjectName}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {s.deviceType} • {s.lightingCondition}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSamples((prev) => prev.filter((item) => item.id !== s.id))
                      }
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              disabled={samples.length < 2}
              onClick={handleRunCalibration}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              Hitung FAR, FRR, EER &amp; Plot Kurva ROC
            </button>
          </div>
        </div>

        {/* Results & ROC Chart Column */}
        <div className="xl:col-span-7 space-y-4">
          {!report ? (
            <div className="bg-white dark:bg-slate-900/60 p-8 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
              <ShieldCheck className="w-10 h-10 text-sky-500 mx-auto" />
              <h4 className="text-sm font-black uppercase text-slate-800 dark:text-white">
                Hasil Kalibrasi Threshold Perusahaan
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Tambahkan foto/sampel uji berizin dari beberapa perangkat (Android, iPhone, Laptop) &amp; kondisi pencahayaan, lalu klik tombol Hitung untuk mengevaluasi FAR, FRR, EER, dan Kurva ROC sebelum mengubah ambang produksi.
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                    Evaluasi ROC &amp; Operating Threshold ({report.modelVersion})
                  </h4>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {report.uniqueSubjects} Subjek • {report.genuinePairsCount} Pasangan Genuine • {report.impostorPairsCount} Pasangan Impostor
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Laporan .MD
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Data .JSON
                  </button>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                  <span className="text-[9px] font-bold uppercase text-slate-400 block">
                    Equal Error Rate (EER)
                  </span>
                  <span className="text-lg font-black font-mono text-sky-600 dark:text-sky-400">
                    {(report.eer * 100).toFixed(2)}%
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    pada T = {report.eerThreshold.toFixed(2)}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                  <span className="text-[9px] font-bold uppercase text-slate-400 block">
                    ROC AUC
                  </span>
                  <span className="text-lg font-black font-mono text-emerald-600 dark:text-emerald-400">
                    {report.aucApprox.toFixed(4)}
                  </span>
                  <span className="text-[10px] text-slate-500 block">
                    (semakin mendekati 1.0)
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                  <span className="text-[9px] font-bold uppercase text-slate-400 block">
                    Baseline 1:1 ({BIOMETRIC_THRESHOLDS.verify1To1})
                  </span>
                  <span className="text-xs font-black font-mono text-slate-800 dark:text-slate-100 block mt-1">
                    FAR {(report.baselineVerify1To1Metrics.far * 100).toFixed(2)}%
                  </span>
                  <span className="text-xs font-bold font-mono text-slate-600 dark:text-slate-400 block">
                    FRR {(report.baselineVerify1To1Metrics.frr * 100).toFixed(2)}%
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                  <span className="text-[9px] font-bold uppercase text-slate-400 block">
                    Baseline 1:N ({BIOMETRIC_THRESHOLDS.identify1ToN})
                  </span>
                  <span className="text-xs font-black font-mono text-slate-800 dark:text-slate-100 block mt-1">
                    FAR {(report.baselineIdentify1ToNMetrics.far * 100).toFixed(2)}%
                  </span>
                  <span className="text-xs font-bold font-mono text-slate-600 dark:text-slate-400 block">
                    FRR {(report.baselineIdentify1ToNMetrics.frr * 100).toFixed(2)}%
                  </span>
                </div>
              </div>

              {/* Adequacy Warnings */}
              {report.adequacyWarnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-[11px] text-amber-800 dark:text-amber-300 space-y-1">
                  <p className="font-black uppercase text-[10px]">Peringatan Kecukupan Sampel:</p>
                  {report.adequacyWarnings.map((w, idx) => (
                    <p key={idx}>• {w}</p>
                  ))}
                </div>
              )}

              {/* SVG Curves: ROC + FAR/FRR vs Threshold */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                  <p className="text-[10px] font-black uppercase text-slate-600 dark:text-slate-300 mb-2">
                    Kurva ROC (FAR vs TAR)
                  </p>
                  <svg viewBox="0 0 300 240" className="w-full h-auto">
                    <line x1="32" y1="32" x2="32" y2="212" stroke="#64748b" strokeWidth="1" />
                    <line x1="32" y1="212" x2="272" y2="212" stroke="#64748b" strokeWidth="1" />
                    <line x1="32" y1="212" x2="272" y2="32" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth="1" />
                    {rocPath && <path d={rocPath} fill="none" stroke="#0ea5e9" strokeWidth="2.5" />}
                    <text x="150" y="232" fontSize="9" textAnchor="middle" fill="#64748b">
                      False Acceptance Rate (FAR)
                    </text>
                    <text x="12" y="120" fontSize="9" textAnchor="middle" transform="rotate(-90 12 120)" fill="#64748b">
                      True Acceptance Rate (TAR)
                    </text>
                  </svg>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
                  <p className="text-[10px] font-black uppercase text-slate-600 dark:text-slate-300 mb-2">
                    Kurva FAR (Merah) vs FRR (Biru) pada Threshold 0.10–0.90
                  </p>
                  <svg viewBox="0 0 300 240" className="w-full h-auto">
                    <line x1="32" y1="32" x2="32" y2="212" stroke="#64748b" strokeWidth="1" />
                    <line x1="32" y1="212" x2="272" y2="212" stroke="#64748b" strokeWidth="1" />
                    {farPath && <path d={farPath} fill="none" stroke="#ef4444" strokeWidth="2" />}
                    {frrPath && <path d={frrPath} fill="none" stroke="#3b82f6" strokeWidth="2" />}
                    <text x="150" y="232" fontSize="9" textAnchor="middle" fill="#64748b">
                      Cosine Threshold (0.10 → 0.90)
                    </text>
                    <text x="12" y="120" fontSize="9" textAnchor="middle" transform="rotate(-90 12 120)" fill="#64748b">
                      Error Rate (0 → 1)
                    </text>
                  </svg>
                </div>
              </div>

              {/* Device & Lighting Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px]">
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 font-black uppercase text-[10px]">
                    Breakdown Perangkat
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.deviceBreakdown.map((d) => (
                      <div key={d.deviceType} className="px-3 py-2 flex justify-between">
                        <span className="font-bold">{d.deviceType} ({d.sampleCount} smp)</span>
                        <span className="font-mono text-slate-500">
                          Sim={d.meanGenuineSim.toFixed(3)} • FRR={(d.baseline1To1Frr * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3 py-2 bg-slate-100 dark:bg-slate-800 font-black uppercase text-[10px]">
                    Breakdown Pencahayaan
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {report.lightingBreakdown.map((l) => (
                      <div key={l.lightingCondition} className="px-3 py-2 flex justify-between">
                        <span className="font-bold">{l.lightingCondition} ({l.sampleCount} smp)</span>
                        <span className="font-mono text-slate-500">
                          Sim={l.meanGenuineSim.toFixed(3)} • FRR={(l.baseline1To1Frr * 100).toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-[11px] text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>
                  Rekomendasi lokal (hanya referensi, tidak otomatis mengubah kode produksi):{' '}
                  <strong>1:1 = {report.recommendedVerifyThreshold.toFixed(2)}</strong> •{' '}
                  <strong>1:N = {report.recommendedIdentifyThreshold.toFixed(2)}</strong>. Dokumentasikan laporan ini sebelum penetapan ambang produksi.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
