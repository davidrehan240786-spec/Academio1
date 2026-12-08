import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowsSort as ArrowUpDown,
  IconCheck as Check,
  IconSearch as Search,
  IconAdjustmentsHorizontal as SlidersHorizontal,
  IconX as X,
  IconRotateClockwise as RotateCcw,
} from '@tabler/icons-react';

export interface FilterToolbarTab {
  key: string;
  label: string;
  count?: number | string;
  icon?: React.ReactNode;
}

export interface FilterToolbarOption {
  value: string;
  label: string;
}

export interface FilterToolbarFilter {
  key: string;
  label: string;
  type?: 'select' | 'date';
  value: string;
  defaultValue?: string;
  options?: FilterToolbarOption[];
  onChange: (value: string) => void;
}

export interface FilterToolbarSortOption {
  value: string;
  label: string;
}

export interface FilterToolbarProps {
  /** Search input value */
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  /** Keep search expanded inline on desktop (>=768px). Mobile always starts collapsed unless non-empty. */
  inlineSearchOnDesktop?: boolean;

  /** Optional page tabs rendered beside the toolbar */
  tabs?: FilterToolbarTab[];
  activeTab?: string;
  onTabChange?: (key: string) => void;

  /** Configurable filters (select dropdowns, date inputs) */
  filters?: FilterToolbarFilter[];
  onResetFilters?: () => void;

  /** Configurable sort options */
  sortOptions?: FilterToolbarSortOption[];
  sortValue?: string;
  onSortChange?: (value: string) => void;

  /** Optional extra content on the right of the toolbar (e.g. count summary or compact action button) */
  rightSlot?: React.ReactNode;

