import { useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  Download,
  Search,
} from 'lucide-react';
import { EmptyState } from './EmptyState';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  sortable?: boolean;
  defaultHidden?: boolean;
  sortValue?: (row: T) => string | number;
  csvValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
}

export interface DataTableFilterOption {
  value: string;
  label: string;
}

export interface DataTableProps<T> {
  rows: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string;
  searchPlaceholder?: string;
  searchPredicate?: (row: T, query: string) => boolean;
  filterLabel?: string;
  filterOptions?: DataTableFilterOption[];
  filterPredicate?: (row: T, filterValue: string) => boolean;
  pageSize?: number;
  csvFilename?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  searchPlaceholder = 'Buscar registros...',
  searchPredicate,
  filterLabel = 'Filtrar',
  filterOptions,
  filterPredicate,
  pageSize = 8,
  csvFilename = 'dados-zinc-buffet.csv',
  emptyTitle = 'Nenhum registro encontrado',
  emptyDescription = 'Ajuste a busca ou adicione um novo item para começar.',
  emptyActionLabel,
  onEmptyAction,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [filterValue, setFilterValue] = useState('all');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [hiddenCols, setHiddenCols] = useState<string[]>(() =>
    columns.filter((c) => c.defaultHidden).map((c) => c.key),
  );

  const visibleColumns = useMemo(
    () => columns.filter((col) => !hiddenCols.includes(col.key)),
    [columns, hiddenCols],
  );

  const filteredRows = useMemo(() => {
    let list = rows;
    if (filterOptions && filterPredicate && filterValue !== 'all') {
      list = list.filter((row) => filterPredicate(row, filterValue));
    }
    const trimmed = query.trim().toLowerCase();
    if (trimmed && searchPredicate) {
      list = list.filter((row) => searchPredicate(row, trimmed));
    }
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) {
        const getVal = col.sortValue;
        list = [...list].sort((a, b) => {
          const av = getVal(a);
          const bv = getVal(b);
          if (av < bv) return sortDir === 'asc' ? -1 : 1;
          if (av > bv) return sortDir === 'asc' ? 1 : -1;
          return 0;
        });
      }
    }
    return list;
  }, [rows, filterOptions, filterPredicate, filterValue, query, searchPredicate, sortKey, sortDir, columns]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, safePage, pageSize]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const toggleColumn = (key: string) => {
    setHiddenCols((prev) => {
      if (prev.includes(key)) {
        return prev.filter((item) => item !== key);
      }
      if (visibleColumns.length <= 1) return prev;
      return [...prev, key];
    });
  };

  const handleExportCsv = () => {
    const headers = visibleColumns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(';');
    const body = filteredRows
      .map((row) =>
        visibleColumns
          .map((col) => {
            const raw = col.csvValue ? col.csvValue(row) : col.sortValue ? col.sortValue(row) : '';
            return `"${String(raw).replace(/"/g, '""')}"`;
          })
          .join(';'),
      )
      .join('\n');

    const blob = new Blob([`\uFEFF${headers}\n${body}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = csvFilename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          {searchPredicate && (
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3.5 py-2 text-sm text-stone-900 focus:border-amber-500 focus:outline-2 focus:outline-amber-500/30 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
              />
            </div>
          )}

          {filterOptions && filterOptions.length > 0 && filterPredicate && (
            <div className="flex items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1 dark:border-stone-800 dark:bg-stone-800/70">
              <button
                type="button"
                onClick={() => {
                  setFilterValue('all');
                  setPage(1);
                }}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filterValue === 'all'
                    ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-900 dark:text-stone-100'
                    : 'text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white'
                }`}
              >
                {filterLabel}: Todos
              </button>
              {filterOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setFilterValue(opt.value);
                    setPage(1);
                  }}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterValue === opt.value
                      ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-900 dark:text-stone-100'
                      : 'text-stone-600 hover:text-stone-900 dark:text-stone-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={() => setShowColumnMenu((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            <Columns3 className="h-4 w-4" aria-hidden="true" />
            <span>Colunas</span>
          </button>

          {showColumnMenu && (
            <div className="absolute right-0 top-12 z-20 w-56 rounded-xl border border-stone-200 bg-white p-2 shadow-lg dark:border-stone-700 dark:bg-stone-900">
              <p className="px-2 py-1 text-xs font-semibold text-stone-500 dark:text-stone-400">
                Exibir colunas
              </p>
              {columns.map((col) => {
                const checked = !hiddenCols.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-stone-800 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColumn(col.key)}
                      className="rounded border-stone-300 accent-amber-500"
                    />
                    <span>{col.header}</span>
                  </label>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {pagedRows.length === 0 ? (
        <EmptyState
          illustration="search"
          title={emptyTitle}
          description={emptyDescription}
          actionLabel={emptyActionLabel}
          onAction={onEmptyAction}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 dark:border-stone-800">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600 dark:border-stone-800 dark:bg-stone-900/90 dark:text-stone-300">
              <tr>
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-3 whitespace-nowrap ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                    }`}
                  >
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1.5 font-semibold hover:text-amber-600 dark:hover:text-amber-400"
                      >
                        <span>{col.header}</span>
                        {sortKey === col.key ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 bg-white dark:divide-stone-800 dark:bg-stone-950">
              {pagedRows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="transition-colors hover:bg-amber-50/40 dark:hover:bg-stone-900/70"
                >
                  {visibleColumns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 py-3 tabular-nums ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filteredRows.length > 0 && (
        <div className="flex flex-col gap-3 text-xs text-stone-600 dark:text-stone-400 sm:flex-row sm:items-center sm:justify-between">
          <p className="tabular-nums">
            Exibindo {(safePage - 1) * pageSize + 1} a{' '}
            {Math.min(safePage * pageSize, filteredRows.length)} de {filteredRows.length}{' '}
            registros
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="min-h-[38px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-45 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
            >
              Anterior
            </button>
            <span className="px-2 tabular-nums font-medium">
              Página {safePage} de {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[38px] rounded-xl border border-stone-300 bg-white px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-45 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
