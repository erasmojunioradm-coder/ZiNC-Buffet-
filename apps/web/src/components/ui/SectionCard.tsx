import { type ReactNode } from 'react';

export interface SectionCardProps {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className = '',
}: SectionCardProps) {
  return (
    <section
      className={`rounded-[12px] border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      {(title || description || actions) && (
        <div className="mb-3 flex flex-col gap-2 border-b border-[#E2E8F0] pb-2.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-0.5">
            {title && (
              <h2 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                {title}
              </h2>
            )}
            {description && (
              <p className="text-xs text-[#64748B] dark:text-slate-400">{description}</p>
            )}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
