import { type ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryAction?: ReactNode;
  illustration?: 'calendar' | 'document' | 'kitchen' | 'search';
}

function EmptyIllustration({ type }: { type: NonNullable<EmptyStateProps['illustration']> }) {
  return (
    <svg
      viewBox="0 0 120 96"
      className="h-24 w-30 text-amber-500/85"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="14"
        y="16"
        width="92"
        height="66"
        rx="14"
        className="fill-amber-50 stroke-amber-300 dark:fill-amber-950/30 dark:stroke-amber-800"
        strokeWidth="2"
      />
      {type === 'calendar' && (
        <>
          <path d="M14 34H106" className="stroke-amber-300 dark:stroke-amber-800" strokeWidth="2" />
          <circle cx="34" cy="25" r="3" className="fill-amber-500" />
          <circle cx="86" cy="25" r="3" className="fill-amber-500" />
          <rect x="30" y="45" width="22" height="14" rx="4" className="fill-amber-400/40" />
          <rect x="60" y="45" width="28" height="6" rx="3" className="fill-stone-300 dark:fill-stone-700" />
          <rect x="60" y="55" width="18" height="4" rx="2" className="fill-stone-200 dark:fill-stone-800" />
        </>
      )}
      {type === 'kitchen' && (
        <>
          <circle cx="60" cy="48" r="20" className="fill-amber-400/25 stroke-amber-500" strokeWidth="2" />
          <path d="M48 48H72M60 36V60" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {type === 'document' && (
        <>
          <rect x="34" y="28" width="52" height="42" rx="6" className="fill-white stroke-amber-400 dark:fill-stone-900" strokeWidth="2" />
          <path d="M44 42H76M44 52H68" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {type === 'search' && (
        <>
          <circle cx="56" cy="47" r="14" className="stroke-amber-500 fill-amber-100/50 dark:fill-amber-900/30" strokeWidth="2.5" />
          <path d="M66 57L76 67" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryAction,
  illustration = 'calendar',
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-stone-300 bg-stone-50/70 px-6 py-10 text-center dark:border-stone-700 dark:bg-stone-900/50">
      <EmptyIllustration type={illustration} />
      <h3 className="mt-4 text-base font-semibold text-stone-900 dark:text-stone-100">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-600 dark:text-stone-400">
        {description}
      </p>
      {(actionLabel || secondaryAction) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="min-h-[44px] rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-stone-950 shadow-xs transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-amber-600 whitespace-nowrap"
            >
              {actionLabel}
            </button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
