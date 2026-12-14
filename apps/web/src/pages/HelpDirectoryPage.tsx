import { useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  EmptyState,
  InlineHelp,
  MenuCard,
  PageHeader,
  SectionCard,
} from '../components/ui';
import { MENU_REGISTRY, SIDEBAR_NAV_ITEMS } from '../config/menu-registry';
import {
  BUFFET_PROFILES,
  usePermissions,
  type ProfilePreviewId,
} from '../context/PermissionsContext';
import { useThemePreferences } from '../context/ThemeContext';

const TOUR_STEPS: Record<
  ProfilePreviewId,
  Array<{ step: string; detail: string; route: string }>
> = {
  dono: [
    {
      step: '1. Conferir dados do ZiNC Buffet',
      detail: 'Cadastre CNPJ, logotipo, endereço e chave Pix da empresa.',
      route: '/administracao?aba=empresa',
    },
    {
      step: '2. Criar perfis e usuários da equipe',
      detail: 'Defina quem acessa Comercial, Cozinha, Estoque e Financeiro.',
      route: '/administracao?aba=usuarios',
    },
    {
      step: '3. Acompanhar Agenda e Fechamentos',
      detail: 'Confira festas confirmadas, DRE e demonstrativo da parceria.',
      route: '/financeiro?aba=fechamento',
    },
  ],
  comercial: [
    {
      step: '1. Registrar novo interessado no CRM',
      detail: 'Anote data pretendida da festa, tipo de evento e convidados.',
      route: '/eventos?aba=crm',
    },
    {
      step: '2. Montar proposta com PDF do Buffet',
      detail: 'Selecione o pacote de cardápio e gere ou anexe o orçamento.',
      route: '/clientes?aba=propostas',
    },
    {
      step: '3. Converter em contrato e confirmar agenda',
      detail: 'Envie para assinatura digital sem precisar redigitar os dados.',
      route: '/clientes?aba=contratos',
    },
  ],
  financeiro: [
    {
      step: '1. Lançar recebimentos e parcelas do cliente',
      detail: 'Anexe comprovantes de Pix, transferência ou maquininha.',
      route: '/financeiro?aba=contas',
    },
    {
      step: '2. Conferir maquininhas e taxas',
      detail: 'Selecione a SumUp ou outro terminal cadastrado para calcular o líquido.',
      route: '/financeiro?aba=pagamentos',
    },
    {
      step: '3. Fechar evento e gerar relatórios',
      detail: 'Emita o Fechamento Geral ZiNC e o Demonstrativo da Parceria.',
      route: '/financeiro?aba=fechamento',
    },
  ],
  chef: [
    {
      step: '1. Revisar fichas técnicas e cardápios',
      detail: 'Confira rendimento por porção e consumo médio por convidado.',
      route: '/cardapios?aba=cardapios',
    },
    {
      step: '2. Gerar lista de compras agrupada',
      detail: 'Some os ingredientes de todas as festas da semana descontando estoque.',
      route: '/cardapios?aba=compras',
    },
    {
      step: '3. Imprimir ficha operacional da cozinha',
      detail: 'Acompanhe cardápio, bolo, doces, restrições e checklist D-1 / Dia D.',
      route: '/operacao?aba=cozinha',
    },
  ],
  estoquista: [
    {
      step: '1. Conferir validades e estoque mínimo',
      detail: 'Priorize lotes pelo vencimento (FEFO) na câmara fria e despensa.',
      route: '/cardapios?aba=estoque',
    },
    {
      step: '2. Separar insumos por festa',
      detail: 'Reserve quantidades para cada evento evitando consumo duplicado.',
      route: '/operacao?aba=cozinha',
    },
    {
      step: '3. Receber compras de fornecedores',
      detail: 'Registre entradas parciais ou totais atualizando saldo e contas a pagar.',
      route: '/cardapios?aba=compras',
    },
  ],
  salao: [
    {
      step: '1. Consultar escala da equipe',
      detail: 'Escale garçons, copeiros, churrasqueiro e bartender sem conflito de horário.',
      route: '/operacao?aba=equipe',
    },
    {
      step: '2. Conferir logística e checklist de carga',
      detail: 'Confira rechauds, louças, bebidas e horários de montagem no local.',
      route: '/operacao?aba=logistica',
    },
    {
      step: '3. Acompanhar timeline do Dia D',
      detail: 'Registre presença da equipe e retorno de equipamentos pós-festa.',
      route: '/eventos?aba=agenda',
    },
  ],
};

