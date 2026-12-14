import { Suspense, useState } from 'react';
import { formatBRL } from '@zinc/shared';
import {
  CalendarDays,
  ChefHat,
  PartyPopper,
  Sparkles,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import {
  LazyAreaGradientChart,
  LazyBarChart,
  LazyDonutPieChart,
  LazyGoalGaugeChart,
  LazyHorizontalRankingChart,
  LazyLineChart,
  LazyStackedColumnChart,
} from '../charts/LazyCharts';
import { SparklineChart } from '../charts';
import {
  ConfirmDialog,
  DataTable,
  DatePicker,
  EmptyState,
  FormField,
  InlineHelp,
  KeyboardHint,
  MenuCard,
  MoneyInput,
  PageHeader,
  QuickActionTile,
  RangePicker,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  Timeline,
  Wizard,
  useToast,
  type DataTableColumn,
} from '../components/ui';

interface ShowcaseEventRow {
  id: string;
  title: string;
  eventType: string;
  date: string;
  guests: number;
  totalCents: number;
  status: 'confirmado' | 'negociacao' | 'aguardando';
}

const SHOWCASE_EVENTS: ShowcaseEventRow[] = [
  {
    id: 'ev-1',
    title: 'Aniversário 15 Anos — Sofia Martins',
    eventType: '15 Anos',
    date: '18/07/2026',
    guests: 150,
    totalCents: 2475000,
    status: 'confirmado',
  },
  {
    id: 'ev-2',
    title: 'Casamento — Camila e Rafael',
    eventType: 'Casamento',
    date: '25/07/2026',
    guests: 220,
    totalCents: 4180000,
    status: 'confirmado',
  },
  {
    id: 'ev-3',
    title: 'Festa Infantil — Pedro (6 anos)',
    eventType: 'Festa Infantil',
    date: '02/08/2026',
    guests: 90,
    totalCents: 1125000,
    status: 'aguardando',
  },
  {
    id: 'ev-4',
    title: 'Coffee Break — Encontro Regional',
    eventType: 'Corporativo',
    date: '09/08/2026',
    guests: 65,
    totalCents: 585000,
    status: 'negociacao',
  },
];

const COLUMNS: DataTableColumn<ShowcaseEventRow>[] = [
  {
    key: 'title',
    header: 'Evento / Homenageado',
    sortable: true,
    sortValue: (r) => r.title,
    csvValue: (r) => r.title,
    render: (r) => <span className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.title}</span>,
  },
  {
    key: 'eventType',
    header: 'Tipo',
    sortable: true,
    sortValue: (r) => r.eventType,
    csvValue: (r) => r.eventType,
    render: (r) => r.eventType,
  },
  {
    key: 'date',
    header: 'Data da festa',
    sortable: true,
    sortValue: (r) => r.date,
    csvValue: (r) => r.date,
    render: (r) => r.date,
  },
  {
    key: 'guests',
    header: 'Convidados',
    align: 'right',
    sortable: true,
    sortValue: (r) => r.guests,
    csvValue: (r) => r.guests,
    render: (r) => r.guests,
  },
  {
    key: 'totalCents',
    header: 'Valor do Buffet',
    align: 'right',
    sortable: true,
    sortValue: (r) => r.totalCents,
    csvValue: (r) => formatBRL(r.totalCents),
    render: (r) => <span className="font-semibold">{formatBRL(r.totalCents)}</span>,
  },
  {
    key: 'status',
    header: 'Situação',
    sortable: true,
    sortValue: (r) => r.status,
    csvValue: (r) => r.status,
    render: (r) => {
      if (r.status === 'confirmado') return <StatusBadge label="Confirmado" variant="success" />;
      if (r.status === 'aguardando') return <StatusBadge label="Aguardando assinatura" variant="amber" />;
      return <StatusBadge label="Em negociação" variant="info" />;
    },
  },
];

