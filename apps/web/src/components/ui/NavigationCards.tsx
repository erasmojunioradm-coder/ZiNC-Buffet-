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
    <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 transition-colors hover:border-amber-300 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-amber-700">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? `Remover ${title} dos favoritos` : `Fixar ${title} nos favoritos`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-amber-600 dark:hover:bg-stone-800"
            >
              <Star
                className={`h-4 w-4 ${isFavorite ? 'fill-amber-500 text-amber-500' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
        {groupLabel && (
          <p className="mt-3 text-xs font-medium text-stone-500 dark:text-stone-400">
            {groupLabel}
          </p>
        )}
        <h3 className="mt-1 text-base font-semibold text-stone-900 dark:text-stone-100">
          {title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-stone-600 dark:text-stone-400">
          {description}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-stone-100 dark:border-stone-800">
        <Link
          to={to}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-amber-700 hover:text-orange-600 dark:text-amber-400 dark:hover:text-amber-300"
        >
          <span>{actionLabel}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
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
  tone?: 'amber' | 'orange' | 'emerald' | 'stone';
  badge?: ReactNode;
}

const TILE_TONE: Record<NonNullable<QuickActionTileProps['tone']>, string> = {
  amber:
    'from-amber-400/20 to-orange-400/10 border-amber-200 hover:border-amber-400 dark:border-amber-900/60 dark:from-amber-950/50 dark:to-orange-950/30',
  orange:
    'from-orange-400/20 to-amber-400/10 border-orange-200 hover:border-orange-400 dark:border-orange-900/60 dark:from-orange-950/50 dark:to-amber-950/30',
  emerald:
    'from-emerald-400/15 to-teal-400/10 border-emerald-200 hover:border-emerald-400 dark:border-emerald-900/60 dark:from-emerald-950/40 dark:to-teal-950/20',
  stone:
    'from-stone-200/50 to-stone-100/40 border-stone-200 hover:border-stone-400 dark:border-stone-800 dark:from-stone-900 dark:to-stone-900',
};

const ICON_TONE: Record<NonNullable<QuickActionTileProps['tone']>, string> = {
  amber: 'bg-amber-500 text-stone-950',
  orange: 'bg-orange-500 text-white',
  emerald: 'bg-emerald-600 text-white',
  stone: 'bg-stone-800 text-white dark:bg-stone-700',
};

export function QuickActionTile({
  title,
  subtitle,
  icon: Icon,
  to,
  tone = 'amber',
  badge,
}: QuickActionTileProps) {
  return (
    <Link
      to={to}
      className={`group flex min-h-[112px] flex-col justify-between rounded-2xl border bg-gradient-to-br p-5 transition-all hover:shadow-sm focus-visible:outline-2 focus-visible:outline-amber-500 ${TILE_TONE[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl shadow-xs ${ICON_TONE[tone]}`}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        {badge}
      </div>
      <div className="mt-4">
        <p className="text-base font-bold text-stone-900 group-hover:text-amber-800 dark:text-stone-50 dark:group-hover:text-amber-300">
          {title}
        </p>
        <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-400">{subtitle}</p>
      </div>
    </Link>
  );
}
