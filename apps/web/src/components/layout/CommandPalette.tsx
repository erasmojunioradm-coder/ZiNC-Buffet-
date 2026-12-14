import { useEffect, useMemo, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MENU_REGISTRY } from '../../config/menu-registry';
import { usePermissions } from '../../context/PermissionsContext';

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

function CommandPaletteModal({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const { hasPermission } = usePermissions();
  const navigate = useNavigate();

  const items = useMemo(() => {
    const allowed = MENU_REGISTRY.filter((item) => hasPermission(item.permission));
    const q = query.trim().toLowerCase();
    if (!q) return allowed;
    return allowed.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(q)),
    );
  }, [query, hasPermission]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(Math.max(0, items.length - 1), prev + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' && items[selectedIndex]) {
        e.preventDefault();
        navigate(items[selectedIndex]!.route);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [items, selectedIndex, navigate, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0B1E38]/60 p-4 pt-16 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Busca global do ZiNC Buffet"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-4 py-3 dark:border-slate-800">
          <Search className="h-5 w-5 text-[#0099E5]" strokeWidth={1.75} aria-hidden="true" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Buscar funções, agenda de festas, clientes, insumos, cardápios ou contratos..."
            aria-label="Buscar no ZiNC Buffet"
            className="w-full bg-transparent text-sm text-[#0B1E38] placeholder:text-[#64748B] focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0B1E38] dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[#64748B] dark:text-slate-400">
              Nenhuma função encontrada para &ldquo;{query}&rdquo;. Tente outro termo como
              &ldquo;festas&rdquo;, &ldquo;cardápio&rdquo;, &ldquo;contrato&rdquo; ou
              &ldquo;pix&rdquo;.
            </div>
          ) : (
            <ul role="listbox" className="space-y-1">
              {items.map((item, idx) => {
                const Icon = item.icon;
                const isSelected = idx === selectedIndex;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedIndex(idx)}
                      onClick={() => {
                        navigate(item.route);
                        onClose();
                      }}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3.5 py-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#0099E5]/10 text-[#0B1E38] dark:bg-[#0099E5]/20 dark:text-slate-50'
                          : 'text-[#0B1E38]/85 hover:bg-[#F4F7FA] dark:text-slate-200 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0099E5]/12 text-[#0099E5] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]">
                          <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{item.label}</p>
                          <p className="truncate text-xs text-[#64748B] dark:text-slate-400">
                            {item.hubLabel} · {item.description}
                          </p>
                        </div>
                      </div>
                      <CornerDownLeft
                        className={`h-4 w-4 shrink-0 ${
                          isSelected ? 'text-[#0099E5]' : 'text-slate-300 dark:text-slate-700'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#E2E8F0] bg-[#F4F7FA] px-4 py-2 text-xs text-[#64748B] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
          <span>Use ↑ ↓ para navegar · Enter para abrir · Esc para fechar</span>
          <span>Fonte única: ZiNC Buffet</span>
        </div>
      </div>
    </div>
  );
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  if (!open) return null;
  return <CommandPaletteModal onClose={onClose} />;
}
