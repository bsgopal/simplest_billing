import React, { useState, useEffect } from 'react';
import { Search, SlidersHorizontal, X, RotateCcw } from 'lucide-react';

/**
 * Shared FilterBar with:
 * - 300ms debounced search (normalizes whitespace, case-insensitive)
 * - Desktop single-row filters + Clear all
 * - Active filter chips
 * - Mobile bottom sheet for non-search filters with Apply & Clear + active count badge
 */
export default function FilterBar({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  children = null,
  mobileSheetContent = null,
  activeFilters = [], // [{ key, label, onRemove }]
  onClearAll,
  rightSlot = null
}) {
  const [localSearch, setLocalSearch] = useState(searchValue);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setLocalSearch(searchValue);
  }, [searchValue]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const normalized = localSearch.replace(/\s+/g, ' ').trim();
      if (normalized !== searchValue) {
        onSearchChange?.(normalized);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localSearch]);

  const activeCount = activeFilters.length;

  return (
    <div className="bg-white dark:bg-[#131C31] border border-[#E5E7EB] dark:border-[#25324D] rounded-[8px] p-2.5 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* Search Input (Always visible on desktop & mobile) */}
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-4 h-4 text-[#5B6474] dark:text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-[36px] pl-8 pr-7 bg-white dark:bg-[#0F1626] border border-[#E5E7EB] dark:border-[#334155] rounded-[6px] text-[13px] font-medium text-[#18202F] dark:text-[#F1F5F9] placeholder:text-[#5B6474] focus:outline-none focus:border-[#2454D6]"
          />
          {localSearch && (
            <button
              type="button"
              onClick={() => {
                setLocalSearch('');
                onSearchChange?.('');
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#5B6474] hover:text-[#18202F]"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Desktop Filter Controls */}
        {children && (
          <div className="hidden md:flex flex-wrap items-center gap-2">
            {children}
          </div>
        )}

        {/* Mobile Filters Trigger */}
        {(children || mobileSheetContent) && (
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="md:hidden h-[36px] px-3 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] text-[12px] font-semibold inline-flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#2454D6]" />
            <span>Filters</span>
            {activeCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#2454D6] text-white text-[10px] font-semibold tabular-nums">
                {activeCount}
              </span>
            )}
          </button>
        )}

        {rightSlot}

        {/* Clear All Button */}
        {(activeCount > 0 || localSearch) && onClearAll && (
          <button
            type="button"
            onClick={() => {
              setLocalSearch('');
              onClearAll();
            }}
            className="hidden md:inline-flex h-[36px] px-2.5 rounded-[6px] border border-[#E5E7EB] dark:border-[#25324D] bg-white dark:bg-[#131C31] hover:bg-[#F3F4F6] text-[12px] font-medium text-[#5B6474] items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear all</span>
          </button>
        )}
      </div>

      {/* Active Filter Chips */}
      {activeCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {activeFilters.map((f) => (
            <span
              key={f.key}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF3FF] dark:bg-[#1E2B48] text-[#2454D6] dark:text-[#93C5FD] text-[11px] font-semibold"
            >
              <span>{f.label}</span>
              {f.onRemove && (
                <button type="button" onClick={f.onRemove} className="hover:opacity-75" aria-label={`Remove ${f.label}`}>
                  <X className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Mobile Bottom Sheet */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/45 flex flex-col justify-end">
          <div className="bg-white dark:bg-[#131C31] rounded-t-2xl p-4 space-y-3 border-t border-[#E5E7EB] dark:border-[#25324D] max-h-[80dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] dark:border-[#25324D] pb-2">
              <span className="text-[14px] font-semibold">Filters {activeCount > 0 ? `(${activeCount})` : ''}</span>
              <button type="button" onClick={() => setMobileOpen(false)} className="p-1 text-[#5B6474]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">{mobileSheetContent || children}</div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E5E7EB] dark:border-[#25324D]">
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  onClearAll?.();
                  setMobileOpen(false);
                }}
                className="h-[40px] rounded-[6px] border border-[#E5E7EB] text-[13px] font-medium"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="h-[40px] rounded-[6px] bg-[#2454D6] text-white text-[13px] font-semibold"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
