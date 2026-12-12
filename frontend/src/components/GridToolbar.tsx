import React from 'react';
import { Search, X } from 'lucide-react';
import { InlinePagination, type InlinePaginationProps } from './PaginationControls';

interface GridToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  hasFilters?: boolean;
  onResetFilters?: () => void;
  pagination: InlinePaginationProps;
  children?: React.ReactNode;
}

/**
 * Shared responsive toolbar for searchable/filterable paginated grids:
 * stacks search full-width on mobile above wrapping filters and pagination,
 * while staying compact inline on desktop viewports.
 */
export const GridToolbar: React.FC<GridToolbarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  hasFilters = false,
  onResetFilters,
  pagination,
  children,
}) => {
  return (
    <div className="shrink-0 rounded-2xl bg-white px-3 py-3 sm:px-4 shadow-xs border border-slate-200 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 sm:gap-2.5 w-full sm:w-auto sm:flex-1 min-w-0">
        <div className="relative w-full sm:w-56 lg:w-64">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              title="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {(children || (hasFilters && onResetFilters)) && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:contents">
            {children}
            {hasFilters && onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        )}
      </div>

      <InlinePagination {...pagination} />
    </div>
  );
};
