import { useCallback, useEffect, useState } from 'react';
import type { CashFlowPeriod } from '@zinc/shared';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { Skeleton, Tabs, useToast, type TabItem } from '../ui';
import { AccountsAndTransfersPanel } from './AccountsAndTransfersPanel';
import { ChartAndCostCentersPanel } from './ChartAndCostCentersPanel';
import { FinanceOverviewPanel } from './FinanceOverviewPanel';
import { InstallmentsPanel } from './InstallmentsPanel';
import { OpeningBalancesPanel } from './OpeningBalancesPanel';
import type {
  BankAccountRecord,
  BankTransferRecord,
  ChartAccountRecord,
  CostCenterRecord,
  FinanceInstallmentRow,
  FinanceOverviewResponse,
  SimpleClientOption,
  SimpleSupplierOption,
} from './types';

export function FinanceHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('finance:create');
  const canEdit = hasPermission('finance:edit');
  const canDelete = hasPermission('finance:delete');
  const canApprove = hasPermission('finance:approve');

  const [subTab, setSubTab] = useState('visao_geral');
  const [period, setPeriod] = useState<CashFlowPeriod>('mensal');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<FinanceOverviewResponse | null>(null);
  const [installments, setInstallments] = useState<FinanceInstallmentRow[]>([]);
  const [chartAccounts, setChartAccounts] = useState<ChartAccountRecord[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenterRecord[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountRecord[]>([]);
  const [transfers, setTransfers] = useState<BankTransferRecord[]>([]);
  const [clients, setClients] = useState<SimpleClientOption[]>([]);
  const [suppliers, setSuppliers] = useState<SimpleSupplierOption[]>([]);

  const loadAll = useCallback(
    async (targetPeriod = period) => {
      try {
        const [
          overviewRes,
          installmentsRes,
          chartRes,
          ccRes,
          bankRes,
          transfersRes,
          clientsRes,
          suppliersRes,
        ] = await Promise.all([
          apiFetch<FinanceOverviewResponse>(`/api/v1/finance/overview?period=${targetPeriod}`),
          apiFetch<{ items: FinanceInstallmentRow[] }>('/api/v1/finance/installments'),
          apiFetch<{ items: ChartAccountRecord[] }>('/api/v1/finance/chart-accounts?includeInactive=true'),
          apiFetch<{ items: CostCenterRecord[] }>('/api/v1/finance/cost-centers'),
          apiFetch<{ items: BankAccountRecord[] }>('/api/v1/finance/bank-accounts?includeInactive=true'),
          apiFetch<{ items: BankTransferRecord[] }>('/api/v1/finance/transfers'),
          hasPermission('clients:view')
            ? apiFetch<SimpleClientOption[]>('/api/v1/clients').catch(() => [])
            : Promise.resolve([]),
          hasPermission('purchases:view')
            ? apiFetch<SimpleSupplierOption[]>('/api/v1/suppliers').catch(() => [])
            : Promise.resolve([]),
        ]);

        setOverview(overviewRes);
        setInstallments(installmentsRes.items);
        setChartAccounts(chartRes.items);
        setCostCenters(ccRes.items);
        setBankAccounts(bankRes.items);
        setTransfers(transfersRes.items);
        setClients(Array.isArray(clientsRes) ? clientsRes : []);
        setSuppliers(Array.isArray(suppliersRes) ? suppliersRes : []);
      } catch (err) {
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar os dados financeiros do ZiNC Buffet.',
          tone: 'error',
        });
      }
    },
    [hasPermission, period, showToast],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<FinanceOverviewResponse>(`/api/v1/finance/overview?period=${period}`),
      apiFetch<{ items: FinanceInstallmentRow[] }>('/api/v1/finance/installments'),
      apiFetch<{ items: ChartAccountRecord[] }>('/api/v1/finance/chart-accounts?includeInactive=true'),
      apiFetch<{ items: CostCenterRecord[] }>('/api/v1/finance/cost-centers'),
      apiFetch<{ items: BankAccountRecord[] }>('/api/v1/finance/bank-accounts?includeInactive=true'),
      apiFetch<{ items: BankTransferRecord[] }>('/api/v1/finance/transfers'),
      hasPermission('clients:view')
        ? apiFetch<SimpleClientOption[]>('/api/v1/clients').catch(() => [])
        : Promise.resolve([]),
      hasPermission('purchases:view')
        ? apiFetch<SimpleSupplierOption[]>('/api/v1/suppliers').catch(() => [])
        : Promise.resolve([]),
    ])
      .then(
        ([
          overviewRes,
          installmentsRes,
          chartRes,
          ccRes,
          bankRes,
          transfersRes,
          clientsRes,
          suppliersRes,
        ]) => {
          if (!active) return;
          setOverview(overviewRes);
          setInstallments(installmentsRes.items);
          setChartAccounts(chartRes.items);
          setCostCenters(ccRes.items);
          setBankAccounts(bankRes.items);
          setTransfers(transfersRes.items);
          setClients(Array.isArray(clientsRes) ? clientsRes : []);
          setSuppliers(Array.isArray(suppliersRes) ? suppliersRes : []);
        },
      )
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar os dados financeiros do ZiNC Buffet.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hasPermission, period, showToast]);

  const handlePeriodChange = (nextPeriod: CashFlowPeriod) => {
    setPeriod(nextPeriod);
  };

  if (loading || !overview) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  const openCount = installments.filter((i) =>
    ['aberta', 'parcial', 'estornada'].includes(i.status),
  ).length;

  const tabItems: TabItem[] = [
    {
      id: 'visao_geral',
      label: 'Visão Geral e Fluxo',
      content: (
        <FinanceOverviewPanel
          overview={overview}
          period={period}
          onPeriodChange={handlePeriodChange}
          onNavigateTab={setSubTab}
        />
      ),
    },
    {
      id: 'lancamentos',
      label: 'Contas a Receber e Pagar',
      count: openCount,
      content: (
        <InstallmentsPanel
          installments={installments}
          chartAccounts={chartAccounts}
          costCenters={costCenters}
          bankAccounts={bankAccounts}
          clients={clients}
          suppliers={suppliers}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          canApprove={canApprove}
          onRefresh={() => loadAll(period)}
        />
      ),
    },
    {
      id: 'caixas',
      label: 'Bancos, Caixas e Transferências',
      count: bankAccounts.filter((b) => b.active).length,
      content: (
        <AccountsAndTransfersPanel
          bankAccounts={bankAccounts}
          transfers={transfers}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          canApprove={canApprove}
          onRefresh={() => loadAll(period)}
        />
      ),
    },
    {
      id: 'plano_contas',
      label: 'Plano de Contas e Centros',
      content: (
        <ChartAndCostCentersPanel
          chartAccounts={chartAccounts}
          costCenters={costCenters}
          canCreate={canCreate}
          canDelete={canDelete}
          onRefresh={() => loadAll(period)}
        />
      ),
    },
    {
      id: 'saldos_iniciais',
      label: 'Saldos Iniciais',
      content: (
        <OpeningBalancesPanel
          bankAccounts={bankAccounts}
          chartAccounts={chartAccounts}
          canCreate={canCreate}
          onRefresh={() => loadAll(period)}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Tabs items={tabItems} activeId={subTab} onChange={setSubTab} fillViewport />
    </div>
  );
}
