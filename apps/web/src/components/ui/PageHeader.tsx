import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, breadcrumbs, actions }: PageHeaderProps) {
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-[#E2E8F0] pb-2.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1 space-y-0.5">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav
            aria-label="Caminho da página"
            className="flex flex-wrap items-center gap-1 text-[11px] leading-tight text-[#64748B] dark:text-slate-400"
          >
            {breadcrumbs.map((crumb, idx) => (
              <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1">
                {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-400" aria-hidden="true" />}
                {crumb.to ? (
                  <Link
                    to={crumb.to}
                    className="transition-colors hover:text-[#0099E5] dark:hover:text-[#00D2FF]"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="font-medium text-[#0B1E38] dark:text-slate-300">
                    {crumb.label}
                  </span>
                )}
              </span>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
          <h1 className="text-lg font-bold tracking-tight text-[#0B1E38] sm:text-xl text-balance dark:text-slate-50">
            {title}
          </h1>
          {subtitle && (
            <p className="max-w-3xl truncate text-xs text-[#64748B] dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