export function DesignSystemPage({ embedded = false }: { embedded?: boolean }) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState('componentes');
  const [moneyCents, setMoneyCents] = useState(18500);
  const [eventDate, setEventDate] = useState('2026-08-15');
  const [range, setRange] = useState({ startDate: '2026-07-01', endDate: '2026-07-31' });
  const [wizardStep, setWizardStep] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <div className="space-y-4">
      {!embedded && (
        <PageHeader
          breadcrumbs={[
            { label: 'Administração', to: '/administracao' },
            { label: 'Design System' },
          ]}
          title="Design System e Gráficos 2D — ZiNC Buffet"
          subtitle="Referência visual de todos os componentes reutilizáveis, acessibilidade e gráficos 2D interativos (os números exibidos nesta página são exemplos ilustrativos de conferência visual)."
          actions={
            <button
              type="button"
              onClick={() =>
                showToast({
                  tone: 'success',
                  title: 'Feedback visual testado',
                  description:
                    'Os avisos de confirmação do ZiNC Buffet aparecem no canto inferior direito.',
                })
              }
              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
            >
              Testar aviso (Toast)
            </button>
          }
        />
      )}

      <Tabs
        activeId={activeTab}
        onChange={setActiveTab}
        items={[
          {
            id: 'componentes',
            label: 'Componentes e Formulários',
            content: (
              <div className="space-y-4">
                <SectionCard
                  title="Paleta Oficial Estilo Omie (ERP Corporativo)"
                  description="Tokens oficiais aplicados em toda a interface clara e escura com contraste validado."
                >
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
                    {[
                      { name: 'Menu Lateral', hex: '#0B1E38' },
                      { name: 'Item Ativo', hex: '#15345E' },
                      { name: 'Ciano Ativo', hex: '#00D2FF' },
                      { name: 'Ação Primária', hex: '#0099E5' },
                      { name: 'Fundo Painel', hex: '#F4F7FA' },
                      { name: 'Receita', hex: '#10B981' },
                      { name: 'Pendência', hex: '#F59E0B' },
                      { name: 'Alerta', hex: '#EF4444' },
                    ].map((swatch) => (
                      <div
                        key={swatch.hex}
                        className="rounded-lg border border-[#E2E8F0] bg-white p-2 dark:border-slate-800 dark:bg-slate-950"
                      >
                        <div
                          className="h-7 w-full rounded border border-black/10"
                          style={{ backgroundColor: swatch.hex }}
                        />
                        <p className="mt-1.5 text-[11px] font-semibold text-[#0B1E38] dark:text-slate-100">
                          {swatch.name}
                        </p>
                        <p className="font-mono text-[10px] text-[#64748B] dark:text-slate-400">
                          {swatch.hex}
                        </p>
                      </div>
                    ))}
                  </div>
                </SectionCard>

                {/* StatCards + Sparkline */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    label="Festas no mês (exemplo)"
                    value={14}
                    helper="Crescimento de 16% sobre o mês anterior"
                    icon={PartyPopper}
                    tone="primary"
                  />
                  <StatCard
                    label="Valor médio por convidado"
                    value={formatBRL(16500)}
                    helper="Pacote Almoço/Jantar Completo"
                    icon={UtensilsCrossed}
                    tone="success"
                  />
                  <StatCard
                    label="Convidados atendidos"
                    value="1.840"
                    helper="Tendência semanal estável"
                    icon={CalendarDays}
                    tone="default"
                  />
                  <div className="rounded-[12px] border border-[#E2E8F0] bg-white p-3.5 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                      Mini-gráfico de atendimentos
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-xl font-bold tabular-nums text-[#0B1E38] dark:text-slate-50">
                        +24%
                      </span>
                      <SparklineChart
                        label="Evolução semanal de orçamentos"
                        values={[12, 16, 14, 21, 19, 26, 30]}
                      />
                    </div>
                  </div>
                </div>

                {/* QuickActionTile e MenuCard */}
                <SectionCard
                  title="Atalhos coloridos e Cartões de módulo"
                  description="Cartões corporativos limpos com bordas de 12 px e destaque azul Omie."
                >
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <QuickActionTile
                      title="Criar proposta"
                      subtitle="Orçamento rápido por pacote e convidados"
                      icon={Sparkles}
                      to="/clientes?aba=propostas"
                      tone="primary"
                    />
                    <MenuCard
                      title="Produção e Cozinha"
                      description="Ficha operacional gerada do contrato com bolo, doces e restrições."
                      icon={ChefHat}
                      to="/operacao?aba=cozinha"
                      groupLabel="Operação e Equipe"
                      isFavorite
                      onToggleFavorite={() =>
                        showToast({
                          tone: 'info',
                          title: 'Favorito de exemplo',
                          description: 'Na tela inicial e em Onde fica cada função os favoritos são salvos.',
                        })
                      }
                    />
                    <MenuCard
                      title="Contas e Fluxo"
                      description="Controle de parcelas, comprovantes anexados e saldos iniciais."
                      icon={Wallet}
                      to="/financeiro?aba=contas"
                      groupLabel="Financeiro"
                    />
                  </div>
                </SectionCard>

                {/* Inputs e Diálogos */}
                <SectionCard
                  title="Campos financeiros, datas, ajuda e confirmações"
                  description="Dinheiro sempre editado em centavos inteiros (BRL) e datas legíveis."
                >
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <div className="space-y-4">
                      <FormField
                        label="Valor por convidado (centavos BRL)"
                        htmlFor="ds-money"
                        required
                        hint={`Valor armazenado internamente: ${moneyCents} centavos`}
                      >
                        <MoneyInput
                          id="ds-money"
                          valueCents={moneyCents}
                          onChangeCents={setMoneyCents}
                        />
                      </FormField>

                      <FormField label="Data da festa" htmlFor="ds-date">
                        <DatePicker
                          id="ds-date"
                          value={eventDate}
                          onChange={setEventDate}
                        />
                      </FormField>

                      <FormField label="Período para lista de compras agrupada">
                        <RangePicker
                          startDate={range.startDate}
                          endDate={range.endDate}
                          onChange={setRange}
                        />
                      </FormField>
                    </div>

                    <div className="space-y-4">
                      <InlineHelp text="Use este bloco para orientar quem está preenchendo um orçamento ou fechamento financeiro pela primeira vez." />

                      <div className="flex flex-wrap items-center gap-4">
                        <StatusBadge label="Confirmado" variant="success" />
                        <StatusBadge label="Aguardando assinatura" variant="amber" />
                        <StatusBadge label="Pendência financeira" variant="warning" />
                        <StatusBadge label="Cancelado" variant="danger" />
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span className="text-xs text-[#64748B] dark:text-slate-400">
                          Atalho de busca:
                        </span>
                        <KeyboardHint keys={['Ctrl', 'K']} />
                        <span className="text-xs text-[#64748B] dark:text-slate-400">
                          Início:
                        </span>
                        <KeyboardHint keys={['Alt', 'H']} />
                      </div>

                      <div className="flex flex-wrap gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => setConfirmOpen(true)}
                          className="min-h-[38px] rounded-lg border border-red-300 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
                        >
                          Abrir diálogo de confirmação
                        </button>
                      </div>

                      <div className="space-y-2 pt-1">
                        <p className="text-xs font-medium text-[#64748B]">
                          Exemplo de carregamento (Skeleton):
                        </p>
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    </div>
                  </div>
                </SectionCard>

                {/* DataTable */}
                <SectionCard
                  title="Tabela interativa (DataTable)"
                  description="Busca ao vivo, filtros rápidos, ordenação por coluna, ocultar/exibir colunas, paginação e exportação CSV."
                >
                  <DataTable
                    rows={SHOWCASE_EVENTS}
                    columns={COLUMNS}
                    rowKey={(r) => r.id}
                    searchPlaceholder="Buscar evento ou tipo de festa..."
                    searchPredicate={(row, q) =>
                      row.title.toLowerCase().includes(q) ||
                      row.eventType.toLowerCase().includes(q)
                    }
                    filterLabel="Situação"
                    filterOptions={[
                      { value: 'confirmado', label: 'Confirmados' },
                      { value: 'aguardando', label: 'Aguardando' },
                      { value: 'negociacao', label: 'Negociação' },
                    ]}
                    filterPredicate={(row, val) => row.status === val}
                    csvFilename="exemplo-eventos-zinc-buffet.csv"
                  />
                </SectionCard>

                {/* Wizard, Stepper, Timeline e EmptyState */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <SectionCard
                      title="Assistente em passos (Wizard e Stepper)"
                      description="Usado na configuração inicial, importação de planilhas e fechamento guiado."
                    >
                      <Wizard
                        currentIndex={wizardStep}
                        onStepChange={setWizardStep}
                        finishLabel="Salvar configuração"
                        onFinish={() =>
                          showToast({
                            tone: 'success',
                            title: 'Assistente concluído',
                            description: 'Todos os passos do exemplo foram validados.',
                          })
                        }
                        steps={[
                          {
                            id: 'p1',
                            title: 'Dados da festa',
                            subtitle: 'Data e convidados',
                            content: (
                              <p className="text-sm text-[#64748B] dark:text-slate-300">
                                Passo 1: defina o tipo de evento, local e quantidade estimada de
                                adultos e crianças.
                              </p>
                            ),
                          },
                          {
                            id: 'p2',
                            title: 'Cardápio',
                            subtitle: 'Pratos e extras',
                            content: (
                              <p className="text-sm text-[#64748B] dark:text-slate-300">
                                Passo 2: selecione o pacote do ZiNC Buffet e ajuste bolo, doces e
                                bebidas.
                              </p>
                            ),
                          },
                          {
                            id: 'p3',
                            title: 'Revisão',
                            subtitle: 'Gerar proposta',
                            content: (
                              <p className="text-sm text-[#64748B] dark:text-slate-300">
                                Passo 3: confira os valores em reais e gere o PDF para o cliente.
                              </p>
                            ),
                          },
                        ]}
                      />
                    </SectionCard>
                  </div>

                  <div className="lg:col-span-5 space-y-6">
                    <SectionCard
                      title="Cronograma do Dia D (Timeline)"
                      description="Linha do tempo usada na execução de festas."
                    >
                      <Timeline
                        events={[
                          {
                            id: 't1',
                            time: '15:00',
                            title: 'Chegada da equipe e montagem',
                            description: 'Conferência de rechauds, louças e câmara fria.',
                            state: 'done',
                          },
                          {
                            id: 't2',
                            time: '19:00',
                            title: 'Recepção dos convidados',
                            description: 'Início do serviço de coquetel e bebidas.',
                            state: 'active',
                          },
                          {
                            id: 't3',
                            time: '21:00',
                            title: 'Jantar principal e sobremesas',
                            description: 'Serviço quente e corte do bolo.',
                            state: 'upcoming',
                          },
                        ]}
                      />
                    </SectionCard>

                    <SectionCard title="Estado vazio ilustrado (EmptyState)">
                      <EmptyState
                        illustration="kitchen"
                        title="Nenhuma ficha técnica selecionada"
                        description="Escolha um prato ou cadastre uma nova receita para calcular o custo por pessoa."
                        actionLabel="Cadastrar ficha"
                        onAction={() =>
                          showToast({
                            tone: 'info',
                            title: 'Ação direta acionada',
                            description: 'O módulo completo de fichas técnicas chega na Etapa 6.',
                          })
                        }
                      />
                    </SectionCard>
                  </div>
                </div>
              </div>
            ),
          },
          {
            id: 'graficos',
            label: 'Kit de Gráficos 2D (8 modelos)',
            content: (
              <Suspense
                fallback={
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <Skeleton className="h-72 rounded-2xl" />
                    <Skeleton className="h-72 rounded-2xl" />
                  </div>
                }
              >
                <div className="space-y-4">
                  <InlineHelp text="Todos os gráficos funcionam 100% offline, são carregados sob demanda e possuem os botões Ver como tabela e Baixar imagem (PNG)." />

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <LazyBarChart
                      title="1. Festas por mês (Barras)"
                      subtitle="Exemplo de sazonalidade do Buffet"
                      data={[
                        { label: 'Mar', value: 8 },
                        { label: 'Abr', value: 11 },
                        { label: 'Mai', value: 14 },
                        { label: 'Jun', value: 12 },
                        { label: 'Jul', value: 16 },
                        { label: 'Ago', value: 15 },
                      ]}
                      formatValue={(v) => `${v} festas`}
                    />

                    <LazyStackedColumnChart
                      title="2. Receita por origem (Colunas empilhadas)"
                      subtitle="Buffet principal separado de serviços extras"
                      data={[
                        {
                          label: 'Mai',
                          segments: [
                            { key: 'buffet', label: 'Buffet', value: 64000 },
                            { key: 'extras', label: 'Extras', value: 12000 },
                          ],
                        },
                        {
                          label: 'Jun',
                          segments: [
                            { key: 'buffet', label: 'Buffet', value: 58000 },
                            { key: 'extras', label: 'Extras', value: 9500 },
                          ],
                        },
                        {
                          label: 'Jul',
                          segments: [
                            { key: 'buffet', label: 'Buffet', value: 78000 },
                            { key: 'extras', label: 'Extras', value: 16500 },
                          ],
                        },
                      ]}
                      formatValue={(v) => `R$ ${(v / 1000).toFixed(1)}k`}
                    />

                    <LazyDonutPieChart
                      title="3. Tipos de eventos (Rosca)"
                      subtitle="Distribuição por perfil de festa"
                      variant="donut"
                      data={[
                        { label: 'Casamentos', value: 38 },
                        { label: '15 Anos', value: 26 },
                        { label: 'Festas Infantis', value: 22 },
                        { label: 'Corporativo', value: 14 },
                      ]}
                      formatValue={(v) => `${v}%`}
                    />

                    <LazyDonutPieChart
                      title="4. Formas de recebimento (Pizza)"
                      subtitle="Participação por modalidade"
                      variant="pie"
                      data={[
                        { label: 'Pix', value: 54 },
                        { label: 'Cartão (SumUp/Outras)', value: 31 },
                        { label: 'Transferência / Dinheiro', value: 15 },
                      ]}
                      formatValue={(v) => `${v}%`}
                    />

                    <LazyLineChart
                      title="5. Evolução de convidados (Linhas)"
                      subtitle="Total mensal de convidados atendidos"
                      data={[
                        { label: 'Jan', value: 780 },
                        { label: 'Fev', value: 940 },
                        { label: 'Mar', value: 1120 },
                        { label: 'Abr', value: 1350 },
                        { label: 'Mai', value: 1520 },
                        { label: 'Jun', value: 1840 },
                      ]}
                      formatValue={(v) => `${v} conv.`}
                    />

                    <LazyAreaGradientChart
                      title="6. Fluxo de entradas (Área com gradiente)"
                      subtitle="Recebimentos mensais acumulados"
                      data={[
                        { label: 'Jan', value: 42 },
                        { label: 'Fev', value: 49 },
                        { label: 'Mar', value: 61 },
                        { label: 'Abr', value: 68 },
                        { label: 'Mai', value: 74 },
                        { label: 'Jun', value: 89 },
                      ]}
                      formatValue={(v) => `R$ ${v}k`}
                    />

                    <LazyHorizontalRankingChart
                      title="7. Pacotes mais contratados (Ranking horizontal)"
                      subtitle="Quantidade de eventos fechados no semestre"
                      data={[
                        { label: 'Almoço/Jantar Completo', value: 28 },
                        { label: 'Coquetel 15 Anos', value: 19 },
                        { label: 'Coquetel Infantil', value: 16 },
                        { label: 'Coffee Break Corporativo', value: 11 },
                      ]}
                      formatValue={(v) => `${v} eventos`}
                    />

                    <LazyGoalGaugeChart
                      title="8. Meta mensal de contratos (Medidor de meta)"
                      subtitle="Progresso em relação à meta definida"
                      current={14}
                      target={18}
                      formatValue={(v) => `${v} festas`}
                    />
                  </div>
                </div>
              </Suspense>
            ),
          },
        ]}
      />

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar ação no ZiNC Buffet?"
        description="Este é um exemplo de diálogo acessível para ações importantes como cancelar contrato ou reabrir fechamento."
        confirmLabel="Sim, confirmar"
        cancelLabel="Voltar"
        onConfirm={() => {
          setConfirmOpen(false);
          showToast({
            tone: 'success',
            title: 'Confirmação registrada',
            description: 'Exemplo executado com sucesso.',
          });
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
