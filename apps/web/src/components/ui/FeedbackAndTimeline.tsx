export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-lg bg-stone-200/80 dark:bg-stone-800 ${className}`}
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
    <ol className="space-y-4">
      {events.map((ev, index) => {
        const isLast = index === events.length - 1;
        return (
          <li key={ev.id} className="relative flex gap-4">
            <div className="flex flex-col items-center">
              <span
                className={`mt-1 h-3 w-3 shrink-0 rounded-full border-2 ${
                  ev.state === 'done'
                    ? 'border-emerald-600 bg-emerald-500'
                    : ev.state === 'active'
                      ? 'border-amber-600 bg-amber-500'
                      : 'border-stone-400 bg-white dark:border-stone-600 dark:bg-stone-900'
                }`}
              />
              {!isLast && (
                <span className="mt-1 w-px flex-1 bg-stone-200 dark:bg-stone-800" />
              )}
            </div>
            <div className="pb-4 min-w-0">
              <p className="font-mono text-xs font-semibold tabular-nums text-stone-500 dark:text-stone-400">
                {ev.time}
              </p>
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                {ev.title}
              </p>
              {ev.description && (
                <p className="mt-0.5 text-sm text-stone-600 dark:text-stone-400">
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
