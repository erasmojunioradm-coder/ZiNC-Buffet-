import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import {
  SIDEBAR_NAV_ITEMS,
  type BadgeCounterKey,
} from '../../config/menu-registry';
import { usePermissions } from '../../context/PermissionsContext';
import { useThemePreferences } from '../../context/ThemeContext';

export interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  badges?: Partial<Record<BadgeCounterKey, number>>;
}

export function Sidebar({ mobileOpen, onCloseMobile, badges = {} }: SidebarProps) {
  const { sidebarCollapsed, toggleSidebarCollapsed } = useThemePreferences();
  const { hasPermission } = usePermissions();

  const visibleItems = SIDEBAR_NAV_ITEMS.filter((item) =>
    item.anyOfPermissions.some((perm) => hasPermission(perm)),
  );

  const navContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <nav aria-label="Seções principais" className="px-3 py-4">
        <ul className="space-y-1.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const badgeCount = item.badgeKey ? (badges[item.badgeKey] ?? 0) : 0;
            return (
              <li key={item.id}>
                <NavLink
                  to={item.route}
                  end={item.route === '/'}
                  onClick={onCloseMobile}
                  title={collapsed ? `${item.label} — ${item.description}` : item.description}
                  className={({ isActive }) =>
                    `flex min-h-[44px] items-center gap-3 rounded-xl py-2.5 text-sm font-medium transition-colors ${
                      collapsed ? 'justify-center px-0' : 'justify-between px-3'
                    } ${
                      isActive
                        ? 'bg-amber-500 text-stone-950 font-semibold shadow-xs'
                        : 'text-stone-700 hover:bg-stone-100 hover:text-stone-950 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-stone-50'
                    }`
                  }
                >
                  <span className={`flex items-center gap-3 min-w-0 ${collapsed ? 'justify-center' : ''}`}>
                    <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && badgeCount > 0 && (
                    <span className="font-mono text-xs font-bold tabular-nums opacity-85">
                      {badgeCount}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="hidden lg:block border-t border-stone-200 p-3 dark:border-stone-800">
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Recolher menu</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Menu lateral fixo no desktop (máximo 8 itens, aberto e recolhido) */}
      <aside
        aria-label="Menu principal do ZiNC Buffet"
        className={`hidden lg:flex shrink-0 flex-col border-r border-stone-200 bg-white transition-all duration-200 dark:border-stone-800 dark:bg-stone-950 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        {navContent(sidebarCollapsed)}
      </aside>

      {/* Gaveta lateral em tablet/celular */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <div
            className="fixed inset-0 bg-stone-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-950">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3 dark:border-stone-800">
              <span className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Menu — ZiNC Buffet
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Fechar menu"
                className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {navContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