export function HelpDirectoryPage({ embedded = false }: { embedded?: boolean }) {
  const [query, setQuery] = useState('');
  const [tourProfile, setTourProfile] = useState<ProfilePreviewId>('dono');
  const { hasPermission } = usePermissions();
  const { isFavorite, toggleFavorite } = useThemePreferences();

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SIDEBAR_NAV_ITEMS.map((hub) => ({
      id: hub.id,
      label: hub.label,
      items: MENU_REGISTRY.filter((item) => {
        if (item.hub !== hub.id || !hasPermission(item.permission)) {
          return false;
        }
        if (!q) return true;
        return (
          item.label.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.hubLabel.toLowerCase().includes(q) ||
          item.keywords.some((kw) => kw.toLowerCase().includes(q))
        );
      }),
    })).filter((g) => g.items.length > 0);
  }, [query, hasPermission]);

  const activeSteps = TOUR_STEPS[tourProfile];

  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          breadcrumbs={[{ label: 'Início', to: '/' }, { label: 'Onde fica cada função?' }]}
          title="Onde fica cada função?"
          subtitle="Encontre qualquer função ou aba do ZiNC Buffet por seção, tarefa ou palavra-chave, ou siga o roteiro inicial do seu perfil."
        />
      )}

      <InlineHelp text="Dica rápida: você pode pressionar Ctrl+K em qualquer tela do sistema para abrir a busca instantânea e ir direto para a aba desejada." />

      {/* Tour de primeiros passos por perfil */}
      <SectionCard
        title="Tour de primeiros passos por perfil"
        description="Escolha uma função da equipe para ver o caminho recomendado no dia a dia."
      >
        <div className="flex flex-wrap gap-2 pb-4">
          {Object.values(BUFFET_PROFILES).map((prof) => {
            const active = prof.id === tourProfile;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => setTourProfile(prof.id)}
                className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#0099E5] bg-[#0099E5] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {prof.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {activeSteps.map((item) => (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA] p-3.5 dark:border-slate-800 dark:bg-slate-950/70"
            >
              <div>
                <div className="flex items-center gap-2 text-[#0099E5] dark:text-[#00D2FF]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                    {item.step}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
                  {item.detail}
                </p>
              </div>
              <Link
                to={item.route}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0099E5] hover:text-[#007AB8] dark:text-[#00D2FF]"
              >
                <span>Abrir módulo</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* Índice pesquisável de todas as funções */}
      <SectionCard
        title="Índice completo de funções e abas do ZiNC Buffet"
        description="Todas as funções organizadas dentro das 8 seções principais do menu lateral."
      >
        <div className="mb-4 max-w-lg relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Digite o que procura (ex.: bolo, contrato, maquininha, 30%, estoque)..."
            aria-label="Pesquisar funções do sistema"
            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white pl-10 pr-4 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        {grouped.length === 0 ? (
          <EmptyState
            illustration="search"
            title="Nenhuma função corresponde à pesquisa"
            description="Limpe o campo de busca para visualizar todas as rotinas do ZiNC Buffet."
            actionLabel="Mostrar todas as funções"
            onAction={() => setQuery('')}
          />
        ) : (
          <div className="space-y-5">
            {grouped.map((group) => (
              <div key={group.id} className="space-y-2.5">
                <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-200">
                  {group.label}
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {group.items.map((item) => (
                    <MenuCard
                      key={item.id}
                      title={item.label}
                      description={item.description}
                      icon={item.icon}
                      to={item.route}
                      isFavorite={isFavorite(item.id)}
                      onToggleFavorite={() => toggleFavorite(item.id)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
