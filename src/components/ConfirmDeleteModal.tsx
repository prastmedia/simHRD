import React, { useState, useEffect } from 'react';
import { AlertTriangle, Trash2, X, Lock, CheckCircle2 } from 'lucide-react';

export interface ConfirmDeleteOptions {
  title?: string;
  message?: string;
  itemName?: string;
  expectedCode?: string; // Default is 'hapus'
  confirmButtonText?: string;
  onConfirm: () => void | Promise<void>;
  dangerDetails?: string[];
}

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  options: ConfirmDeleteOptions | null;
  onClose: () => void;
}

export default function ConfirmDeleteModal({
  isOpen,
  options,
  onClose
}: ConfirmDeleteModalProps) {
  const [inputCode, setInputCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const expectedCode = (options?.expectedCode || 'hapus').trim().toLowerCase();
  const isMatch = inputCode.trim().toLowerCase() === expectedCode;

  useEffect(() => {
    if (isOpen) {
      setInputCode('');
      setIsSubmitting(false);
    }
  }, [isOpen, options]);

  if (!isOpen || !options) return null;

  const handleConfirm = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isMatch || isSubmitting) return;

    try {
      setIsSubmitting(true);
      await options.onConfirm();
      onClose();
    } catch (err) {
      console.error('Error during confirmed deletion:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-9999 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      id="confirm-delete-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div 
        className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Header with Danger Accent */}
        <div className="p-5 bg-gradient-to-r from-rose-500/10 via-rose-500/5 to-transparent border-b border-rose-100 dark:border-rose-900/40 flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white uppercase tracking-tight">
                {options.title || 'Konfirmasi Hapus Data'}
              </h3>
              <p className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider mt-0.5">
                Tindakan Permanen & Tidak Dapat Dibatalkan
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleConfirm} className="p-6 space-y-4">
          
          {/* Main message */}
          <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
            {options.message || 'Apakah Anda yakin ingin menghapus data ini? Data yang telah dihapus akan hilang dari sistem secara permanen.'}
          </p>

          {/* Highlighted item details */}
          {options.itemName && (
            <div className="p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-2xl text-xs space-y-1">
              <span className="text-[10px] font-black uppercase text-slate-400 block tracking-wider">
                Target Data yang Dihapus:
              </span>
              <div className="font-bold text-slate-900 dark:text-white font-mono break-words">
                {options.itemName}
              </div>
            </div>
          )}

          {options.dangerDetails && options.dangerDetails.length > 0 && (
            <ul className="p-3 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40 rounded-2xl text-[11px] text-rose-700 dark:text-rose-300 space-y-1 list-disc list-inside">
              {options.dangerDetails.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          )}

          {/* Verification Code Input */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label 
                htmlFor="input-delete-code" 
                className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5 text-rose-500" />
                <span>Ketik kode konfirmasi di bawah:</span>
              </label>
              <span className="font-mono font-black text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-lg border border-rose-200 dark:border-rose-800 text-xs select-all">
                {expectedCode}
              </span>
            </div>

            <div className="relative">
              <input
                id="input-delete-code"
                type="text"
                autoFocus
                disabled={isSubmitting}
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder={`Ketik "${expectedCode}" untuk konfirmasi...`}
                className={`w-full px-4 py-2.5 rounded-xl border text-xs font-mono font-bold transition-all focus:outline-none ${
                  isMatch
                    ? 'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 focus:ring-2 focus:ring-emerald-500'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-2 focus:ring-rose-500'
                }`}
              />
              {isMatch && (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              )}
            </div>

            <div className="text-[11px] font-medium min-h-[18px]">
              {isMatch ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Kode konfirmasi cocok. Klik tombol hapus di bawah.
                </span>
              ) : (
                <span className="text-slate-400 dark:text-slate-500">
                  Masukkan kata <strong className="text-slate-700 dark:text-slate-300 font-mono">"{expectedCode}"</strong> untuk mengaktifkan tombol hapus.
                </span>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition-all cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={!isMatch || isSubmitting}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-white shadow-md transition-all ${
                isMatch && !isSubmitting
                  ? 'bg-rose-600 hover:bg-rose-700 active:scale-98 shadow-rose-500/20 hover:shadow-rose-500/30 cursor-pointer'
                  : 'bg-slate-300 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed shadow-none'
              }`}
            >
              <Trash2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Menghapus...' : (options.confirmButtonText || 'Hapus Permanen')}</span>
            </button>
          </div>

        </form>
      </div>
    </div>
  );
}
