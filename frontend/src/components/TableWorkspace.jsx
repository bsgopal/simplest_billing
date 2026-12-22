import React, { useEffect, useRef } from 'react';

/**
 * Shared non-scrolling page layout for table screens:
 * - Fixed top (header, summary, filter bar)
 * - Scrolling table area (flex: 1, min-height: 0, sticky thead, horizontal scroll inside)
 * - Fixed bottom (totals & pagination)
 */
export default function TableWorkspace({
  header = null,
  summary = null,
  filters = null,
  banner = null,
  footer = null,
  scrollTrigger = '',
  children,
  className = ''
}) {
  const scrollAreaRef = useRef(null);

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = 0;
    }
  }, [scrollTrigger]);

  return (
    <div
      className={`flex-1 min-h-0 flex flex-col w-full p-3 gap-2.5 bg-[#F7F8FA] dark:bg-[#0B111E] text-[#18202F] dark:text-[#F1F5F9] lg:h-full lg:overflow-hidden ${className}`}
    >
      {header && <div className="shrink-0">{header}</div>}
      {summary && <div className="shrink-0">{summary}</div>}
      {filters && <div className="shrink-0">{filters}</div>}
      {banner && <div className="shrink-0">{banner}</div>}

      <div className="flex-1 min-h-0 bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] flex flex-col overflow-hidden">
        <div
          ref={scrollAreaRef}
          className="flex-1 min-h-0 overflow-auto thin-scrollbar"
        >
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-[#E5E7EB] dark:border-[#25324D] bg-[#F7F8FA] dark:bg-[#0F1626]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function NoMatchingRecords({ message = 'No matching records', onClearAll, clearLabel = 'Clear all' }) {
  return (
    <div className="py-12 px-4 text-center">
      <p className="text-[14px] font-semibold text-[#18202F] dark:text-[#F1F5F9]">{message}</p>
      <p className="text-[12px] text-[#5B6474] dark:text-[#94A3B8] mt-1 mb-3">
        Try adjusting or clearing your active filters.
      </p>
      {onClearAll && (
        <button
          type="button"
          onClick={onClearAll}
          className="h-[34px] px-3.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[12px] font-semibold text-[#2454D6]"
        >
          {clearLabel}
        </button>
      )}
    </div>
  );
}
