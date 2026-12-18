import React, { useState, useEffect } from 'react';
import { formatRupiah } from '../utils';

interface CurrencyInputProps {
  value: number;
  onChange: (val: number) => void;
  placeholder?: string;
  className?: string;
  prefix?: string;
  disabled?: boolean;
  required?: boolean;
  min?: number;
  max?: number;
  id?: string;
  name?: string;
  showRupiahPreview?: boolean;
}

/**
 * Custom Input Component for Indonesian Currency & UMR Nominal values.
 * Allows entering numbers with live formatting:
 * - Thousands separator using dot (.)
 * - Decimals using comma (,)
 * - Parses automatically into pure numeric value for state management
 */
export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  placeholder = '0',
  className = 'w-full p-2 text-xs font-mono font-bold bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500',
  prefix = 'Rp',
  disabled = false,
  required = false,
  id,
  name,
  showRupiahPreview = false,
}) => {
  const [displayValue, setDisplayValue] = useState<string>('');

  function parseString(str: string): number {
    if (!str) return 0;
    // Remove all characters except digits and comma
    let clean = str.replace(/[^0-9,]/g, '');
    clean = clean.replace(',', '.');
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : num;
  }

  function formatValueToString(val: number): string {
    if (val === undefined || val === null || isNaN(val)) return '';
    if (val === 0) return '0';
    if (Number.isInteger(val)) {
      return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(val);
    } else {
      return new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(val);
    }
  }

  // Update internal string when value prop changes from outside
  useEffect(() => {
    const parsedCurrent = parseString(displayValue);
    if (parsedCurrent !== value) {
      setDisplayValue(formatValueToString(value));
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    if (!raw.trim()) {
      setDisplayValue('');
      onChange(0);
      return;
    }

    // Handle comma at end for decimal typing
    if (raw.endsWith(',')) {
      const parts = raw.split(',');
      const intNum = parseString(parts[0]);
      const formattedInt = intNum === 0 ? '0' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(intNum);
      setDisplayValue(formattedInt + ',');
      onChange(intNum);
      return;
    }

    // Handle typing after comma
    if (raw.includes(',')) {
      const parts = raw.split(',');
      const intNum = parseString(parts[0]);
      const decStr = parts[1].replace(/[^0-9]/g, '').slice(0, 2);
      const formattedInt = intNum === 0 ? '0' : new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(intNum);
      setDisplayValue(formattedInt + ',' + decStr);
      const decVal = decStr ? parseFloat('0.' + decStr) : 0;
      onChange(intNum + decVal);
      return;
    }

    // Pure integer or typing digits
    const parsed = parseString(raw);
    setDisplayValue(formatValueToString(parsed));
    onChange(parsed);
  };

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        {prefix && (
          <span className="absolute left-2.5 text-xs font-bold text-slate-400 select-none pointer-events-none">
            {prefix}
          </span>
        )}
        <input
          type="text"
          inputMode="numeric"
          id={id}
          name={name}
          disabled={disabled}
          required={required}
          value={displayValue}
          onChange={handleChange}
          placeholder={placeholder}
          className={`${className} ${prefix ? 'pl-8' : ''}`}
        />
      </div>
      {showRupiahPreview && value > 0 && (
        <span className="text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 block mt-0.5">
          {formatRupiah(value)}
        </span>
      )}
    </div>
  );
};
