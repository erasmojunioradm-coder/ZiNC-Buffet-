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
    <div className="flex h-full flex-col justify-between overflow-hidden">
      <nav aria-label="Seções principais" className="px-2.5 py-3">
        <ul className="space-y-1">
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
                    `flex min-h-[38px] items-center gap-3 rounded-lg py-2 text-[13px] transition-colors ${
                      collapsed ? 'justify-center px-0' : 'justify-between px-3'
                    } ${
                      isActive
                        ? 'border-l-[3px] border-[#00D2FF] bg-[#15345E] font-semibold text-white'
                        : 'border-l-[3px] border-transparent font-medium text-[#E2E8F0]/85 hover:bg-[#15345E]/60 hover:text-white'
                    }`
                  }
                >
                  <span className={`flex min-w-0 items-center gap-3 ${collapsed ? 'justify-center' : ''}`}>
                    <Icon
                      className="h-[18px] w-[18px] shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && badgeCount > 0 && (
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#00D2FF]">
                      {badgeCount}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="hidden border-t border-[#15345E] p-2.5 lg:block">
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-lg border border-[#1E3F6B] bg-[#15345E]/70 px-3 py-1.5 text-xs font-semibold text-[#E2E8F0] transition-colors hover:bg-[#15345E] hover:text-white"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <>
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Recolher menu</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Menu lateral fixo no desktop (230px aberto / 68px recolhido, máximo 8 itens) */}
      <aside
        aria-label="Menu principal do ZiNC Buffet"
        className={`hidden h-full shrink-0 flex-col overflow-hidden border-r border-[#15345E] bg-[#0B1E38] text-[#E2E8F0] transition-all duration-200 lg:flex ${
          sidebarCollapsed ? 'w-[68px]' : 'w-[230px]'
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
            className="fixed inset-0 bg-[#0B1E38]/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-10 flex h-full w-64 max-w-[85vw] flex-col border-r border-[#15345E] bg-[#0B1E38] text-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#15345E] px-4 py-3">
              <span className="text-sm font-bold text-white">Menu — ZiNC Buffet</span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Fechar menu"
                className="rounded-lg p-1.5 text-[#E2E8F0]/80 hover:bg-[#15345E] hover:text-white"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            {navContent(false)}
          </aside>
        </div>
      )}
    </>
  );
}
