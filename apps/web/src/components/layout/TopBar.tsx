import { useState } from 'react';
import {
  Bell,
  Building2,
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

  const activeCompanyName = companySummary?.tradeName || APP_INFO.name;

  return (
    <header className="z-30 shrink-0 border-b border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex h-[54px] items-center justify-between gap-4 px-4">
        {/* Identificação da marca + Badge Pill da empresa ativa */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menu lateral"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] text-[#0B1E38] hover:bg-[#F4F7FA] lg:hidden dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Menu className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <Link to="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            {companySummary?.logoDataUrl ? (
              <img
                src={companySummary.logoDataUrl}
                alt={activeCompanyName}
                className="h-8 w-8 rounded-lg border border-[#E2E8F0] object-cover dark:border-slate-700"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1E38] text-sm font-extrabold text-[#00D2FF] shadow-xs"
                aria-hidden="true"
              >
                Z
              </span>
            )}
            <span className="text-[15px] font-bold tracking-tight text-[#0B1E38] dark:text-slate-50">
              {APP_INFO.name}
            </span>
          </Link>

          <Link
            to="/administracao?aba=empresa"
            title="Configurações da empresa ativa"
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-[#F4F7FA] px-3 py-1 text-xs font-semibold text-[#0B1E38] transition-colors hover:border-[#0099E5] hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-[#0099E5] whitespace-nowrap shrink-0"
          >
            <Building2 className="h-3.5 w-3.5 text-[#0099E5] shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="max-w-[180px] truncate">{activeCompanyName}</span>
          </Link>
        </div>

        {/* Barra de busca rápida Ctrl+K estilo pílula */}
        <div className="hidden flex-1 max-w-md sm:block">
          <button
            type="button"
            onClick={onOpenSearch}
            className="flex h-9 w-full items-center justify-between gap-3 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-3.5 text-xs sm:text-sm text-[#64748B] transition-colors hover:border-[#0099E5] hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-[#0099E5]"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 text-[#0099E5] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate">Buscar funções, festas, clientes, cardápios...</span>
            </span>
            <kbd className="rounded-full border border-[#CBD5E1] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0B1E38] dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 shrink-0">
              Ctrl+K
            </kbd>
          </button>
        </div>

        {/* Botões de atalho limpos */}
        <div className="relative flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Abrir busca global"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0B1E38] hover:bg-[#F4F7FA] sm:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Search className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => togglePopover('notifications')}
            aria-label="Notificações"
            aria-expanded={openMenu === 'notifications'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0B1E38] transition-colors hover:border-[#CBD5E1] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Bell className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => togglePopover('help')}
            aria-label="Ajuda e atalhos"
            aria-expanded={openMenu === 'help'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0B1E38] transition-colors hover:border-[#CBD5E1] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <HelpCircle className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => togglePopover('user')}
            aria-expanded={openMenu === 'user'}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0B1E38] transition-colors hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            {user?.photoDataUrl ? (
              <img
                src={user.photoDataUrl}
                alt={user.name}
                className="h-6 w-6 rounded-full object-cover"
              />
            ) : (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0099E5]/10 text-[#0099E5]">
                <User className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              </span>
            )}
            <span className="hidden md:inline max-w-[130px] truncate">
              {user ? user.name.split(' ')[0] : 'Conta'}
            </span>
          </button>

          {/* Popover Notificações */}
          {openMenu === 'notifications' && (
            <div className="absolute right-0 top-11 z-40 w-80 rounded-[12px] border border-[#E2E8F0] bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                Avisos do ZiNC Buffet
              </p>
              <ul className="mt-3 space-y-2 text-xs">
                <li className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="font-semibold text-[#0B1E38] dark:text-slate-200">
                    {hasCompanyConfigured ? 'Cadastro da empresa ativo' : 'Configuração pendente'}
                  </p>
                  <p className="mt-0.5 text-[#64748B] dark:text-slate-400">
                    {hasCompanyConfigured
                      ? `Empresa ${activeCompanyName} autenticada e auditada.`
                      : 'Complete o assistente inicial para liberar os módulos.'}
                  </p>
                </li>
                <li className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="font-semibold text-[#0B1E38] dark:text-slate-200">
                    Sessão protegida
                  </p>
                  <p className="mt-0.5 text-[#64748B] dark:text-slate-400">
                    Conectado como {user?.name} ({user?.role.name}).
                  </p>
                </li>
              </ul>
            </div>
          )}

          {/* Popover Ajuda */}
          {openMenu === 'help' && (
            <div className="absolute right-0 top-11 z-40 w-80 rounded-[12px] border border-[#E2E8F0] bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm font-semibold text-[#0B1E38] dark:text-slate-100">
                Ajuda rápida
              </p>
              <div className="mt-3 space-y-2">
                <Link
                  to="/?aba=onde-fica"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 rounded-lg bg-[#0099E5]/10 p-2.5 text-sm font-semibold text-[#007AB8] hover:bg-[#0099E5]/15 dark:bg-[#0099E5]/20 dark:text-[#00D2FF]"
                >
                  <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Onde fica cada função?</span>
                </Link>
                <Link
                  to="/administracao?aba=design-system"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center gap-2.5 rounded-lg border border-[#E2E8F0] p-2.5 text-sm font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Sparkles className="h-4 w-4 text-[#0099E5]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Ver Design System e Gráficos</span>
                </Link>
              </div>
              <div className="mt-3 space-y-1 border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                <p>Atalho de busca global: Ctrl+K</p>
                <p>Voltar ao início: Alt+H</p>
                <p>Abrir mapa de funções: Alt+F</p>
              </div>
            </div>
          )}

          {/* Popover Menu do Usuário & Acessibilidade */}
          {openMenu === 'user' && (
            <div className="absolute right-0 top-11 z-40 w-80 space-y-3.5 rounded-[12px] border border-[#E2E8F0] bg-white p-4 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              {user && (
                <div className="border-b border-[#E2E8F0] pb-3 dark:border-slate-800">
                  <p className="truncate text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-[#64748B] dark:text-slate-400">
                    {user.email} · {user.role.name}
                  </p>
                  <Link
                    to="/perfil"
                    onClick={() => setOpenMenu(null)}
                    className="mt-2.5 flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5]/10 px-3 py-1.5 text-xs font-semibold text-[#007AB8] hover:bg-[#0099E5]/15 dark:bg-[#0099E5]/20 dark:text-[#00D2FF]"
                  >
                    <UserCog className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Meu perfil e senha</span>
                  </Link>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                  Aparência e leitura
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex min-h-[36px] items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    <span>{theme === 'dark' ? 'Tema claro' : 'Tema escuro'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleHighContrast}
                    className={`flex min-h-[36px] items-center justify-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                      highContrast
                        ? 'border-[#0099E5] bg-[#0099E5]/10 text-[#007AB8] dark:bg-[#0099E5]/20 dark:text-[#00D2FF]'
                        : 'border-[#CBD5E1] bg-white text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Contrast className="h-4 w-4" />
                    <span>Alto contraste</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-1.5 dark:border-slate-800">
                  <span className="text-xs font-medium text-[#0B1E38] dark:text-slate-300">
                    Tamanho da letra ({fontSize === 'normal' ? 'Padrão' : fontSize === 'large' ? 'Grande' : 'Extra'})
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={decreaseFontSize}
                      aria-label="Diminuir tamanho da letra"
                      className="rounded border border-[#CBD5E1] px-2 py-0.5 text-xs font-bold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      A−
                    </button>
                    <button
                      type="button"
                      onClick={increaseFontSize}
                      aria-label="Aumentar tamanho da letra"
                      className="rounded border border-[#CBD5E1] px-2 py-0.5 text-xs font-bold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      A+
                    </button>
                  </div>
                </div>

                <label className="mt-2 flex cursor-pointer items-center justify-between rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#0B1E38] dark:border-slate-800 dark:text-slate-300">
                  <span>Reduzir movimento</span>
                  <input
                    type="checkbox"
                    checked={reduceMotion}
                    onChange={toggleReduceMotion}
                    className="accent-[#0099E5]"
                  />
                </label>
              </div>

              {user && (
                <div className="border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      void logout();
                    }}
                    className="flex min-h-[36px] w-full items-center justify-center gap-2 rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-[#EF4444]/15 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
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
