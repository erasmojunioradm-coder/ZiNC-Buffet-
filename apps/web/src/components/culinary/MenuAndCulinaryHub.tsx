import { useCallback, useEffect, useState } from 'react';
import { Layers, Package, Percent, UtensilsCrossed } from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { Skeleton, StatCard, Tabs, useToast, type TabItem } from '../ui';
import { CulinaryReportPanel } from './CulinaryReportPanel';
import { ExtraServicesPanel } from './ExtraServicesPanel';
import { PackagesPanel } from './PackagesPanel';
import { RecipesPanel } from './RecipesPanel';
import { SuppliesPanel } from './SuppliesPanel';
import type {
  BuffetPackageRecord,
  ExtraServiceRecord,
  RecipeRecord,
  SupplyRecord,
} from './types';

export function MenuAndCulinaryHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('menus:create');
  const canEdit = hasPermission('menus:edit');
  const canDelete = hasPermission('menus:delete');

  const [subTab, setSubTab] = useState('insumos');
  const [loading, setLoading] = useState(true);
  const [supplies, setSupplies] = useState<SupplyRecord[]>([]);
  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [packages, setPackages] = useState<BuffetPackageRecord[]>([]);
  const [extraServices, setExtraServices] = useState<ExtraServiceRecord[]>([]);

  const loadAll = useCallback(async () => {
    try {
      const [supData, recData, pkgData, srvData] = await Promise.all([
        apiFetch<SupplyRecord[]>('/api/v1/supplies'),
        apiFetch<RecipeRecord[]>('/api/v1/recipes'),
        apiFetch<BuffetPackageRecord[]>('/api/v1/packages'),
        apiFetch<ExtraServiceRecord[]>('/api/v1/extra-services'),
      ]);
      setSupplies(supData);
      setRecipes(recData);
      setPackages(pkgData);
      setExtraServices(srvData);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível carregar dados de cardápios e insumos.',
        tone: 'error',
      });
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<SupplyRecord[]>('/api/v1/supplies'),
      apiFetch<RecipeRecord[]>('/api/v1/recipes'),
      apiFetch<BuffetPackageRecord[]>('/api/v1/packages'),
      apiFetch<ExtraServiceRecord[]>('/api/v1/extra-services'),
    ])
      .then(([supData, recData, pkgData, srvData]) => {
        if (!active) return;
        setSupplies(supData);
        setRecipes(recData);
        setPackages(pkgData);
        setExtraServices(srvData);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Erro ao carregar catálogo gastronômico do ZiNC Buffet.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const tabItems: TabItem[] = [
    {
      id: 'insumos',
      label: 'Insumos e Ingredientes',
      count: supplies.length,
      content: (
        <SuppliesPanel
          supplies={supplies}
          canCreate={canCreate || hasPermission('inventory:create')}
          canEdit={canEdit || hasPermission('inventory:edit')}
          canDelete={canDelete || hasPermission('inventory:delete')}
          onRefresh={loadAll}
        />
      ),
    },
    {
      id: 'fichas',
      label: 'Fichas Técnicas',
      count: recipes.length,
      content: (
        <RecipesPanel
          recipes={recipes}
          supplies={supplies}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          onRefresh={loadAll}
        />
      ),
    },
    {
      id: 'pacotes',
      label: 'Pacotes de Buffet',
      count: packages.length,
      content: (
        <PackagesPanel
          packages={packages}
          recipes={recipes}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          onRefresh={loadAll}
        />
      ),
    },
    {
      id: 'servicos',
      label: 'Serviços Extras',
      count: extraServices.length,
      content: (
        <ExtraServicesPanel
          extraServices={extraServices}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          onRefresh={loadAll}
        />
      ),
    },
    {
      id: 'relatorio',
      label: 'Consumo, Desperdício e Custos',
      content: <CulinaryReportPanel packages={packages} />,
    },
  ];

  if (loading) {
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

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Insumos cadastrados"
          value={supplies.length}
          helper="Alimentos, bebidas, descartáveis e embalagens"
          icon={Package}
          tone="primary"
        />
        <StatCard
          label="Fichas técnicas"
          value={recipes.length}
          helper="Pratos, bolos, doces e bebidas com custo automático"
          icon={UtensilsCrossed}
          tone="default"
        />
        <StatCard
          label="Pacotes de Buffet"
          value={packages.length}
          helper="Cardápios prontos ou personalizáveis"
          icon={Layers}
          tone="success"
        />
        <StatCard
          label="Serviços extras"
          value={extraServices.length}
          helper="DJ, bartender, decoração, Espaço Kids e equipe extra"
          icon={Percent}
          tone="warning"
        />
      </div>

      <Tabs items={tabItems} activeId={subTab} onChange={setSubTab} />
    </div>
  );
}
