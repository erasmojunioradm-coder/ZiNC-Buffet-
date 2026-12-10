import { type LucideIcon } from 'lucide-react';

export interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'amber' | 'success' | 'warning' | 'danger';
}

const TONE_ICON_STYLE: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  warning: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300',
  danger: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300',
};

export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = 'default',
}: StatCardProps) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">{label}</p>
          <p className="text-2xl font-bold tracking-tight tabular-nums text-stone-900 dark:text-stone-50">
            {value}
          </p>
          {helper && (
            <p className="text-xs text-stone-500 dark:text-stone-400">{helper}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${TONE_ICON_STYLE[tone]}`}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
