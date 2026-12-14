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
  fillViewport?: boolean;
}

export function Tabs({ items, activeId, onChange, fillViewport = false }: TabsProps) {
  const activeItem = items.find((item) => item.id === activeId) ?? items[0];

  return (
    <div className={fillViewport ? 'flex min-h-0 flex-1 flex-col gap-3' : 'space-y-3'}>
      <div
        role="tablist"
        aria-label="Seções"
        className={`flex flex-wrap items-center gap-1 rounded-[10px] border border-[#E2E8F0] bg-[#F1F5F9] p-1 dark:border-slate-800 dark:bg-slate-900 ${
          fillViewport ? 'shrink-0' : ''
        }`}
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
              className={`inline-flex min-h-[34px] items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'border-b-2 border-[#0099E5] bg-white font-semibold text-[#0B1E38] shadow-xs dark:bg-slate-800 dark:text-slate-50'
                  : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span
                  className={`text-xs tabular-nums ${
                    isActive
                      ? 'font-semibold text-[#0099E5] dark:text-[#00D2FF]'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  ({item.count})
                </span>
              )}
            </button>
          );
        })}
      </div>
      {activeItem && (
        <div
          role="tabpanel"
          className={`focus:outline-none ${
            fillViewport ? 'min-h-0 flex-1 overflow-y-auto pr-1' : ''
          }`}
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}
