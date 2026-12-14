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
      className="h-20 w-24 text-[#0099E5]"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="14"
        y="16"
        width="92"
        height="66"
        rx="12"
        className="fill-[#F4F7FA] stroke-[#CBD5E1] dark:fill-slate-900 dark:stroke-slate-700"
        strokeWidth="2"
      />
      {type === 'calendar' && (
        <>
          <path d="M14 34H106" className="stroke-[#CBD5E1] dark:stroke-slate-700" strokeWidth="2" />
          <circle cx="34" cy="25" r="3" className="fill-[#0099E5]" />
          <circle cx="86" cy="25" r="3" className="fill-[#0099E5]" />
          <rect x="30" y="45" width="22" height="14" rx="4" className="fill-[#0099E5]/25" />
          <rect x="60" y="45" width="28" height="6" rx="3" className="fill-slate-300 dark:fill-slate-700" />
          <rect x="60" y="55" width="18" height="4" rx="2" className="fill-slate-200 dark:fill-slate-800" />
        </>
      )}
      {type === 'kitchen' && (
        <>
          <circle cx="60" cy="48" r="20" className="fill-[#0099E5]/15 stroke-[#0099E5]" strokeWidth="2" />
          <path d="M48 48H72M60 36V60" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {type === 'document' && (
        <>
          <rect x="34" y="28" width="52" height="42" rx="6" className="fill-white stroke-[#0099E5] dark:fill-slate-900" strokeWidth="2" />
          <path d="M44 42H76M44 52H68" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </>
      )}
      {type === 'search' && (
        <>
          <circle cx="56" cy="47" r="14" className="fill-[#0099E5]/12 stroke-[#0099E5] dark:fill-[#0099E5]/20" strokeWidth="2.5" />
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
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[#CBD5E1] bg-[#F4F7FA]/80 px-6 py-8 text-center dark:border-slate-700 dark:bg-slate-900/50">
      <EmptyIllustration type={illustration} />
      <h3 className="mt-3 text-sm font-bold text-[#0B1E38] dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
        {description}
      </p>
      {(actionLabel || secondaryAction) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#007AB8] focus-visible:outline-2 focus-visible:outline-[#0099E5] whitespace-nowrap"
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
