import { useRef, useState, type ReactNode } from 'react';
import { BarChart3, Download, Table2 } from 'lucide-react';
import { exportSvgElementToPng } from './chart-utils';

export interface ChartTableRow {
  label: string;
  values: Array<string | number>;
}

export interface ChartFrameProps {
  title: string;
  subtitle?: string;
  filename: string;
  tableHeaders: string[];
  tableRows: ChartTableRow[];
  children: ReactNode;
}

export function ChartFrame({
  title,
  subtitle,
  filename,
  tableHeaders,
  tableRows,
  children,
}: ChartFrameProps) {
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadPng = () => {
    const svg = containerRef.current?.querySelector('svg') ?? null;
    exportSvgElementToPng(svg, filename);
  };

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode((prev) => (prev === 'chart' ? 'table' : 'chart'))}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            {viewMode === 'chart' ? (
              <>
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ver como tabela</span>
              </>
            ) : (
              <>
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ver como gráfico</span>
              </>
            )}
          </button>

          {viewMode === 'chart' && (
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Baixar imagem</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'chart' ? (
        <div ref={containerRef}>{children}</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200 dark:border-stone-800">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-stone-200 bg-stone-50 font-semibold text-stone-700 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-300">
              <tr>
                {tableHeaders.map((header, idx) => (
                  <th
                    key={header}
                    className={`px-3 py-2.5 ${idx === 0 ? 'text-left' : 'text-right'}`}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800">
              {tableRows.map((row) => (
                <tr key={row.label}>
                  <td className="px-3 py-2 font-medium text-stone-900 dark:text-stone-100">
                    {row.label}
                  </td>
                  {row.values.map((val, vIdx) => (
                    <td
                      key={`${row.label}-${vIdx}`}
                      className="px-3 py-2 text-right tabular-nums text-stone-700 dark:text-stone-300"
                    >
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
