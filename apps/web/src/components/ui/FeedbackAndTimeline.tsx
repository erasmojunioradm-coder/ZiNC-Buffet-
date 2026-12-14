export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-slate-200/80 dark:bg-slate-800 ${className}`}
    />
  );
}

export interface TimelineEvent {
  id: string;
  time: string;
  title: string;
  description?: string;
  state?: 'done' | 'active' | 'upcoming';
}

export function Timeline({ events }: { events: TimelineEvent[] }) {
  return (
    <ol className="space-y-3">
      {events.map((ev, index) => {
        const isLast = index === events.length - 1;
        return (
          <li key={ev.id} className="relative flex gap-3.5">
            <div className="flex flex-col items-center">
              <span
                className={`mt-1 h-3 w-3 shrink-0 rounded-full border-2 ${
                  ev.state === 'done'
                    ? 'border-[#10B981] bg-[#10B981]'
                    : ev.state === 'active'
                      ? 'border-[#0099E5] bg-[#0099E5]'
                      : 'border-[#CBD5E1] bg-white dark:border-slate-600 dark:bg-slate-900'
                }`}
              />
              {!isLast && (
                <span className="mt-1 w-px flex-1 bg-[#E2E8F0] dark:bg-slate-800" />
              )}
            </div>
            <div className="min-w-0 pb-3">
              <p className="font-mono text-xs font-semibold tabular-nums text-[#64748B] dark:text-slate-400">
                {ev.time}
              </p>
              <p className="text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                {ev.title}
              </p>
              {ev.description && (
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  {ev.description}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
