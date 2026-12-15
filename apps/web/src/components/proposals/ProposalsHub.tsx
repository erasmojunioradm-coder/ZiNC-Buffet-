import { useCallback, useEffect, useState } from 'react';
import {
  PROPOSAL_STATUS_LABELS,
  formatBRL,
  formatDateBR,
} from '@zinc/shared';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  TrendingUp,
  Wallet,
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
import { ProposalDetailModal, proposalStatusToVariant } from './ProposalDetailModal';
import { ProposalFormModal } from './ProposalFormModal';
import type { ProposalDetailResponse, ProposalRow, ProposalsOverviewResponse } from './types';

export function ProposalsHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('proposals:create');
  const canEdit = hasPermission('proposals:edit');
  const canDelete = hasPermission('proposals:delete');
  const canApproveDiscount = hasPermission('proposals:approve');
  const canExport = hasPermission('proposals:export') || hasPermission('proposals:view');
  const canConvertContract = hasPermission('contracts:create');

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<ProposalsOverviewResponse | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingDetail, setEditingDetail] = useState<ProposalDetailResponse['item'] | null>(null);
  const [selectedProposalId, setSelectedProposalId] = useState<string | null>(null);

  const apiBase = resolveApiBaseUrl('');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<ProposalsOverviewResponse>('/api/v1/proposals/overview');
      setOverview(res);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível carregar as propostas comerciais.',
        tone: 'error',
      });
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<ProposalsOverviewResponse>('/api/v1/proposals/overview')
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar as propostas comerciais.',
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

  const openNewProposal = () => {
    setEditingDetail(null);
    setFormOpen(true);
  };

  const openEditProposal = (detail: ProposalDetailResponse['item']) => {
    setSelectedProposalId(null);
    setEditingDetail(detail);
    setFormOpen(true);
  };

  const columns: DataTableColumn<ProposalRow>[] = [
    {
      key: 'code',
      header: 'Proposta',
      sortable: true,
      sortValue: (r) => r.code,
      csvValue: (r) => `${r.code} - ${r.title}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            <span className="mr-1.5 font-mono text-xs text-[#0099E5]">{r.code}</span>
            <span className="mr-1.5 text-[11px] font-medium text-[#64748B]">v{r.version}</span>
            {r.title}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Cliente: {r.clientName}
            {r.packageName ? ` · ${r.packageName}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'eventDate',
      header: 'Evento / Validade',
      sortable: true,
      sortValue: (r) => r.eventDate || r.validUntilDate,
      render: (r) => (
        <div className="tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            {r.eventDate ? formatDateBR(r.eventDate) : 'Data a definir'}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            Válida até {formatDateBR(r.validUntilDate)}
          </p>
        </div>
      ),
    },
    {
      key: 'guests',
      header: 'Convidados',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.guestCount,
      render: (r) => (
        <div className="text-right tabular-nums">
          <span className="font-semibold">{r.guestCount}</span>
          <p className="text-[11px] text-[#64748B]">
            {r.adultsCount} ad / {r.childrenCount} cr
          </p>
        </div>
      ),
    },
    {
      key: 'finalAmount',
      header: 'Orçamento',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.finalAmountCents,
      render: (r) => (
        <div className="text-right tabular-nums">
          <span className="font-semibold text-[#0B1E38] dark:text-white">
            {formatBRL(r.finalAmountCents)}
          </span>
          <p className="text-[11px] text-[#059669]">
            Margem est.: {formatBRL(r.estimatedMarginCents)}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => (
        <div>
          <StatusBadge
            label={PROPOSAL_STATUS_LABELS[r.status]}
            variant={proposalStatusToVariant(r.status)}
          />
          {r.convertedContractCode && (
            <p className="mt-0.5 font-mono text-[10px] text-[#059669]">
              Contrato {r.convertedContractCode}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          {canExport && (
            <a
              href={`${apiBase}/api/v1/proposals/${r.id}/pdf?download=1`}
              download={`${r.code}-v${r.version}.pdf`}
              title="Baixar PDF do orçamento"
              className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setSelectedProposalId(r.id)}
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Propostas em aberto"
            value={overview.kpis.openCount}
            helper={`${overview.kpis.negotiatingCount} em negociação`}
            icon={FileSpreadsheet}
            tone="primary"
          />
          <StatCard
            label="Valor em negociação"
            value={formatBRL(overview.kpis.openPipelineCents)}
            helper="Rascunhos, enviadas e negociação"
            icon={Wallet}
            tone="amber"
          />
          <StatCard
            label="Aprovadas / Convertidas"
            value={overview.kpis.approvedOrConvertedCount}
            helper={`${overview.kpis.convertedCount} já viraram contrato`}
            icon={CheckCircle2}
            tone="success"
          />
          <StatCard
            label="Taxa de conversão"
            value={`${overview.kpis.conversionRatePercent}%`}
            helper={`${formatBRL(overview.kpis.wonAmountCents)} fechados`}
            icon={TrendingUp}
            tone="default"
          />
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openNewProposal}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#007AB8]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nova Proposta</span>
          </button>
        )}
      </div>

      <SectionCard
        title="Propostas e Orçamentos Comerciais"
        description="Monte orçamentos por pacote e extras com cálculo de margem, gere PDF offline e converta propostas aprovadas diretamente em Contrato + Agenda."
      >
        <DataTable
          rows={overview.proposals}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Buscar por código, título, cliente ou pacote..."
          searchPredicate={(r, q) =>
            `${r.code} ${r.title} ${r.clientName} ${r.packageName} ${r.venueName}`
              .toLowerCase()
              .includes(q)
          }
          filterLabel="Situação"
          filterOptions={Object.entries(PROPOSAL_STATUS_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          filterPredicate={(r, filterValue) => r.status === filterValue}
          csvFilename="propostas-orcamentos-zinc.csv"
          emptyTitle="Nenhuma proposta emitida ainda"
          emptyDescription="Crie seu primeiro orçamento com pacotes do cardápio, extras e envio em PDF para o cliente."
          emptyActionLabel={canCreate ? 'Criar Primeira Proposta' : undefined}
          onEmptyAction={canCreate ? openNewProposal : undefined}
        />
      </SectionCard>

      {formOpen && (
        <ProposalFormModal
          key={editingDetail?.id ?? 'new-proposal'}
          initialProposal={editingDetail}
          clients={overview.clients}
          buffetEvents={overview.buffetEvents}
          packages={overview.packages}
          extraServices={overview.extraServices}
          venues={overview.venues}
          consultants={overview.consultants}
          canApproveDiscount={canApproveDiscount}
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await loadAll();
          }}
        />
      )}

      {selectedProposalId && (
        <ProposalDetailModal
          key={selectedProposalId}
          proposalId={selectedProposalId}
          contractTemplates={overview.contractTemplates}
          venues={overview.venues}
          canEdit={canEdit}
          canCreate={canCreate}
          canDelete={canDelete}
          canConvertContract={canConvertContract}
          canExport={canExport}
          onClose={() => setSelectedProposalId(null)}
          onEdit={openEditProposal}
          onChanged={loadAll}
        />
      )}
    </div>
  );
}
