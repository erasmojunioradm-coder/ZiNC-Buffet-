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
    text: 'text-[#64748B] dark:text-slate-300',
    icon: Clock,
  },
  amber: {
    text: 'text-[#B45309] dark:text-[#FBBF24]',
    icon: Clock,
  },
  success: {
    text: 'text-[#059669] dark:text-[#34D399]',
    icon: CheckCircle2,
  },
  warning: {
    text: 'text-[#D97706] dark:text-[#FBBF24]',
    icon: AlertCircle,
  },
  danger: {
    text: 'text-[#DC2626] dark:text-[#F87171]',
    icon: XCircle,
  },
  info: {
    text: 'text-[#007AB8] dark:text-[#00D2FF]',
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
