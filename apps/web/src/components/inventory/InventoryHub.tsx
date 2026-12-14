import { useCallback, useEffect, useState } from 'react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { Skeleton, Tabs, useToast, type TabItem } from '../ui';
import { EventRequisitionsAndReportsPanel } from './EventRequisitionsAndReportsPanel';
import { OperationalAssetsPanel } from './OperationalAssetsPanel';
import { PhysicalInventoryPanel } from './PhysicalInventoryPanel';
import { StockMovementsPanel } from './StockMovementsPanel';
import { StockOverviewAndLotsPanel } from './StockOverviewAndLotsPanel';
import type {
  AssetMovementRow,
  EventRequisitionRow,
  InventoryOverviewResponse,
  InventoryReportsResponse,
  InventorySessionRow,
  OperationalAssetRow,
  SimplePackageOption,
  SimpleRecipeOption,
  SimpleSupplierOption,
} from './types';

export function InventoryHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('inventory:create');
  const canEdit = hasPermission('inventory:edit');
  const canApprove = hasPermission('inventory:approve');
  const canExport = hasPermission('inventory:export');

  const [subTab, setSubTab] = useState('posicao');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<InventoryOverviewResponse | null>(null);
  const [assets, setAssets] = useState<OperationalAssetRow[]>([]);
  const [assetMovements, setAssetMovements] = useState<AssetMovementRow[]>([]);
  const [sessions, setSessions] = useState<InventorySessionRow[]>([]);
  const [requisitions, setRequisitions] = useState<EventRequisitionRow[]>([]);
  const [reports, setReports] = useState<InventoryReportsResponse | null>(null);
  const [suppliers, setSuppliers] = useState<SimpleSupplierOption[]>([]);
  const [recipes, setRecipes] = useState<SimpleRecipeOption[]>([]);
  const [packages, setPackages] = useState<SimplePackageOption[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const [ovRes, assetsRes, sessRes, reqRes, repRes, supRes, recRes, pkgRes] = await Promise.all([
        apiFetch<InventoryOverviewResponse>('/api/v1/inventory/overview'),
        apiFetch<{ items: OperationalAssetRow[]; movements: AssetMovementRow[] }>(
          '/api/v1/inventory/assets',
        ),
        apiFetch<{ items: InventorySessionRow[] }>('/api/v1/inventory/sessions'),
        apiFetch<{ items: EventRequisitionRow[] }>('/api/v1/inventory/requisitions'),
        apiFetch<InventoryReportsResponse>('/api/v1/inventory/reports'),
        hasPermission('purchases:view')
          ? apiFetch<SimpleSupplierOption[]>('/api/v1/suppliers').catch(() => [])
          : Promise.resolve([]),
        hasPermission('menus:view')
          ? apiFetch<SimpleRecipeOption[]>('/api/v1/recipes').catch(() => [])
          : Promise.resolve([]),
        hasPermission('menus:view')
          ? apiFetch<SimplePackageOption[]>('/api/v1/packages').catch(() => [])
          : Promise.resolve([]),
      ]);

      setOverview(ovRes);
      setAssets(assetsRes.items);
      setAssetMovements(assetsRes.movements);
      setSessions(sessRes.items);
      setRequisitions(reqRes.items);
      setReports(repRes);
      setSuppliers(Array.isArray(supRes) ? supRes : []);
      setRecipes(Array.isArray(recRes) ? recRes : []);
      setPackages(Array.isArray(pkgRes) ? pkgRes : []);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível carregar os dados de estoque do ZiNC Buffet.',
        tone: 'error',
      });
    }
  }, [hasPermission, showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<InventoryOverviewResponse>('/api/v1/inventory/overview'),
      apiFetch<{ items: OperationalAssetRow[]; movements: AssetMovementRow[] }>(
        '/api/v1/inventory/assets',
      ),
      apiFetch<{ items: InventorySessionRow[] }>('/api/v1/inventory/sessions'),
      apiFetch<{ items: EventRequisitionRow[] }>('/api/v1/inventory/requisitions'),
      apiFetch<InventoryReportsResponse>('/api/v1/inventory/reports'),
      hasPermission('purchases:view')
        ? apiFetch<SimpleSupplierOption[]>('/api/v1/suppliers').catch(() => [])
        : Promise.resolve([]),
      hasPermission('menus:view')
        ? apiFetch<SimpleRecipeOption[]>('/api/v1/recipes').catch(() => [])
        : Promise.resolve([]),
      hasPermission('menus:view')
        ? apiFetch<SimplePackageOption[]>('/api/v1/packages').catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([ovRes, assetsRes, sessRes, reqRes, repRes, supRes, recRes, pkgRes]) => {
        if (!active) return;
        setOverview(ovRes);
        setAssets(assetsRes.items);
        setAssetMovements(assetsRes.movements);
        setSessions(sessRes.items);
        setRequisitions(reqRes.items);
        setReports(repRes);
        setSuppliers(Array.isArray(supRes) ? supRes : []);
        setRecipes(Array.isArray(recRes) ? recRes : []);
        setPackages(Array.isArray(pkgRes) ? pkgRes : []);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar os dados de estoque do ZiNC Buffet.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [hasPermission, showToast]);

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

  const tabs: TabItem[] = [
    {
      id: 'posicao',
      label: 'Estoque & Lotes (FEFO)',
      content: (
        <StockOverviewAndLotsPanel
          overview={overview}
          suppliers={suppliers}
          canCreate={canCreate}
          onReload={loadAll}
        />
      ),
    },
    {
      id: 'requisicoes',
      label: `Eventos & Reservas (${requisitions.length})`,
      content: (
        <EventRequisitionsAndReportsPanel
          mode="requisitions"
          requisitions={requisitions}
          positions={overview.positions}
          recipes={recipes}
          packages={packages}
          reports={reports}
          canCreate={canCreate}
          canEdit={canEdit}
          onReload={loadAll}
        />
      ),
    },
    {
      id: 'patrimonio',
      label: `Utensílios & Patrimônio (${assets.length})`,
      content: (
        <OperationalAssetsPanel
          assets={assets}
          movements={assetMovements}
          canCreate={canCreate}
          canEdit={canEdit}
          canExport={canExport}
          onReload={loadAll}
        />
      ),
    },
    {
      id: 'inventario',
      label: `Inventário Físico (${sessions.length})`,
      content: (
        <PhysicalInventoryPanel
          sessions={sessions}
          canCreate={canCreate}
          canEdit={canEdit}
          canApprove={canApprove}
          onReload={loadAll}
        />
      ),
    },
    {
      id: 'movimentacoes',
      label: 'Movimentações',
      content: <StockMovementsPanel movements={overview.movements} />,
    },
    {
      id: 'relatorios',
      label: 'Curva ABC & Perdas',
      content: (
        <EventRequisitionsAndReportsPanel
          mode="reports"
          requisitions={requisitions}
          positions={overview.positions}
          recipes={recipes}
          packages={packages}
          reports={reports}
          canCreate={canCreate}
          canEdit={canEdit}
          onReload={loadAll}
        />
      ),
    },
  ];

  return <Tabs items={tabs} activeId={subTab} onChange={setSubTab} fillViewport />;
}
