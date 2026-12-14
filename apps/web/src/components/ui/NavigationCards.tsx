import { type ReactNode } from 'react';
import { ArrowRight, Star, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface MenuCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  to: string;
  groupLabel?: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  actionLabel?: string;
}

export function MenuCard({
  title,
  description,
  icon: Icon,
  to,
  groupLabel,
  isFavorite,
  onToggleFavorite,
  actionLabel = 'Abrir',
}: MenuCardProps) {
  return (
    <div className="flex flex-col justify-between rounded-[12px] border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(11,30,56,0.04)] transition-colors hover:border-[#0099E5]/60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#0099E5]">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0099E5]/10 text-[#0099E5] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]">
            <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
          </div>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? `Remover ${title} dos favoritos` : `Fixar ${title} nos favoritos`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0099E5] dark:hover:bg-slate-800"
            >
              <Star
                className={`h-4 w-4 ${isFavorite ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
        {groupLabel && (
          <p className="mt-2.5 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
            {groupLabel}
          </p>
        )}
        <h3 className="mt-1 text-sm font-bold text-[#0B1E38] dark:text-slate-100">
          {title}
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
          {description}
        </p>
      </div>

      <div className="mt-3 border-t border-[#E2E8F0] pt-2.5 dark:border-slate-800">
        <Link
          to={to}
          className="inline-flex min-h-[32px] items-center gap-1.5 text-xs font-semibold text-[#0099E5] hover:text-[#007AB8] dark:text-[#00D2FF]"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

export interface QuickActionTileProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  to: string;
  tone?: 'primary' | 'amber' | 'orange' | 'emerald' | 'stone';
  badge?: ReactNode;
}

const TILE_TONE: Record<NonNullable<QuickActionTileProps['tone']>, string> = {
  primary:
    'border-[#E2E8F0] bg-white hover:border-[#0099E5] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#0099E5]',
  amber:
    'border-[#E2E8F0] bg-white hover:border-[#0099E5] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#0099E5]',
  orange:
    'border-[#E2E8F0] bg-white hover:border-[#0B1E38] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#00D2FF]',
  emerald:
    'border-[#E2E8F0] bg-white hover:border-[#10B981] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#10B981]',
  stone:
    'border-[#E2E8F0] bg-white hover:border-[#0099E5] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#0099E5]',
};

const ICON_TONE: Record<NonNullable<QuickActionTileProps['tone']>, string> = {
  primary: 'bg-[#0099E5] text-white',
  amber: 'bg-[#0099E5] text-white',
  orange: 'bg-[#0B1E38] text-[#00D2FF]',
  emerald: 'bg-[#10B981] text-white',
  stone: 'bg-[#15345E] text-white dark:bg-slate-700',
};

export function QuickActionTile({
  title,
  subtitle,
  icon: Icon,
  to,
  tone = 'primary',
  badge,
}: QuickActionTileProps) {
  return (
    <Link
      to={to}
      className={`group flex min-h-[96px] flex-col justify-between rounded-[12px] border p-4 shadow-[0_1px_3px_rgba(11,30,56,0.04)] transition-all hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#0099E5] ${TILE_TONE[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg shadow-xs ${ICON_TONE[tone]}`}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
        </div>
        {badge}
      </div>
      <div className="mt-3">
        <p className="text-sm font-bold text-[#0B1E38] group-hover:text-[#0099E5] dark:text-slate-50 dark:group-hover:text-[#00D2FF]">
          {title}
        </p>
        <p className="mt-0.5 truncate text-xs text-[#64748B] dark:text-slate-400">{subtitle}</p>
      </div>
    </Link>
  );
}
