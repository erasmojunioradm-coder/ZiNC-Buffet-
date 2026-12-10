import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { APP_INFO, formatDateTimeBR } from '@zinc/shared';
import {
  CalendarDays,
  CalendarPlus,
  ChefHat,
  Compass,
  Database,
  FileSpreadsheet,
  HardDrive,
  Laptop,
  LayoutGrid,
  RefreshCw,
  Server,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  EmptyState,
  MenuCard,
  PageHeader,
  QuickActionTile,
  SectionCard,
  StatCard,
  StatusBadge,
} from '../components/ui';
import { MENU_REGISTRY } from '../config/menu-registry';
import { usePermissions } from '../context/PermissionsContext';
import { useThemePreferences } from '../context/ThemeContext';
import { resolveApiBaseUrl, type DesktopRuntimeInfo } from '../lib/desktop-bridge';

interface HealthResponse {
  status: 'ok' | 'error';
  app: string;
  productName: string;
  version: string;
  schemaVersion: string;
  database: {
    status: 'connected' | 'error';
    journalMode: string;
    path: string;
  };
  hasCompanyConfigured: boolean;
  isolation: string;
  timestamp: string;
}

export function HomePage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const { favorites, toggleFavorite, isFavorite } = useThemePreferences();
  const { hasPermission } = usePermissions();

  const [desktopInfo, setDesktopInfo] = useState<DesktopRuntimeInfo>({
    isDesktop: false,
    mode: 'browser',
    serverUrl: '',
    dataDir: null,
    platform: 'web',
  });

  useEffect(() => {
    let active = true;
    if (window.zincDesktop) {
      window.zincDesktop
        .getRuntimeInfo()
        .then((info) => {
          if (active) setDesktopInfo(info);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  const apiBase = resolveApiBaseUrl(desktopInfo.serverUrl);

  const healthQuery = useQuery<HealthResponse>({
    queryKey: ['system-health', apiBase],
    queryFn: async () => {
      const response = await fetch(`${apiBase}/health`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`Servidor respondeu com HTTP ${response.status}`);
      }
      return (await response.json()) as HealthResponse;
    },
    refetchInterval: 15000,
    retry: 1,
  });

  const favoriteMenus = MENU_REGISTRY.filter(
    (item) => favorites.includes(item.id) && hasPermission(item.permission),
  );

  const isConnected = healthQuery.isSuccess && healthQuery.data?.status === 'ok';

  return (
    <div className="space-y-8">
      {!embedded && (
        <PageHeader
          breadcrumbs={[{ label: 'ZiNC Buffet' }, { label: 'Hoje no Buffet' }]}
          title="Hoje no Buffet — Sistema funcionando — ZiNC Buffet"
          subtitle="Painel operacional exclusivo da ZiNC Buffet para acompanhar festas, propostas, produção da cozinha e saúde do banco de dados."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigate('/?aba=onde-fica')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
              >
                <Compass className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>Onde fica cada função?</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void healthQuery.refetch();
                }}
                disabled={healthQuery.isFetching}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-stone-950 shadow-xs hover:bg-amber-400 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-4 w-4 ${healthQuery.isFetching ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Atualizar status</span>
              </button>
            </div>
          }
        />
      )}

      {/* Atalhos rápidos principais */}
      <section aria-label="Atalhos rápidos do Buffet" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <QuickActionTile
          title="Novo Evento"
          subtitle="Agendar festa, data e quantidade de convidados"
          icon={CalendarPlus}
          to="/eventos?aba=agenda"
          tone="amber"
        />
        <QuickActionTile
          title="Agenda de Festas"
          subtitle="Calendário mensal, pré-reservas e conflitos"
          icon={CalendarDays}
          to="/eventos?aba=agenda"
          tone="orange"
        />
        <QuickActionTile
          title="Nova Proposta"
          subtitle="Montar orçamento de cardápio e enviar PDF"
          icon={FileSpreadsheet}
          to="/clientes?aba=propostas"
          tone="emerald"
        />
        <QuickActionTile
          title="Produção do Dia"
          subtitle="Fichas operacionais e checklist da cozinha"
          icon={ChefHat}
          to="/operacao?aba=cozinha"
          tone="stone"
        />
      </section>

      {/* Indicadores do Buffet e saúde real do servidor */}
      <section aria-label="Indicadores do ZiNC Buffet" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Status do servidor"
          value={isConnected ? 'Operacional' : healthQuery.isLoading ? 'Verificando' : 'Offline'}
          helper={`Versão v${healthQuery.data?.version ?? APP_INFO.version} · Esquema v${healthQuery.data?.schemaVersion ?? APP_INFO.schemaVersion}`}
          icon={Database}
          tone={isConnected ? 'success' : 'warning'}
        />
        <StatCard
          label="Festas agendadas (mês)"
          value={0}
          helper="Nenhuma festa cadastrada ainda"
          icon={CalendarDays}
          tone="amber"
        />
        <StatCard
          label="Contratos pendentes"
          value={0}
          helper="Aguardando implantação da Etapa 10"
          icon={FileSpreadsheet}
          tone="default"
        />
        <StatCard
          label="Última leitura do banco"
          value={
            healthQuery.data?.timestamp
              ? formatDateTimeBR(healthQuery.data.timestamp).split(' ')[1] ?? '—'
              : '—'
          }
          helper={`SQLite ${(healthQuery.data?.database.journalMode ?? 'wal').toUpperCase()} · Empresa única`}
          icon={HardDrive}
          tone="default"
        />
      </section>

      {/* Favoritos fixados pelo usuário */}
      <SectionCard
        title="Seus favoritos fixados"
        description="Fixe ou desafixe as telas que você mais usa no dia a dia do Buffet."
        actions={
          <button
            type="button"
            onClick={() => navigate('/administracao?aba=design-system')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>Ver Design System</span>
          </button>
        }
      >
        {favoriteMenus.length === 0 ? (
          <EmptyState
            illustration="search"
            title="Nenhum favorito fixado ainda"
            description="Abra a aba Onde fica cada função e clique na estrela para fixar suas rotinas principais aqui."
            actionLabel="Explorar funções"
            onAction={() => navigate('/?aba=onde-fica')}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {favoriteMenus.map((item) => (
              <MenuCard
                key={item.id}
                title={item.label}
                description={item.description}
                icon={item.icon}
                to={item.route}
                groupLabel={item.hubLabel}
                isFavorite={isFavorite(item.id)}
                onToggleFavorite={() => toggleFavorite(item.id)}
              />
            ))}
          </div>
        )}
      </SectionCard>

      {/* Operação de hoje e Conexão Desktop */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <SectionCard
            title="Eventos e entregas de hoje"
            description="Base limpa de produção: nenhum dado fictício é inserido no banco real."
          >
            <EmptyState
              illustration="calendar"
              title="Nenhuma festa programada para hoje"
              description="Assim que a Agenda de Festas e o módulo de Contratos estiverem cadastrados com eventos reais, as festas do dia aparecerão aqui."
              actionLabel="Abrir Design System"
              onAction={() => navigate('/administracao?aba=design-system')}
            />
          </SectionCard>
        </div>

        <div className="lg:col-span-5">
          <SectionCard
            title="Ambiente e conexão"
            description="Estado técnico da instalação exclusiva do ZiNC Buffet."
            actions={
              <StatusBadge
                label={isConnected ? 'Banco SQLite ativo' : 'Sem conexão'}
                variant={isConnected ? 'success' : 'danger'}
              />
            }
          >
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 dark:border-stone-800 dark:bg-stone-950">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  {desktopInfo.mode === 'server' ? (
                    <Server className="h-5 w-5" />
                  ) : desktopInfo.mode === 'client' ? (
                    <Laptop className="h-5 w-5" />
                  ) : (
                    <HardDrive className="h-5 w-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    {desktopInfo.isDesktop
                      ? `Modo Desktop: ${desktopInfo.mode === 'server' ? 'SERVIDOR' : 'CLIENTE'}`
                      : 'Modo Navegador (Desenvolvimento / Rede)'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600 dark:text-stone-400">
                    {desktopInfo.isDesktop
                      ? `Conectado em ${desktopInfo.serverUrl}`
                      : 'No aplicativo instalado (.exe ou .deb), o usuário escolhe na primeira execução se o computador é Servidor ou Cliente.'}
                  </p>
                </div>
              </div>

              {desktopInfo.isDesktop && window.zincDesktop && (
                <button
                  type="button"
                  onClick={() => {
                    void window.zincDesktop?.switchMode();
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  Trocar modo (Servidor / Cliente)
                </button>
              )}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