  /** Optional className for the outer wrapper */
  className?: string;
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  inlineSearchOnDesktop = false,
  tabs,
  activeTab,
  onTabChange,
  filters = [],
  onResetFilters,
  sortOptions = [],
  sortValue,
  onSortChange,
  rightSlot,
  className = '',
}) => {
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const filterContainerRef = useRef<HTMLDivElement>(null);
  const sortContainerRef = useRef<HTMLDivElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  // Compute actual applied filters (not open panel state)
  const activeFilterItems = useMemo(() => {
    return filters
      .map((f) => {
        const defaultVal = f.defaultValue ?? (f.type === 'date' ? '' : 'all');
        const isActive = f.value !== defaultVal && f.value !== '';
        if (!isActive) return null;
        let displayValue = f.value;
        if (f.type !== 'date' && f.options) {
          const matched = f.options.find((opt) => opt.value === f.value);
          if (matched) displayValue = matched.label;
        }
        return {
          key: f.key,
          label: f.label,
          displayValue,
          onClear: () => f.onChange(defaultVal),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [filters]);

  const activeFilterCount = activeFilterItems.length;
  const hasAnyActiveFilterOrSearch = activeFilterCount > 0 || searchValue.trim().length > 0;

  // Autofocus search input when expanded via icon button
  useEffect(() => {
    if (searchExpanded) {
      const id = window.setTimeout(() => {
        searchInputRef.current?.focus();
      }, 10);
      return () => window.clearTimeout(id);
    }
  }, [searchExpanded]);

  // Close dropdowns/panels on outside click or Escape key
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (filterOpen && filterContainerRef.current && !filterContainerRef.current.contains(target)) {
        // On mobile bottom sheet, backdrop click handles closing; on desktop, outside click closes
        if (window.innerWidth >= 768) {
          setFilterOpen(false);
        }
      }
      if (sortOpen && sortContainerRef.current && !sortContainerRef.current.contains(target)) {
        setSortOpen(false);
      }
      if (
        searchExpanded &&
        !searchValue.trim() &&
        searchContainerRef.current &&
        !searchContainerRef.current.contains(target)
      ) {
        setSearchExpanded(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setFilterOpen(false);
        setSortOpen(false);
        if (!searchValue.trim()) {
          setSearchExpanded(false);
        }
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [filterOpen, sortOpen, searchExpanded, searchValue]);

  const handleResetAll = () => {
    if (onResetFilters) {
      onResetFilters();
    } else {
      filters.forEach((f) => {
        const defaultVal = f.defaultValue ?? (f.type === 'date' ? '' : 'all');
        f.onChange(defaultVal);
      });
      onSearchChange('');
    }
  };

  const activeSortLabel = useMemo(() => {
    if (!sortOptions.length || !sortValue) return null;
    return sortOptions.find((o) => o.value === sortValue)?.label ?? null;
  }, [sortOptions, sortValue]);

  const isSearchVisibleMobile = searchExpanded || searchValue.trim().length > 0;
  const isSearchVisibleDesktop = inlineSearchOnDesktop || searchExpanded || searchValue.trim().length > 0;

  return (
    <div className={`space-y-2.5 ${className}`}>
      {/* Compact Single-Row Toolbar */}
      <div className="bg-white rounded-2xl border border-gray-200/80 px-3 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Optional Page Tabs */}
        {tabs && tabs.length > 0 ? (
          <div className="flex items-center gap-1 bg-gray-100/80 p-1 rounded-xl overflow-x-auto no-scrollbar max-w-full">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onTabChange?.(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 min-h-[32px] ${
                    isActive
                      ? 'bg-white text-black shadow-2xs'
                      : 'text-gray-600 hover:text-black'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        isActive ? 'bg-gray-900 text-white' : 'bg-gray-200 text-gray-700'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="hidden md:block" />
        )}

        {/* Right: Compact Controls (Search + Filter + Sort + Optional rightSlot) */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap ml-auto w-full sm:w-auto justify-end">
          {/* Search Control */}
          <div ref={searchContainerRef} className="relative flex items-center flex-1 sm:flex-initial justify-end">
            {/* Mobile collapsed icon */}
            {!isSearchVisibleMobile && (
              <button
                type="button"
                onClick={() => setSearchExpanded(true)}
                aria-label="Open search"
                className="md:hidden h-9 w-9 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-600 hover:text-black flex items-center justify-center transition-colors shrink-0"
              >
                <Search size={15} />
              </button>
            )}

            {/* Desktop collapsed icon (only if inlineSearchOnDesktop=false and not expanded) */}
            {!isSearchVisibleDesktop && (
              <button
                type="button"
                onClick={() => setSearchExpanded(true)}
                aria-label="Open search"
                className="hidden md:flex h-9 w-9 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-600 hover:text-black items-center justify-center transition-colors shrink-0"
              >
                <Search size={15} />
              </button>
            )}

            {/* Expanded Search Input */}
            <div
              className={`relative transition-all ${
                isSearchVisibleMobile ? 'flex w-full' : 'hidden'
              } ${isSearchVisibleDesktop ? 'md:flex md:w-64 lg:w-72' : 'md:hidden'}`}
            >
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full h-9 pl-8.5 pr-8 text-xs bg-gray-50 border border-gray-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-black/10 focus:bg-white transition-all"
              />
              {(searchValue || searchExpanded) && (
                <button
                  type="button"
                  onClick={() => {
                    if (searchValue) {
                      onSearchChange('');
                      searchInputRef.current?.focus();
                    } else {
                      setSearchExpanded(false);
                    }
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-black hover:bg-gray-200/60 transition-colors"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {/* Filter Button & Dropdown Panel (Desktop) */}
          {filters.length > 0 && (
            <div ref={filterContainerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setFilterOpen((prev) => !prev);
                  setSortOpen(false);
                }}
                aria-expanded={filterOpen}
                className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  filterOpen || activeFilterCount > 0
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700'
                }`}
              >
                <SlidersHorizontal size={13} />
                <span>Filter</span>
                {activeFilterCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full bg-white text-gray-900 leading-none">
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {/* Desktop Collapsible Dropdown Panel */}
              {filterOpen && (
                <div className="hidden md:block absolute right-0 top-full mt-2 w-80 bg-white rounded-2xl border border-gray-200 shadow-xl z-40 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                    <span className="text-xs font-extrabold text-gray-900 uppercase tracking-wider">
                      Filters
                    </span>
                    <div className="flex items-center gap-2">
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={handleResetAll}
                          className="text-[11px] font-bold text-gray-500 hover:text-black flex items-center gap-1"
                        >
                          <RotateCcw size={11} />
                          <span>Reset</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setFilterOpen(false)}
                        aria-label="Close filters"
                        className="p-1 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-0.5">
                    {filters.map((f) => (
                      <div key={f.key} className="space-y-1">
                        <label className="block text-[11px] font-bold text-gray-600">
                          {f.label}
                        </label>
                        {f.type === 'date' ? (
                          <input
                            type="date"
                            value={f.value}
                            onChange={(e) => f.onChange(e.target.value)}
                            className="w-full h-9 px-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-800 focus:outline-hidden focus:bg-white focus:border-gray-900"
                          />
                        ) : (
                          <select
                            value={f.value}
                            onChange={(e) => f.onChange(e.target.value)}
                            className="w-full h-9 px-2.5 text-xs bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-hidden focus:bg-white focus:border-gray-900"
                          >
                            {f.options?.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Sort Button & Compact Dropdown */}
          {sortOptions.length > 0 && onSortChange && (
            <div ref={sortContainerRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setSortOpen((prev) => !prev);
                  setFilterOpen(false);
                }}
                aria-expanded={sortOpen}
                className={`h-9 px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  sortOpen
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700'
                }`}
              >
                <ArrowUpDown size={13} />
                <span className="hidden sm:inline">{activeSortLabel ? `Sort: ${activeSortLabel}` : 'Sort'}</span>
                <span className="sm:hidden">Sort</span>
              </button>

              {sortOpen && (
                <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl border border-gray-200 shadow-xl z-40 py-1.5">
                  <div className="px-3 py-1.5 border-b border-gray-100 text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                    Sort By
                  </div>
                  {sortOptions.map((option) => {
                    const selected = sortValue === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => {
                          onSortChange(option.value);
                          setSortOpen(false);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-gray-50 transition-colors ${
                          selected ? 'font-bold text-black bg-gray-50/80' : 'font-medium text-gray-700'
                        }`}
                      >
                        <span>{option.label}</span>
                        {selected && <Check size={13} className="text-black shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Optional Extra Right Slot */}
          {rightSlot}
        </div>
      </div>

      {/* Removable Active-Filter Chips Row */}
      {hasAnyActiveFilterOrSearch && activeFilterItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          {activeFilterItems.map((item) => (
            <span
              key={item.key}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-100 border border-gray-200 text-[11px] font-semibold text-gray-800"
            >
              <span className="text-gray-500">{item.label}:</span>
              <span>{item.displayValue}</span>
              <button
                type="button"
                onClick={item.onClear}
                aria-label={`Remove ${item.label} filter`}
                className="p-0.5 rounded-full hover:bg-gray-200 text-gray-500 hover:text-black transition-colors"
              >
                <X size={11} />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={handleResetAll}
            className="text-[11px] font-bold text-gray-500 hover:text-black px-2 py-1 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-1"
          >
            <RotateCcw size={11} />
            <span>Reset</span>
          </button>
        </div>
      )}

      {/* Mobile Slide-Up Bottom Sheet (<768px) */}
      {filterOpen && filters.length > 0 && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setFilterOpen(false)}
          />
          {/* Sheet */}
          <div className="relative bg-white rounded-t-3xl shadow-2xl border-t border-gray-200 p-4 pb-6 space-y-4 max-h-[82vh] flex flex-col animate-in slide-in-from-bottom duration-200">
            <div className="w-10 h-1 bg-gray-300 rounded-full mx-auto shrink-0" />
            <div className="flex items-center justify-between border-b border-gray-100 pb-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-gray-900">Filters</span>
                {activeFilterCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-gray-900 text-white">
                    {activeFilterCount}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-600 hover:bg-gray-100 flex items-center gap-1"
                  >
                    <RotateCcw size={12} />
                    <span>Reset</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  aria-label="Close filters"
                  className="p-1.5 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="space-y-3 overflow-y-auto flex-1 pr-0.5">
              {filters.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <label className="block text-xs font-bold text-gray-700">
                    {f.label}
                  </label>
                  {f.type === 'date' ? (
                    <input
                      type="date"
                      value={f.value}
                      onChange={(e) => f.onChange(e.target.value)}
                      className="w-full h-11 px-3 text-sm bg-gray-50 border border-gray-200 rounded-xl font-medium text-gray-800 focus:outline-hidden focus:bg-white focus:border-gray-900"
                    />
                  ) : (
                    <select
                      value={f.value}
                      onChange={(e) => f.onChange(e.target.value)}
                      className="w-full h-11 px-3 text-sm bg-gray-50 border border-gray-200 rounded-xl font-semibold text-gray-800 focus:outline-hidden focus:bg-white focus:border-gray-900"
                    >
                      {f.options?.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="w-full h-11 bg-black hover:bg-gray-800 text-white rounded-xl text-sm font-bold transition-colors shrink-0"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
