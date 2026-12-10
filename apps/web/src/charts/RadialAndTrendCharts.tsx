import { useState } from 'react';
import { ChartFrame } from './ChartFrame';
import { CHART_PALETTE, type ChartDatum } from './chart-utils';

export function DonutPieChart({
  title,
  subtitle,
  data,
  variant = 'donut',
  formatValue = (v) => String(v),
  filename = 'grafico-rosca-zinc',
}: {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  variant?: 'donut' | 'pie';
  formatValue?: (value: number) => string;
  filename?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const total = Math.max(1, data.reduce((acc, item) => acc + item.value, 0));
  const cx = 120;
  const cy = 120;
  const radius = 84;
  const strokeWidth = variant === 'donut' ? 32 : radius * 2;
  const ringRadius = variant === 'donut' ? radius : radius / 2;
  const circumference = 2 * Math.PI * ringRadius;

  const slices = data.reduce<
    Array<{
      label: string;
      value: number;
      dash: number;
      offset: number;
      color: string;
      pct: number;
    }>
  >((acc, item, idx) => {
    const prevSum = acc.reduce((sum, s) => sum + s.value / total, 0);
    const fraction = item.value / total;
    acc.push({
      label: item.label,
      value: item.value,
      dash: fraction * circumference,
      offset: -prevSum * circumference,
      color: item.color ?? CHART_PALETTE[idx % CHART_PALETTE.length]!,
      pct: Math.round(fraction * 100),
    });
    return acc;
  }, []);

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      filename={filename}
      tableHeaders={['Categoria', 'Valor', 'Participação']}
      tableRows={slices.map((s) => ({
        label: s.label,
        values: [formatValue(s.value), `${s.pct}%`],
      }))}
    >
      <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
        <div className="sm:col-span-6 flex justify-center">
          <svg
            viewBox="0 0 240 240"
            className="h-52 w-52"
            role="img"
            aria-label={title}
          >
            {slices.map((slice, idx) => (
              <circle
                key={slice.label}
                cx={cx}
                cy={cy}
                r={ringRadius}
                fill="transparent"
                stroke={slice.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${slice.dash} ${circumference}`}
                strokeDashoffset={slice.offset}
                transform={`rotate(-90 ${cx} ${cy})`}
                opacity={activeIndex !== null && activeIndex !== idx ? 0.5 : 1}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
              />
            ))}
            {variant === 'donut' && (
              <>
                <text
                  x={cx}
                  y={cy - 4}
                  textAnchor="middle"
                  className="fill-stone-500 dark:fill-stone-400 text-[11px]"
                >
                  {activeIndex !== null ? slices[activeIndex]?.label : 'Total'}
                </text>
                <text
                  x={cx}
                  y={cy + 16}
                  textAnchor="middle"
                  className="fill-stone-900 dark:fill-stone-100 text-sm font-bold"
                >
                  {activeIndex !== null
                    ? formatValue(slices[activeIndex]?.value ?? 0)
                    : formatValue(total)}
                </text>
              </>
            )}
          </svg>
        </div>

        <ul className="sm:col-span-6 space-y-2.5 text-xs">
          {slices.map((slice, idx) => (
            <li
              key={slice.label}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              className="flex items-center justify-between gap-3 rounded-lg px-2 py-1 hover:bg-stone-50 dark:hover:bg-stone-800/70"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="h-3 w-3 shrink-0 rounded-xs"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate font-medium text-stone-800 dark:text-stone-200">
                  {slice.label}
                </span>
              </span>
              <span className="tabular-nums font-semibold text-stone-700 dark:text-stone-300 shrink-0">
                {formatValue(slice.value)} ({slice.pct}%)
              </span>
            </li>
          ))}
        </ul>
      </div>
    </ChartFrame>
  );
}

export function LineChart({
  title,
  subtitle,
  data,
  formatValue = (v) => String(v),
  filename = 'grafico-linhas-zinc',
  areaGradient = false,
}: {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  formatValue?: (value: number) => string;
  filename?: string;
  areaGradient?: boolean;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const width = 640;
  const height = 240;
  const pad = { top: 28, right: 24, bottom: 38, left: 24 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  const points = data.map((item, idx) => {
    const x =
      data.length === 1
        ? pad.left + plotW / 2
        : pad.left + (idx / (data.length - 1)) * plotW;
    const y = pad.top + plotH - (item.value / maxVal) * plotH;
    return { ...item, x, y };
  });

  const linePath = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1]!.x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${points[0]!.x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      filename={filename}
      tableHeaders={['Período', 'Valor']}
      tableRows={data.map((d) => ({ label: d.label, values: [formatValue(d.value)] }))}
    >
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id="zincAmberArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
            </linearGradient>
          </defs>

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

          {areaGradient && areaPath && <path d={areaPath} fill="url(#zincAmberArea)" />}

          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {points.map((pt, idx) => (
            <g
              key={pt.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 7 : 5}
                fill="#ea580c"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={pt.x}
                y={pt.y - 11}
                textAnchor="middle"
                className="fill-stone-700 dark:fill-stone-300 text-[11px] font-semibold"
              >
                {formatValue(pt.value)}
              </text>
              <text
                x={pt.x}
                y={height - 10}
                textAnchor="middle"
                className="fill-stone-600 dark:fill-stone-400 text-[11px]"
              >
                {pt.label}
              </text>
            </g>
          ))}
        </svg>
        {hoveredIdx !== null && points[hoveredIdx] && (
          <div className="pointer-events-none absolute -top-2 right-2 rounded-xl border border-stone-200 bg-stone-900 px-3 py-1.5 text-xs text-white shadow-md dark:border-stone-700">
            <span className="font-semibold">{points[hoveredIdx]?.label}:</span>{' '}
            <span className="tabular-nums">
              {formatValue(points[hoveredIdx]?.value ?? 0)}
            </span>
          </div>
        )}
      </div>
    </ChartFrame>
  );
}

export function AreaGradientChart(props: {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  formatValue?: (value: number) => string;
  filename?: string;
}) {
  return <LineChart {...props} areaGradient />;
}

export function GoalGaugeChart({
  title,
  subtitle,
  current,
  target,
  formatValue = (v) => String(v),
  filename = 'medidor-meta-zinc',
}: {
  title: string;
  subtitle?: string;
  current: number;
  target: number;
  formatValue?: (value: number) => string;
  filename?: string;
}) {
  const safeTarget = Math.max(1, target);
  const ratio = Math.min(1, Math.max(0, current / safeTarget));
  const pct = Math.round((current / safeTarget) * 100);
  const radius = 84;
  const arcLength = Math.PI * radius;
  const progressLen = ratio * arcLength;

  return (
    <ChartFrame
      title={title}
      subtitle={subtitle}
      filename={filename}
      tableHeaders={['Indicador', 'Valor']}
      tableRows={[
        { label: 'Realizado', values: [formatValue(current)] },
        { label: 'Meta definida', values: [formatValue(target)] },
        { label: 'Atingimento', values: [`${pct}%`] },
      ]}
    >
      <div className="flex flex-col items-center">
        <svg
          viewBox="0 0 240 148"
          className="h-40 w-64"
          role="img"
          aria-label={title}
        >
          <path
            d="M 36 120 A 84 84 0 0 1 204 120"
            fill="none"
            stroke="currentColor"
            className="text-stone-200 dark:text-stone-800"
            strokeWidth="18"
            strokeLinecap="round"
          />
          <path
            d="M 36 120 A 84 84 0 0 1 204 120"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray={`${progressLen} ${arcLength}`}
          />
          <text
            x={120}
            y={96}
            textAnchor="middle"
            className="fill-stone-900 dark:fill-stone-100 text-2xl font-bold"
          >
            {pct}%
          </text>
          <text
            x={120}
            y={118}
            textAnchor="middle"
            className="fill-stone-500 dark:fill-stone-400 text-xs"
          >
            {formatValue(current)} de {formatValue(target)}
          </text>
        </svg>
      </div>
    </ChartFrame>
  );
}

export function SparklineChart({
  values,
  label,
  color = '#f59e0b',
}: {
  values: number[];
  label: string;
  color?: string;
}) {
  const width = 140;
  const height = 40;
  const maxVal = Math.max(1, ...values);
  const minVal = Math.min(0, ...values);
  const span = Math.max(1, maxVal - minVal);

  const path = values
    .map((val, idx) => {
      const x = values.length <= 1 ? width / 2 : (idx / (values.length - 1)) * (width - 8) + 4;
      const y = height - 6 - ((val - minVal) / span) * (height - 12);
      return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-10 w-36"
      role="img"
      aria-label={label}
    >
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
