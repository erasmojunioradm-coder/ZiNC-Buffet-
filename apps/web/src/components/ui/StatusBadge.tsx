import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
  type LucideIcon,
} from 'lucide-react';

export type StatusVariant = 'neutral' | 'amber' | 'success' | 'warning' | 'danger' | 'info';

export interface StatusBadgeProps {
  label: string;
  variant?: StatusVariant;
  icon?: LucideIcon;
}

const VARIANT_STYLES: Record<
  StatusVariant,
  { text: string; icon: LucideIcon }
> = {
  neutral: {
    text: 'text-stone-700 dark:text-stone-300',
    icon: Clock,
  },
  amber: {
    text: 'text-amber-700 dark:text-amber-400',
    icon: Clock,
  },
  success: {
    text: 'text-emerald-700 dark:text-emerald-400',
    icon: CheckCircle2,
  },
  warning: {
    text: 'text-orange-700 dark:text-orange-400',
    icon: AlertCircle,
  },
  danger: {
    text: 'text-red-700 dark:text-red-400',
    icon: XCircle,
  },
  info: {
    text: 'text-sky-700 dark:text-sky-400',
    icon: Info,
  },
};

export function StatusBadge({
  label,
  variant = 'neutral',
  icon,
}: StatusBadgeProps) {
  const style = VARIANT_STYLES[variant];
  const Icon = icon ?? style.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${style.text}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
