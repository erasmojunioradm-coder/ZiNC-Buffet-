import { useEffect, useState } from 'react';
import {
  CLOSING_STATUS_LABELS,
  formatBRL,
  formatDateBR,
  formatFeePercentBps,
  type ClosingStatus,
} from '@zinc/shared';
import { Download, Eye, Handshake, Plus } from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  DataTable,
  EmptyState,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
  type StatusVariant,
} from '../ui';
import { ClosingDetailModal } from './ClosingDetailModal';
import { CreateClosingModal } from './CreateClosingModal';
import type { ClosingOverviewResponse, EventClosingRecord } from './types';

function closingStatusVariant(status: ClosingStatus): StatusVariant {
  switch (status) {
    case 'concluido':
      return 'success';
    case 'em_conferencia':
      return 'amber';
    case 'reaberto':
      return 'warning';
    case 'rascunho':
      return 'neutral';
  }
}

export function ClosingHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('closing:create');
  const canEdit = hasPermission('closing:edit');
  const canApprove = hasPermission('closing:approve');
  const canExport = hasPermission('closing:export');

  const [overview, setOverview] = useState<ClosingOverviewResponse | null>(null);
  const [loadedToken, setLoadedToken] = useState(-1);
  const [reloadToken, setReloadToken] = useState(0);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedClosingId, setSelectedClosingId] = useState<string | null>(null);

  const loading = loadedToken !== reloadToken;

  useEffect(() => {
    let active = true;
    apiFetch<ClosingOverviewResponse>('/api/v1/closing/overview')
      .then((res) => {
        if (!active) return;
        setOverview(res);
        setLoadedToken(reloadToken);
      })
      .catch((err) => {
        if (!active) return;
        setLoadedToken(reloadToken);
        showToast({
          title: 'Erro ao carregar Fechamento e Parceria',
          description:
            err instanceof ApiClientError ? err.message : 'Verifique a conexão com o servidor.',
          tone: 'error',
        });
      });
    return () => {
      active = false;
    };
  }, [reloadToken, showToast]);

  const reload = () => setReloadToken((n) => n + 1);
  const kpis = overview?.kpis;
  const closings = overview?.closings ?? [];

  const columns: DataTableColumn<EventClosingRecord>[] = [
    {
      key: 'code',
      header: 'Código',
      sortable: true,
      sortValue: (row) => row.code,
      csvValue: (row) => row.code,
      render: (row) => (
        <span className="font-mono text-xs font-bold text-[#0099E5]">{row.code}</span>
      ),
    },
    {
      key: 'event',
      header: 'Festa / Cliente',
      sortable: true,
      sortValue: (row) => `${row.eventDate} ${row.title}`,
      csvValue: (row) => `${row.title} (${row.clientName})`,
      render: (row) => (
        <div className="min-w-0">
          <div className="truncate font-semibold text-[#0B1E38] dark:text-slate-100">
            {row.title}
          </div>
          <div className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
            {formatDateBR(row.eventDate)} · {row.clientName} · Parceria: {row.partnerName}
          </div>
        </div>
      ),
    },
    {
      key: 'grossRevenueCents',
      header: 'Receita Bruta',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.grossRevenueCents,
      csvValue: (row) => (row.grossRevenueCents / 100).toFixed(2),
      render: (row) => (
        <span className="font-semibold tabular-nums">{formatBRL(row.grossRevenueCents)}</span>
      ),
    },
    {
      key: 'structureFeeCents',
      header: '30% Estrutura',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.structureFeeCents,
      csvValue: (row) => (row.structureFeeCents / 100).toFixed(2),
      render: (row) => (
        <span className="tabular-nums text-[#475569] dark:text-slate-300">
          {formatBRL(row.structureFeeCents)}
        </span>
      ),
    },
    {
      key: 'distributableProfitCents',
      header: 'Lucro Partilhável',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.distributableProfitCents,
      csvValue: (row) => (row.distributableProfitCents / 100).toFixed(2),
      render: (row) => (
        <div className="text-right tabular-nums">
          <div
            className={`font-bold ${
              row.distributableProfitCents >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {formatBRL(row.distributableProfitCents)}
          </div>
          <div className="text-[11px] text-[#64748B]">
            Margem {formatFeePercentBps(row.marginPercentBps)}
          </div>
        </div>
      ),
    },
    {
      key: 'partnerNetTransferCents',
      header: 'Repasse Parceria',
      align: 'right',
      sortable: true,
      sortValue: (row) => row.partnerNetTransferCents,
      csvValue: (row) => (row.partnerNetTransferCents / 100).toFixed(2),
      render: (row) => (
        <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
          {formatBRL(row.partnerNetTransferCents)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      sortable: true,
      sortValue: (row) => row.status,
      csvValue: (row) => CLOSING_STATUS_LABELS[row.status as ClosingStatus] ?? row.status,
      render: (row) => (
        <StatusBadge
          variant={closingStatusVariant(row.status as ClosingStatus)}
          label={CLOSING_STATUS_LABELS[row.status as ClosingStatus] ?? row.status}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelectedClosingId(row.id)}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <Eye className="h-3.5 w-3.5 text-[#0099E5]" />
          Abrir DRE
        </button>
      ),
    },
  ];

  if (loading && !overview) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Barra superior de ações */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400">
          <Handshake className="h-4 w-4 text-[#0099E5]" />
          <span>
            Apuração consolidada por festa: Base Única, 30% Estrutura ZiNC, Pix de Compras e Relatórios ZiNC / Parceria.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <a
              href="/api/v1/closing/export/csv"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar CSV
            </a>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#007AB8]"
            >
              <Plus className="h-4 w-4" />
              Iniciar Fechamento
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Faturamento Consolidado"
          value={formatBRL(kpis?.totalGrossRevenueCents ?? 0)}
          helper={`${kpis?.totalClosings ?? 0} fechamentos (${kpis?.concludedCount ?? 0} concluídos)`}
          tone="primary"
        />
        <StatCard
          label="30% Estrutura ZiNC"
          value={formatBRL(kpis?.totalStructureFeeCents ?? 0)}
          helper={`Pix de compras: ${formatBRL(kpis?.totalPixPurchasesCents ?? 0)}`}
          tone="default"
        />
        <StatCard
          label="Lucro Partilhável"
          value={formatBRL(kpis?.totalDistributableProfitCents ?? 0)}
          helper={`${kpis?.openCount ?? 0} em conferência / abertos`}
          tone={(kpis?.totalDistributableProfitCents ?? 0) >= 0 ? 'success' : 'danger'}
        />
        <StatCard
          label="Repasses Parceria"
          value={formatBRL(kpis?.totalPartnerTransferCents ?? 0)}
          helper="Cota de lucro + reembolsos Pix"
          tone="amber"
        />
      </div>

      {/* Lista de Fechamentos */}
      <SectionCard
        title="Fechamentos de Eventos e Parceria"
        description="Acompanhe a DRE individual de cada festa, lance compras via Pix ou extras e emita os relatórios oficiais ZiNC e Parceria."
        className="flex min-h-0 flex-1 flex-col"
      >
        {closings.length === 0 ? (
          <EmptyState
            illustration="document"
            title="Nenhum fechamento financeiro de festa iniciado"
            description="Selecione um evento confirmado da Agenda para consolidar automaticamente contratos, recebimentos, estoque e despesas na Base Única."
            actionLabel={canCreate ? 'Iniciar primeiro fechamento' : undefined}
            onAction={canCreate ? () => setShowCreateModal(true) : undefined}
          />
        ) : (
          <DataTable
            rows={closings}
            columns={columns}
            rowKey={(row) => row.id}
            searchPlaceholder="Buscar por código FEC, evento, cliente ou parceria..."
            searchPredicate={(row, q) =>
              `${row.code} ${row.title} ${row.clientName} ${row.partnerName}`
                .toLowerCase()
                .includes(q)
            }
            filterLabel="Situação"
            filterOptions={[
              { label: 'Todas', value: 'all' },
              { label: 'Em conferência', value: 'em_conferencia' },
              { label: 'Concluídos', value: 'concluido' },
              { label: 'Reabertos', value: 'reaberto' },
            ]}
            filterPredicate={(row, val) => (val === 'all' ? true : row.status === val)}
            csvFilename="fechamento-parceria-zinc.csv"
          />
        )}
      </SectionCard>

      <CreateClosingModal
        open={showCreateModal}
        availableEvents={overview?.availableEvents ?? []}
        onClose={() => setShowCreateModal(false)}
        onCreated={(id) => {
          reload();
          setSelectedClosingId(id);
        }}
      />

      <ClosingDetailModal
        closingId={selectedClosingId}
        bankAccounts={overview?.bankAccounts ?? []}
        canCreate={canCreate}
        canEdit={canEdit}
        canApprove={canApprove}
        canExport={canExport}
        onClose={() => setSelectedClosingId(null)}
        onChanged={reload}
      />
    </div>
  );
}
