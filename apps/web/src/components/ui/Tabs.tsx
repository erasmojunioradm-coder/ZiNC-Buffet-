import { type ReactNode } from 'react';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  content: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
}

export function Tabs({ items, activeId, onChange }: TabsProps) {
  const activeItem = items.find((item) => item.id === activeId) ?? items[0];

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Seções"
        className="flex flex-wrap items-center gap-1 rounded-xl border border-stone-200 bg-stone-100 p-1 dark:border-stone-800 dark:bg-stone-900"
      >
        {items.map((item) => {
          const isActive = item.id === activeItem?.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(item.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white text-stone-950 shadow-xs dark:bg-stone-800 dark:text-stone-50'
                  : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100'
              }`}
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span className="text-xs tabular-nums text-stone-500 dark:text-stone-400">
                  ({item.count})
                </span>
              )}
            </button>
          );
        })}
      </div>
      {activeItem && (
        <div role="tabpanel" className="focus:outline-none">
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
