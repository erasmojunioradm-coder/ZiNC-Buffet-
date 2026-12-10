import { useState } from 'react';
import {
  Bell,
  Compass,
  Contrast,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  User,
  UserCog,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { APP_INFO } from '@zinc/shared';
import { usePermissions } from '../../context/PermissionsContext';
import { useThemePreferences } from '../../context/ThemeContext';

export interface TopBarProps {
  onOpenMobileMenu: () => void;
  onOpenSearch: () => void;
  hasCompanyConfigured?: boolean;
}

export function TopBar({
  onOpenMobileMenu,
  onOpenSearch,
  hasCompanyConfigured = false,
}: TopBarProps) {
  const {
    theme,
    toggleTheme,
    fontSize,
    increaseFontSize,
    decreaseFontSize,
    highContrast,
    toggleHighContrast,
    reduceMotion,
    toggleReduceMotion,
  } = useThemePreferences();
  const { user, companySummary, logout } = usePermissions();

  const [openMenu, setOpenMenu] = useState<'notifications' | 'help' | 'user' | null>(null);

  const togglePopover = (key: 'notifications' | 'help' | 'user') => {
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-xs dark:border-stone-800 dark:bg-stone-950/95">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
        {/* Identificação visual do ZiNC Buffet */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menu lateral"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 lg:hidden dark:border-stone-800 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            {companySummary?.logoDataUrl ? (
              <img
                src={companySummary.logoDataUrl}
                alt={companySummary.tradeName}
                className="h-9 w-9 rounded-xl border border-stone-200 object-cover dark:border-stone-800"
              />
            ) : (
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-base font-extrabold text-stone-950 shadow-xs"
                aria-hidden="true"
              >
                Z
              </span>
            )}
            <span className="text-base font-bold tracking-tight text-stone-900 dark:text-stone-50">
              {companySummary?.tradeName || APP_INFO.name}
            </span>
          </Link>
        </div>

        {/* Busca global Ctrl+K */}
        <div className="flex-1 max-w-md hidden sm:block">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-11 w-full items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-3.5 text-sm text-stone-500 transition-colors hover:border-amber-400 hover:bg-white dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400 dark:hover:border-amber-700"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span className="truncate">Buscar funções, festas, clientes, cardápios...</span>
            </span>
            <kbd className="rounded-md border border-stone-300 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300 shrink-0">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Ações da barra superior */}
        <div className="flex items-center gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Abrir busca global"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-100 sm:hidden dark:border-stone-800 dark:text-stone-200"
          >
            <Search className="h-4 w-4" />
          </button>

          {/* Notificações */}
          <button
            type="button"
            onClick={() => togglePopover('notifications')}
            aria-label="Notificações"
            aria-expanded={openMenu === 'notifications'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <Bell className="h-4 w-4" />
          </button>

          {/* Ajuda (?) */}
          <button
            type="button"
            onClick={() => togglePopover('help')}
            aria-label="Ajuda e atalhos"
            aria-expanded={openMenu === 'help'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          {/* Menu do usuário autenticado */}
          <button
            type="button"
            onClick={() => togglePopover('user')}
            aria-expanded={openMenu === 'user'}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 text-sm font-medium text-stone-800 hover:bg-stone-100 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
          >
            {user?.photoDataUrl ? (
              <img
                src={user.photoDataUrl}
                alt={user.name}
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <User className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
            <span className="hidden md:inline max-w-[140px] truncate">
              {user ? user.name.split(' ')[0] : 'Conta'}
            </span>
          </button>

          {/* Popover Notificações */}
          {openMenu === 'notifications' && (
            <div className="absolute right-0 top-14 z-40 w-80 rounded-2xl border border-stone-200 bg-white p-4 shadow-xl dark:border-stone-800 dark:bg-stone-900">
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Avisos do ZiNC Buffet
              </p>
              <ul className="mt-3 space-y-2.5 text-xs">
                <li className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-stone-800 dark:bg-stone-950">
                  <p className="font-semibold text-stone-800 dark:text-stone-200">
                    {hasCompanyConfigured ? 'Cadastro da empresa ativo' : 'Configuração pendente'}
                  </p>
                  <p className="mt-0.5 text-stone-600 dark:text-stone-400">
                    {hasCompanyConfigured
                      ? `Empresa ${companySummary?.tradeName ?? 'ZiNC Buffet'} autenticada e auditada.`
                      : 'Complete o assistente inicial para liberar os módulos.'}
                  </p>
                </li>
                <li className="rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-stone-800 dark:bg-stone-950">
                  <p className="font-semibold text-stone-800 dark:text-stone-200">
                    Sessão protegida
                  </p>
                  <p className="mt-0.5 text-stone-600 dark:text-stone-400">
                    Conectado como {user?.name} ({user?.role.name}).
                  </p>
                </li>
              </ul>
            </div>
          )}

          {/* Popover Ajuda */}
          {openMenu === 'help' && (
            <div className="absolute right-0 top-14 z-40 w-80 rounded-2xl border border-stone-200 bg-white p-4 shadow-xl dark:border-stone-800 dark:bg-stone-900">
              <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                Ajuda rápida
              </p>
              <div className="mt-3 space-y-2">
                <Link
                  to="/?aba=onde-fica"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  <span>Onde fica cada função?</span>
                </Link>
                <Link
                  to="/administracao?aba=design-system"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 rounded-xl border border-stone-200 p-3 text-sm font-medium text-stone-800 hover:bg-stone-50 dark:border-stone-800 dark:text-stone-200 dark:hover:bg-stone-800"
                >
                  <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>Ver Design System e Gráficos</span>
                </Link>
              </div>
              <div className="mt-3 border-t border-stone-200 pt-3 text-xs text-stone-600 dark:border-stone-800 dark:text-stone-400 space-y-1">
                <p>Atalho de busca global: Ctrl+K</p>
                <p>Voltar ao início: Alt+H</p>
                <p>Abrir mapa de funções: Alt+F</p>
              </div>
            </div>
          )}

          {/* Popover Menu do Usuário & Acessibilidade */}
          {openMenu === 'user' && (
            <div className="absolute right-0 top-14 z-40 w-80 rounded-2xl border border-stone-200 bg-white p-4 shadow-xl dark:border-stone-800 dark:bg-stone-900 space-y-4">
              {user && (
                <div className="border-b border-stone-200 pb-3 dark:border-stone-800">
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                    {user.name}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                    {user.email} · {user.role.name}
                  </p>
                  <Link
                    to="/perfil"
                    onClick={() => setOpenMenu(null)}
                    className="mt-3 flex min-h-[40px] items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-200"
                  >
                    <UserCog className="h-4 w-4" aria-hidden="true" />
                    <span>Meu perfil e senha</span>
                  </Link>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                  Aparência e leitura
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
                  >
                    {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    <span>{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleHighContrast}
                    className={`flex min-h-[40px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      highContrast
                        ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                        : 'border-stone-200 text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-200'
                    }`}
                  >
                    <Contrast className="h-4 w-4" />
                    <span>Alto contraste</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between rounded-xl border border-stone-200 px-3 py-2 dark:border-stone-800">
                  <span className="text-xs font-medium text-stone-700 dark:text-stone-300">
                    Tamanho da letra ({fontSize === 'normal' ? 'Padrão' : fontSize === 'large' ? 'Grande' : 'Extra'})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={decreaseFontSize}
                      aria-label="Diminuir tamanho da letra"
                      className="rounded-lg border border-stone-300 px-2 py-1 text-xs font-bold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      onClick={increaseFontSize}
                      aria-label="Aumentar tamanho da letra"
                      className="rounded-lg border border-stone-300 px-2 py-1 text-xs font-bold hover:bg-stone-100 dark:border-stone-700 dark:hover:bg-stone-800"
                    >
                      A+
                    </button>
                  </div>
                </div>

                <label className="mt-2 flex cursor-pointer items-center justify-between rounded-xl border border-stone-200 px-3 py-2 text-xs font-medium text-stone-700 dark:border-stone-800 dark:text-stone-300">
                  <span>Reduzir movimento</span>
                  <input
                    type="checkbox"
                    checked={reduceMotion}
                    onChange={toggleReduceMotion}
                    className="accent-amber-500"
                  />
                </label>
              </div>

              {user && (
                <div className="border-t border-stone-200 pt-3 dark:border-stone-800">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      void logout();
                    }}
                    className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Sair da conta</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
