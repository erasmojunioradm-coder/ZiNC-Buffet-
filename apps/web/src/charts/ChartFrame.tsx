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
    <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode((prev) => (prev === 'chart' ? 'table' : 'chart'))}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {viewMode === 'chart' ? (
              <>
                <Table2 className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>Ver como tabela</span>
              </>
            ) : (
              <>
                <BarChart3 className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>Ver como gráfico</span>
              </>
            )}
          </button>

          {viewMode === 'chart' && (
            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
              <span>Baixar imagem</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'chart' ? (
        <div ref={containerRef}>{children}</div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] dark:border-slate-800">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F4F7FA] font-semibold text-[#0B1E38] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <tr>
                {tableHeaders.map((header, idx) => (
                  <th
                    key={header}
                    className={`px-3 py-2 ${idx === 0 ? 'text-left' : 'text-right'}`}
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
              {tableRows.map((row) => (
                <tr key={row.label}>
                  <td className="px-3 py-2 font-medium text-[#0B1E38] dark:text-slate-100">
                    {row.label}
                  </td>
                  {row.values.map((val, vIdx) => (
                    <td
                      key={`${row.label}-${vIdx}`}
                      className="px-3 py-2 text-right tabular-nums text-[#64748B] dark:text-slate-300"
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
