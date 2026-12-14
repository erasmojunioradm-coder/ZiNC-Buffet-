import { type LucideIcon } from 'lucide-react';

export interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'primary' | 'amber' | 'success' | 'warning' | 'danger';
}

const TONE_ICON_STYLE: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'bg-[#0099E5]/10 text-[#0099E5] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]',
  primary: 'bg-[#0099E5]/12 text-[#0099E5] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]',
  amber: 'bg-[#F59E0B]/15 text-[#B45309] dark:bg-amber-950/70 dark:text-[#FBBF24]',
  success: 'bg-[#10B981]/12 text-[#059669] dark:bg-emerald-950/70 dark:text-[#34D399]',
  warning: 'bg-[#F59E0B]/15 text-[#B45309] dark:bg-amber-950/70 dark:text-[#FBBF24]',
  danger: 'bg-[#EF4444]/12 text-[#DC2626] dark:bg-red-950/70 dark:text-[#F87171]',
};

export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = 'default',
}: StatCardProps) {
  return (
    <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">{label}</p>
          <p className="text-xl font-bold tracking-tight tabular-nums text-[#0B1E38] dark:text-slate-50">
            {value}
          </p>
          {helper && (
            <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">{helper}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${TONE_ICON_STYLE[tone]}`}
          >
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
