import { useCallback, useEffect, useState } from 'react';
import {
  PRODUCTION_ORDER_STATUS_LABELS,
  formatDateBR,
} from '@zinc/shared';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Download,
  Plus,
} from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { resolveApiBaseUrl } from '../../lib/desktop-bridge';
import {
  DataTable,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import {
  ProductionDetailModal,
  productionOrderStatusToVariant,
} from './ProductionDetailModal';
import { ProductionFormModal } from './ProductionFormModal';
import type {
  ProductionOrderDetailResponse,
  ProductionOrderSummary,
  ProductionOverviewResponse,
} from './types';

export function ProductionHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('production:create');
  const canEdit = hasPermission('production:edit');
  const canExport = hasPermission('production:export') || hasPermission('production:view');

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<ProductionOverviewResponse | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [preselectedEventId, setPreselectedEventId] = useState<string | undefined>(undefined);
  const [editingOrder, setEditingOrder] = useState<ProductionOrderDetailResponse['item'] | null>(
    null,
  );
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const apiBase = resolveApiBaseUrl('');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<ProductionOverviewResponse>('/api/v1/production/overview');
      setOverview(res);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível carregar o painel de produção da cozinha.',
        tone: 'error',
      });
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<ProductionOverviewResponse>('/api/v1/production/overview')
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar o painel de produção da cozinha.',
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

  const openCreateModal = (eventId?: string) => {
    setEditingOrder(null);
    setPreselectedEventId(eventId);
    setFormOpen(true);
  };

  const openEditModal = (detail: ProductionOrderDetailResponse['item']) => {
    setSelectedOrderId(null);
    setEditingOrder(detail);
    setPreselectedEventId(detail.buffetEventId);
    setFormOpen(true);
  };

  const pendingEventBanner = overview?.events.find((e) => !e.hasProductionOrder);

  const columns: DataTableColumn<ProductionOrderSummary>[] = [
    {
      key: 'code',
      header: 'Ficha / Evento',
      sortable: true,
      sortValue: (r) => r.code,
      csvValue: (r) => `${r.code} - ${r.title}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            <span className="mr-1.5 font-mono text-xs text-[#0099E5]">{r.code}</span>
            {r.title}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {r.clientName}
            {r.packageName ? ` · ${r.packageName}` : ''}
            {r.contractCode ? ` · ${r.contractCode}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'eventDate',
      header: 'Data / Salão',
      sortable: true,
      sortValue: (r) => r.eventDate,
      render: (r) => (
        <div className="tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            {formatDateBR(r.eventDate)} · {r.startTime}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">{r.venueName}</p>
        </div>
      ),
    },
    {
      key: 'guests',
      header: 'Público / Pratos',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.guestCount,
      render: (r) => (
        <div className="text-right tabular-nums">
          <span className="font-semibold">{r.guestCount} conv.</span>
          <p className="text-[11px] text-[#64748B]">
            {r.dishesReadyCount}/{r.dishesCount} pratos prontos
          </p>
        </div>
      ),
    },
    {
      key: 'progress',
      header: 'Checklist D-7..Dia D',
      sortable: true,
      sortValue: (r) => r.progress.progressPercent,
      render: (r) => (
        <div className="min-w-[130px] space-y-1">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="font-semibold text-[#0B1E38] dark:text-slate-200">
              {r.progress.completedTasks}/{r.progress.totalTasks}
            </span>
            <span className="text-[#64748B]">{r.progress.progressPercent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0] dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-[#0099E5]"
              style={{ width: `${r.progress.progressPercent}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Estoque / Alertas',
      render: (r) => (
        <div className="space-y-1">
          {r.requisitionCode ? (
            <StatusBadge label={`Req. ${r.requisitionCode}`} variant="success" />
          ) : r.shortagesCount > 0 ? (
            <StatusBadge label={`${r.shortagesCount} insumo(s) p/ compra`} variant="amber" />
          ) : (
            <span className="text-xs text-[#64748B]">Estoque ok</span>
          )}
          {r.hasDietaryAlerts && (
            <p className="text-[11px] font-semibold text-[#D97706]">Restrição alimentar</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => (
        <StatusBadge
          label={PRODUCTION_ORDER_STATUS_LABELS[r.status]}
          variant={productionOrderStatusToVariant(r.status)}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {canExport && (
            <a
              href={`${apiBase}/api/v1/production/orders/${r.id}/pdf?download=1`}
              download={`${r.code}-ficha-operacional.pdf`}
              title="Baixar ficha operacional em PDF"
              className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setSelectedOrderId(r.id)}
            className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Abrir
          </button>
        </div>
      ),
    },
  ];

  if (loading || !overview) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Em Produção na Cozinha"
          value={overview.kpis.inKitchenCount}
          helper="Ordens planejadas ou em preparo"
          icon={ChefHat}
          tone="primary"
        />
        <StatCard
          label="Prontas p/ o Dia D"
          value={overview.kpis.readyForDayDCount}
          helper="Mise en place concluído"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Tarefas Pendentes"
          value={overview.kpis.pendingTasksCount}
          helper="Checklist D-7 a Pós-Evento"
          icon={ClipboardCheck}
          tone={overview.kpis.pendingTasksCount > 0 ? 'amber' : 'default'}
        />
        <StatCard
          label="Eventos s/ Ficha ou c/ Falta"
          value={overview.kpis.upcomingEventsWithoutOrder + overview.kpis.shortageOrdersCount}
          helper={`${overview.kpis.upcomingEventsWithoutOrder} evento(s) sem ficha · ${overview.kpis.shortageOrdersCount} c/ falta`}
          icon={AlertTriangle}
          tone={
            overview.kpis.upcomingEventsWithoutOrder + overview.kpis.shortageOrdersCount > 0
              ? 'amber'
              : 'default'
          }
        />
      </div>

      {pendingEventBanner && canCreate && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 shadow-[0_1px_3px_rgba(11,30,56,0.04)] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-xs text-[#0B1E38] dark:text-slate-200">
            <CalendarClock className="h-4 w-4 shrink-0 text-[#0099E5]" aria-hidden="true" />
            <span>
              Próximo evento sem ficha de cozinha:{' '}
              <strong>
                {formatDateBR(pendingEventBanner.eventDate)} · {pendingEventBanner.title}
              </strong>{' '}
              ({pendingEventBanner.guestCount} convidados)
            </span>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal(pendingEventBanner.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gerar Ficha para Este Evento</span>
          </button>
        </div>
      )}

      <SectionCard
        title="Ordens de Produção e Fichas Operacionais da Cozinha"
        description="Abra uma ficha operacional para gerenciar praças de preparo, separação de insumos FEFO, checklist D-7/D-1/Dia D e PDF."
        actions={
          canCreate ? (
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nova Ficha Operacional</span>
            </button>
          ) : undefined
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        <DataTable
          rows={overview.orders}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Buscar por código PROD-, evento, cliente, pacote ou salão..."
          searchPredicate={(r, q) =>
            `${r.code} ${r.title} ${r.eventTitle} ${r.clientName} ${r.packageName} ${r.venueName} ${r.contractCode}`
              .toLowerCase()
              .includes(q)
          }
          filterLabel="Status"
          filterOptions={Object.entries(PRODUCTION_ORDER_STATUS_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          filterPredicate={(r, filterValue) => r.status === filterValue}
          csvFilename="producao-cozinha-zinc.csv"
          emptyTitle="Nenhuma ordem de produção gerada ainda"
          emptyDescription="Selecione um evento confirmado da Agenda ou Contrato para gerar a ficha operacional completa da cozinha."
          emptyActionLabel={canCreate ? 'Gerar Primeira Ficha' : undefined}
          onEmptyAction={canCreate ? () => openCreateModal() : undefined}
        />
      </SectionCard>

      {formOpen && (
        <ProductionFormModal
          events={overview.events}
          packages={overview.packages}
          recipes={overview.recipes}
          initialEventId={preselectedEventId}
          editingOrder={editingOrder}
          onClose={() => setFormOpen(false)}
          onSaved={async (savedId) => {
            setFormOpen(false);
            await loadAll();
            setSelectedOrderId(savedId);
          }}
        />
      )}

      {selectedOrderId && (
        <ProductionDetailModal
          orderId={selectedOrderId}
          canEdit={canEdit}
          canExport={canExport}
          onClose={() => setSelectedOrderId(null)}
          onEdit={openEditModal}
          onChanged={loadAll}
        />
      )}
    </div>
  );
}
