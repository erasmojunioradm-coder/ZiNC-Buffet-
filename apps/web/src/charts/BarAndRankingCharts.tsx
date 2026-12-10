import { useState } from 'react';
import { ChartFrame } from './ChartFrame';
import { CHART_PALETTE, type ChartDatum, type StackedSeriesPoint } from './chart-utils';

interface HoverTip {
  label: string;
  valueText: string;
}

export function BarChart({
  title,
  subtitle,
  data,
  formatValue = (v) => String(v),
  filename = 'grafico-barras-zinc',
}: {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  formatValue?: (value: number) => string;
  filename?: string;
}) {
  const [tip, setTip] = useState<HoverTip | null>(null);
  const width = 640;
  const height = 260;
  const pad = { top: 28, right: 20, bottom: 42, left: 20 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const colStep = plotW / Math.max(1, data.length);
  const barW = Math.min(54, colStep * 0.58);

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      filename={filename}
      tableHeaders={['Categoria', 'Valor']}
      tableRows={data.map((d) => ({ label: d.label, values: [formatValue(d.value)] }))}
    >
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={title}
        >
          {[0.25, 0.5, 0.75, 1].map((step) => {
            const y = pad.top + plotH * (1 - step);
            return (
              <line
                key={step}
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="currentColor"
                className="text-stone-200 dark:text-stone-800"
                strokeDasharray="3 3"
              />
            );
          })}

          {data.map((item, idx) => {
            const barH = Math.max(4, (item.value / maxVal) * plotH);
            const x = pad.left + idx * colStep + (colStep - barW) / 2;
            const y = pad.top + plotH - barH;
            const color = item.color ?? CHART_PALETTE[idx % CHART_PALETTE.length]!;
            return (
              <g
                key={item.label}
                onMouseEnter={() =>
                  setTip({
                    label: item.label,
                    valueText: formatValue(item.value),
                  })
                }
                onMouseLeave={() => setTip(null)}
                className="cursor-pointer"
              >
                <rect x={x} y={y} width={barW} height={barH} rx={8} fill={color} />
                <text
                  x={x + barW / 2}
                  y={y - 8}
                  textAnchor="middle"
                  className="fill-stone-700 dark:fill-stone-300 text-[11px] font-semibold"
                >
                  {formatValue(item.value)}
                </text>
                <text
                  x={x + barW / 2}
                  y={height - 14}
                  textAnchor="middle"
                  className="fill-stone-600 dark:fill-stone-400 text-[11px]"
                >
                  {item.label}
                </text>
              </g>
            );
          })}
        </svg>
        {tip && (
          <div className="pointer-events-none absolute -top-2 right-2 rounded-xl border border-stone-200 bg-stone-900 px-3 py-1.5 text-xs text-white shadow-md dark:border-stone-700">
            <span className="font-semibold">{tip.label}:</span>{' '}
            <span className="tabular-nums">{tip.valueText}</span>
          </div>
        )}
      </div>
    </ChartFrame>
  );
}

