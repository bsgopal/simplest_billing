import React, { useEffect } from 'react';
import { Delete, Check, X } from 'lucide-react';

export default function MobileKeypadSheet({
  isOpen,
  title = 'Enter amount',
  subtitle = '',
  value = '',
  onChange,
  onDone,
  onClose,
  allowDecimal = true
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const strVal = String(value ?? '');

  const handleDigit = (d) => {
    if (d === '.' && (!allowDecimal || strVal.includes('.'))) return;
    const next = strVal === '0' && d !== '.' ? d : `${strVal}${d}`;
    onChange?.(next);
  };

  const handleBackspace = () => {
    onChange?.(strVal.slice(0, -1));
  };

  const handleClear = () => {
    onChange?.('');
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', allowDecimal ? '.' : 'C', '0', 'BACK'];

  return (
    <div
      className="fixed inset-0 z-[9500] bg-black/45 flex items-end justify-center md:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-white dark:bg-[#131C31] rounded-t-[16px] border-t border-[#E5E7EB] dark:border-[#25324D] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-[#5B6474] truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keypad"
            className="p-2 rounded-[6px] text-[#5B6474] hover:bg-[#F3F4F6]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-3 py-2.5 rounded-[8px] bg-[#F7F8FA] dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#25324D] text-right text-[22px] font-bold tabular-nums min-h-[48px]">
          {strVal || '0'}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {keys.map((k) => {
            if (k === 'BACK') {
              return (
                <button
                  key={k}
                  type="button"
                  onClick={handleBackspace}
                  className="h-[48px] rounded-[8px] bg-[#F3F4F6] dark:bg-[#1B2742] flex items-center justify-center active:scale-95 transition"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            if (k === 'C') {
              return (
                <button
                  key={k}
                  type="button"
                  onClick={handleClear}
                  className="h-[48px] rounded-[8px] bg-[#F3F4F6] dark:bg-[#1B2742] text-[15px] font-semibold active:scale-95 transition"
                >
                  C
                </button>
              );
            }
            return (
              <button
                key={k}
                type="button"
                onClick={() => handleDigit(k)}
                className="h-[48px] rounded-[8px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#0F1626] text-[18px] font-semibold active:bg-[#EEF3FF] active:scale-95 transition"
              >
                {k}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            onDone?.();
            onClose?.();
          }}
          className="w-full h-[46px] rounded-[8px] bg-[#2454D6] hover:bg-[#1D44B8] text-white text-[14px] font-semibold flex items-center justify-center gap-2"
        >
          <Check className="w-4 h-4" />
          <span>Done</span>
        </button>
      </div>
    </div>
  );
}
