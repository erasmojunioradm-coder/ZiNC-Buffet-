import { useNavigate, useSearchParams } from 'react-router-dom';
import { CompanySettingsTab } from '../components/admin/CompanySettingsTab';
import { DiagnosticsTab } from '../components/admin/DiagnosticsTab';
import { UsersAndRolesTab } from '../components/admin/UsersAndRolesTab';
import { ContractsHub } from '../components/contracts/ContractsHub';
import { CrmHub } from '../components/crm/CrmHub';
import { MenuAndCulinaryHub } from '../components/culinary/MenuAndCulinaryHub';
import { ErrorBoundary } from '../components/diagnostics/ErrorBoundary';
import { EventsAgendaHub } from '../components/events/EventsAgendaHub';
import { FinanceHub } from '../components/finance/FinanceHub';
import { InventoryHub } from '../components/inventory/InventoryHub';
import { PurchasesAndSuppliersHub } from '../components/inventory/PurchasesAndSuppliersHub';
import { ClientsTab } from '../components/people/ClientsTab';
import { ClosingHub } from '../components/closing/ClosingHub';
import { TeamAndConsultantsTab } from '../components/people/TeamAndConsultantsTab';
import { PaymentsHub } from '../components/payments/PaymentsHub';
import { ProductionHub } from '../components/production/ProductionHub';
import { ProposalsHub } from '../components/proposals/ProposalsHub';
import {
  EmptyState,
  InlineHelp,
  PageHeader,
  SectionCard,
  Tabs,
  type TabItem,
} from '../components/ui';
import {
  getMenuItemsByHub,
  SIDEBAR_NAV_ITEMS,
  type HubId,
  type MenuRegistryItem,
} from '../config/menu-registry';
import { usePermissions } from '../context/PermissionsContext';
import { DesignSystemPage } from './DesignSystemPage';
import { HelpDirectoryPage } from './HelpDirectoryPage';
import { HomePage } from './HomePage';

function PlannedModuleTabContent({ item }: { item: MenuRegistryItem }) {
  const navigate = useNavigate();

  return (
    <SectionCard>
      <div className="space-y-5">
        {item.stage && (
          <InlineHelp
            text={`A aba "${item.label}" já está integrada ao menu, à busca global (Ctrl+K) e ao mapa de funções, e será implementada integralmente na Etapa ${item.stage}.`}
          />
        )}

        <EmptyState
          illustration="document"
          title={`${item.label} — pronto na navegação`}
          description={item.description}
          actionLabel="Voltar para Início"
          onAction={() => navigate('/')}
          secondaryAction={
            <button
              type="button"
              onClick={() => navigate('/administracao?aba=design-system')}
              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              Abrir Design System
            </button>
          }
        />
      </div>
    </SectionCard>
  );
}

export function HubPage({
  hubId,
  defaultTab,
}: {
  hubId: HubId;
  defaultTab?: string;
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission, companySummary } = usePermissions();

  const hubMeta = SIDEBAR_NAV_ITEMS.find((h) => h.id === hubId)!;
  const permittedItems = getMenuItemsByHub(hubId).filter((item) =>
    hasPermission(item.permission),
  );

  const requestedTab = searchParams.get('aba') || defaultTab;
  const activeTabItem =
    permittedItems.find((item) => item.tabId === requestedTab) ?? permittedItems[0];

  const handleTabChange = (nextTabId: string) => {
    setSearchParams({ aba: nextTabId }, { replace: true });
  };

  const renderTabBody = (item: MenuRegistryItem) => {
    let content;
    if (item.id === 'inicio') content = <HomePage embedded />;
    else if (item.id === 'onde-fica') content = <HelpDirectoryPage embedded />;
    else if (item.id === 'eventos-agenda') content = <EventsAgendaHub />;
    else if (item.id === 'crm-leads') content = <CrmHub />;
    else if (item.id === 'clientes') content = <ClientsTab />;
    else if (item.id === 'propostas-comerciais') content = <ProposalsHub />;
    else if (item.id === 'contratos-eventos') content = <ContractsHub />;
    else if (item.id === 'cardapios-fichas') content = <MenuAndCulinaryHub />;
    else if (item.id === 'insumos-estoque') content = <InventoryHub />;
    else if (item.id === 'compras-fornecedores') content = <PurchasesAndSuppliersHub />;
    else if (item.id === 'producao-cozinha') content = <ProductionHub />;
    else if (item.id === 'equipe-escalas') content = <TeamAndConsultantsTab />;
    else if (item.id === 'contas-fluxo') content = <FinanceHub />;
    else if (item.id === 'fechamento-eventos') content = <ClosingHub />;
    else if (item.id === 'pagamentos-maquininhas') content = <PaymentsHub />;
    else if (item.id === 'dados-empresa') content = <CompanySettingsTab />;
    else if (item.id === 'usuarios-perfis') content = <UsersAndRolesTab />;
    else if (item.id === 'diagnostico-backup') content = <DiagnosticsTab />;
    else if (item.id === 'design-system') content = <DesignSystemPage embedded />;
    else content = <PlannedModuleTabContent item={item} />;

    return (
      <ErrorBoundary
        scope="route"
        resetKey={`${hubId}:${item.tabId}`}
        canViewDiagnostics={hasPermission('diagnostics:view')}
        activeCompanyName={companySummary?.tradeName}
        onGoHome={() => navigate('/')}
      >
        {content}
      </ErrorBoundary>
    );
  };

  const tabItems: TabItem[] = permittedItems.map((item) => ({
    id: item.tabId,
    label: item.label,
    content: renderTabBody(item),
  }));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHeader
        breadcrumbs={
          hubId === 'inicio'
            ? [{ label: 'ZiNC Buffet' }, { label: activeTabItem?.label ?? hubMeta.label }]
            : [{ label: 'Início', to: '/' }, { label: hubMeta.label }]
        }
        title={
          hubId === 'inicio' && activeTabItem?.id === 'inicio'
            ? 'Hoje no Buffet — Sistema funcionando — ZiNC Buffet'
            : hubMeta.label
        }
        subtitle={activeTabItem?.description ?? hubMeta.description}
      />

      {tabItems.length > 0 ? (
        <Tabs
          items={tabItems}
          activeId={activeTabItem?.tabId ?? tabItems[0]!.id}
          onChange={handleTabChange}
          fillViewport
        />
      ) : (
        <SectionCard>
          <EmptyState
            illustration="search"
            title="Sem permissão para esta seção"
            description="O perfil selecionado no menu do usuário não possui acesso às abas desta seção."
          />
        </SectionCard>
      )}
    </div>
  );
}
