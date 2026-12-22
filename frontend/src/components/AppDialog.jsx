import React, { useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';

let activeScrollLockCount = 0;

const SIZE_CLASSES = {
  sm: 'w-[94vw] max-w-[440px] max-h-[90dvh] rounded-[8px]',
  md: 'w-screen h-[100dvh] max-w-none max-h-none rounded-none md:w-[94vw] md:h-auto md:max-w-[720px] md:max-h-[90dvh] md:rounded-[8px]',
  lg: 'w-screen h-[100dvh] max-w-none max-h-none rounded-none md:w-[94vw] md:h-auto md:max-w-[1100px] md:max-h-[90dvh] md:rounded-[8px]',
  side: 'w-screen h-[100dvh] max-w-none max-h-none rounded-none md:w-[94vw] md:max-w-[640px] md:h-[100dvh] md:rounded-none'
};

function getFocusableElements(container) {
  if (!container) return [];
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(',');
  return Array.from(container.querySelectorAll(selector)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

export default function AppDialog({
  isOpen = true,
  onClose,
  size = 'md',
  title,
  subtitle,
  headerExtra,
  footer,
  children,
  isDirty = false,
  discardMessage = 'Discard unsaved changes?',
  closeOnBackdrop = true,
  hideHeader = false,
  bodyClassName = 'p-4 sm:p-5 space-y-4',
  panelClassName = '',
  zIndexClass = 'z-[9000]',
  ariaLabel
}) {
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);

  const attemptClose = useCallback(() => {
    if (!onClose) return;
    if (isDirty) {
      if (!window.confirm(discardMessage)) return;
    }
    onClose();
  }, [onClose, isDirty, discardMessage]);

  useEffect(() => {
    if (!isOpen) return undefined;
    previousFocusRef.current = document.activeElement;

    activeScrollLockCount += 1;
    if (activeScrollLockCount === 1) {
      document.body.style.overflow = 'hidden';
    }

    const panel = panelRef.current;
    const timer = setTimeout(() => {
      if (!panel) return;
      const active = document.activeElement;
      if (!panel.contains(active)) {
        const focusables = getFocusableElements(panel);
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          panel.focus();
        }
      }
    }, 10);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        attemptClose();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const focusables = getFocusableElements(panel);
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !panel.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !panel.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', handleKeyDown);
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        document.body.style.overflow = '';
      }
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        try {
          previousFocusRef.current.focus();
        } catch {
          // ignore
        }
      }
    };
  }, [isOpen, attemptClose]);

  if (!isOpen) return null;

  const isSide = size === 'side';
  const isSm = size === 'sm';

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} bg-black/50 backdrop-blur-[2px] flex ${
        isSide
          ? 'justify-end items-stretch'
          : isSm
          ? 'items-center justify-center p-3 sm:p-4'
          : 'items-stretch md:items-center justify-center p-0 md:p-4'
      } overflow-hidden`}
      onClick={() => {
        if (closeOnBackdrop) attemptClose();
      }}
      role="presentation"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel || (typeof title === 'string' ? title : 'Dialog')}
        onClick={(e) => e.stopPropagation()}
        className={`relative bg-white dark:bg-[#131C31] text-[#18202F] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#25324D] shadow-2xl flex flex-col overflow-hidden outline-none ${
          SIZE_CLASSES[size] || SIZE_CLASSES.md
        } ${panelClassName}`}
      >
        {!hideHeader && (
          <div className="shrink-0 px-4 sm:px-5 py-3.5 border-b border-[#E5E7EB] dark:border-[#25324D] flex items-center justify-between gap-3 bg-white dark:bg-[#131C31]">
            <div className="min-w-0 flex-1">
              {title && (
                <h2 className="text-[16px] font-semibold text-[#18202F] dark:text-[#F1F5F9] truncate">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] truncate mt-0.5">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {headerExtra}
              {onClose && (
                <button
                  type="button"
                  onClick={attemptClose}
                  aria-label="Close dialog"
                  className="p-2 rounded-[6px] text-[#5B6474] hover:text-[#18202F] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9] hover:bg-[#F3F4F6] dark:hover:bg-[#1B2742] transition min-h-[36px] min-w-[36px] flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain thin-scrollbar ${bodyClassName}`}>
          {children}
        </div>

        {footer && (
          <div className="shrink-0 px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
