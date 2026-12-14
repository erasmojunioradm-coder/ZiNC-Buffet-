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
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          {searchPredicate && (
            <div className="relative min-w-[210px] max-w-sm flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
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
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-9 pr-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          {filterOptions && filterOptions.length > 0 && filterPredicate && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-slate-800 dark:bg-slate-800/70">
              <button
                type="button"
                onClick={() => {
                  setFilterValue('all');
                  setPage(1);
                }}
                className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filterValue === 'all'
                    ? 'bg-white font-semibold text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-300 dark:hover:text-white'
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
                  className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filterValue === opt.value
                      ? 'bg-white font-semibold text-[#0B1E38] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowColumnMenu((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] transition-colors hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Columns3 className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
            <span>Colunas</span>
          </button>

          {showColumnMenu && (
            <div className="absolute right-0 top-10 z-20 w-56 rounded-[12px] border border-[#E2E8F0] bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <p className="px-2 py-1 text-xs font-semibold text-[#64748B] dark:text-slate-400">
                Exibir colunas
              </p>
              {columns.map((col) => {
                const checked = !hiddenCols.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-[#0B1E38] hover:bg-[#F4F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColumn(col.key)}
                      className="rounded border-[#CBD5E1] accent-[#0099E5]"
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
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] transition-colors hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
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
        <div className="max-h-[clamp(220px,calc(100vh-370px),520px)] overflow-auto rounded-[12px] border border-[#E2E8F0] dark:border-slate-800">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-[#F4F7FA] text-xs font-semibold text-[#0B1E38] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
              <tr>
                {visibleColumns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-3.5 py-2.5 whitespace-nowrap ${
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
                        className="inline-flex items-center gap-1.5 font-semibold hover:text-[#0099E5] dark:hover:text-[#00D2FF]"
                      >
                        <span>{col.header}</span>
                        {sortKey === col.key ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white dark:divide-slate-800 dark:bg-slate-950">
              {pagedRows.map((row) => (
                <tr
                  key={rowKey(row)}
                  className="transition-colors hover:bg-[#0099E5]/[0.04] dark:hover:bg-slate-900/70"
                >
                  {visibleColumns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-3.5 py-2 tabular-nums ${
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
        <div className="flex flex-col gap-2 text-xs text-[#64748B] dark:text-slate-400 sm:flex-row sm:items-center sm:justify-between">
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
              className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 font-medium text-[#0B1E38] hover:bg-[#F4F7FA] disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Anterior
            </button>
            <span className="px-2 font-medium tabular-nums">
              Página {safePage} de {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 font-medium text-[#0B1E38] hover:bg-[#F4F7FA] disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