export function StackedColumnChart({
  title,
  subtitle,
  data,
  formatValue = (v) => String(v),
  filename = 'grafico-empilhado-zinc',
}: {
  title: string;
  subtitle?: string;
  data: StackedSeriesPoint[];
  formatValue?: (value: number) => string;
  filename?: string;
}) {
  const [tip, setTip] = useState<HoverTip | null>(null);
  const width = 640;
  const height = 270;
  const pad = { top: 28, right: 20, bottom: 44, left: 20 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const totals = data.map((d) => d.segments.reduce((acc, s) => acc + s.value, 0));
  const maxTotal = Math.max(1, ...totals);
  const colStep = plotW / Math.max(1, data.length);
  const barW = Math.min(54, colStep * 0.56);

  const legendItems = data[0]?.segments ?? [];

  const computedColumns = data.map((col, colIdx) => {
    const x = pad.left + colIdx * colStep + (colStep - barW) / 2;
    const colTotal = col.segments.reduce((acc, s) => acc + s.value, 0);
    let cursorY = pad.top + plotH;
    const rects = col.segments.map((seg, segIdx) => {
      const segH = (seg.value / maxTotal) * plotH;
      cursorY -= segH;
      return {
        key: seg.key,
        label: seg.label,
        value: seg.value,
        y: cursorY,
        h: Math.max(2, segH),
        rx: segIdx === col.segments.length - 1 ? 6 : 2,
        color: seg.color ?? CHART_PALETTE[segIdx % CHART_PALETTE.length]!,
      };
    });
    return { label: col.label, x, colTotal, topY: cursorY, rects };
  });

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      filename={filename}
      tableHeaders={['Período', ...legendItems.map((l) => l.label), 'Total']}
      tableRows={data.map((d) => {
        const sum = d.segments.reduce((acc, s) => acc + s.value, 0);
        return {
          label: d.label,
          values: [...d.segments.map((s) => formatValue(s.value)), formatValue(sum)],
        };
      })}
    >
      <div className="space-y-3 relative">
        <div className="flex flex-wrap items-center gap-4 text-xs text-stone-600 dark:text-stone-300">
          {legendItems.map((seg, idx) => (
            <span key={seg.key} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-xs"
                style={{
                  backgroundColor: seg.color ?? CHART_PALETTE[idx % CHART_PALETTE.length],
                }}
              />
              <span>{seg.label}</span>
            </span>
          ))}
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={title}
        >
          {computedColumns.map((col) => (
            <g key={col.label}>
              {col.rects.map((rect) => (
                <rect
                  key={rect.key}
                  x={col.x}
                  y={rect.y}
                  width={barW}
                  height={rect.h}
                  rx={rect.rx}
                  fill={rect.color}
                  className="cursor-pointer"
                  onMouseEnter={() =>
                    setTip({
                      label: `${col.label} · ${rect.label}`,
                      valueText: formatValue(rect.value),
                    })
                  }
                  onMouseLeave={() => setTip(null)}
                />
              ))}
              <text
                x={col.x + barW / 2}
                y={col.topY - 8}
                textAnchor="middle"
                className="fill-stone-700 dark:fill-stone-300 text-[11px] font-semibold"
              >
                {formatValue(col.colTotal)}
              </text>
              <text
                x={col.x + barW / 2}
                y={height - 14}
                textAnchor="middle"
                className="fill-stone-600 dark:fill-stone-400 text-[11px]"
              >
                {col.label}
              </text>
            </g>
          ))}
        </svg>
        {tip && (
          <div className="pointer-events-none absolute top-0 right-2 rounded-xl border border-stone-200 bg-stone-900 px-3 py-1.5 text-xs text-white shadow-md dark:border-stone-700">
            <span className="font-semibold">{tip.label}:</span>{' '}
            <span className="tabular-nums">{tip.valueText}</span>
          </div>
        )}
      </div>
    </ChartFrame>
  );
}

export function HorizontalRankingChart({
  title,
  subtitle,
  data,
  formatValue = (v) => String(v),
  filename = 'ranking-horizontal-zinc',
}: {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  formatValue?: (value: number) => string;
  filename?: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.value));
  const width = 640;
  const rowH = 38;
  const height = Math.max(140, data.length * rowH + 20);

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      filename={filename}
      tableHeaders={['Posição / Item', 'Valor']}
      tableRows={data.map((d, i) => ({
        label: `${i + 1}. ${d.label}`,
        values: [formatValue(d.value)],
      }))}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label={title}
      >
        {data.map((item, idx) => {
          const y = 14 + idx * rowH;
          const barMaxW = 330;
          const barW = Math.max(8, (item.value / maxVal) * barMaxW);
          const color = item.color ?? CHART_PALETTE[idx % CHART_PALETTE.length]!;
          const isActive = hovered === item.label;
          return (
            <g
              key={item.label}
              onMouseEnter={() => setHovered(item.label)}
              onMouseLeave={() => setHovered(null)}
              className="cursor-pointer"
            >
              <text
                x={8}
                y={y + 18}
                className="fill-stone-800 dark:fill-stone-200 text-xs font-medium"
              >
                {idx + 1}. {item.label}
              </text>
              <rect
                x={195}
                y={y + 4}
                width={barMaxW}
                height={18}
                rx={6}
                className="fill-stone-100 dark:fill-stone-800"
              />
              <rect
                x={195}
                y={y + 4}
                width={barW}
                height={18}
                rx={6}
                fill={color}
                opacity={hovered && !isActive ? 0.65 : 1}
              />
              <text
                x={538}
                y={y + 18}
                className="fill-stone-700 dark:fill-stone-300 text-xs font-semibold"
              >
                {formatValue(item.value)}
              </text>
            </g>
          );
        })}
      </svg>
    </ChartFrame>
  );
}
