import { useCallback, useEffect, useState } from 'react';
import {
  CONTRACT_STATUS_LABELS,
  formatBRL,
  formatDateBR,
} from '@zinc/shared';
import {
  CheckCircle2,
  Clock,
  Download,
  FileSignature,
  Plus,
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
  Tabs,
  useToast,
  type DataTableColumn,
  type TabItem,
} from '../ui';
import { ContractDetailModal, contractStatusToVariant } from './ContractDetailModal';
import { ContractFormModal } from './ContractFormModal';
import { TemplatesPanel } from './TemplatesPanel';
import type { ContractRow, ContractsOverviewResponse } from './types';

export function ContractsHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('contracts:create');
  const canEdit = hasPermission('contracts:edit');
  const canDelete = hasPermission('contracts:delete');
  const canApprove = hasPermission('contracts:approve');
  const canExport = hasPermission('contracts:export') || hasPermission('contracts:view');

  const [subTab, setSubTab] = useState('contratos');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<ContractsOverviewResponse | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<ContractRow | null>(null);
  const [selectedContractId, setSelectedContractId] = useState<string | null>(null);

  const apiBase = resolveApiBaseUrl('');

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<ContractsOverviewResponse>('/api/v1/contracts/overview');
      setOverview(res);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível carregar os contratos do ZiNC Buffet.',
        tone: 'error',
      });
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<ContractsOverviewResponse>('/api/v1/contracts/overview')
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar os contratos do ZiNC Buffet.',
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

  const openNewContract = () => {
    setEditingContract(null);
    setFormOpen(true);
  };

  const openEditContract = (row: ContractRow) => {
    setSelectedContractId(null);
    setEditingContract(row);
    setFormOpen(true);
  };

  const columns: DataTableColumn<ContractRow>[] = [
    {
      key: 'code',
      header: 'Contrato',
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
            {r.buffetEventCode ? ` · Festa ${r.buffetEventCode}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'eventDate',
      header: 'Data da Festa',
      sortable: true,
      sortValue: (r) => r.eventDate,
      render: (r) => (
        <div className="tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            {r.eventDate ? formatDateBR(r.eventDate) : 'A definir'}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {r.venueName || 'Salão ZiNC Buffet'}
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
      render: (r) => <span className="font-semibold tabular-nums">{r.guestCount}</span>,
    },
    {
      key: 'addendums',
      header: 'Aditivos',
      align: 'center',
      sortable: true,
      sortValue: (r) => r.addendumsCount,
      render: (r) => (
        <span className="font-mono text-xs tabular-nums text-[#0B1E38] dark:text-slate-200">
          {r.addendumsCount}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Valor Vigente',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.finalAmountCents,
      render: (r) => (
        <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
          {formatBRL(r.finalAmountCents)}
        </span>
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
            label={CONTRACT_STATUS_LABELS[r.status]}
            variant={contractStatusToVariant(r.status)}
          />
          {r.signedByName && (
            <p className="mt-0.5 text-[10px] text-[#64748B] dark:text-slate-400">
              Por {r.signedByName}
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
              href={`${apiBase}/api/v1/contracts/${r.id}/pdf?download=1`}
              download={`${r.code}-v${r.version}.pdf`}
              title="Baixar PDF"
              className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
            </a>
          )}
          <button
            type="button"
            onClick={() => setSelectedContractId(r.id)}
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

  const selectedRow = overview.contracts.find((c) => c.id === selectedContractId) ?? null;

  const tabs: TabItem[] = [
    {
      id: 'contratos',
      label: `Contratos Emitidos (${overview.contracts.length})`,
      content: (
        <SectionCard
          title="Contratos de Eventos do ZiNC Buffet"
          description="Emita contratos a partir de modelos, colete assinaturas com hash SHA-256, controle versões e aprove aditivos."
          actions={
            canCreate ? (
              <button
                type="button"
                onClick={openNewContract}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Novo Contrato</span>
              </button>
            ) : undefined
          }
        >
          <DataTable
            rows={overview.contracts}
            columns={columns}
            rowKey={(r) => r.id}
            searchPlaceholder="Buscar por código, título, cliente ou festa..."
            searchPredicate={(r, q) =>
              `${r.code} ${r.title} ${r.clientName} ${r.buffetEventCode} ${r.venueName}`
                .toLowerCase()
                .includes(q)
            }
            filterLabel="Situação"
            filterOptions={Object.entries(CONTRACT_STATUS_LABELS).map(([value, label]) => ({
              value,
              label,
            }))}
            filterPredicate={(r, filterValue) => r.status === filterValue}
            csvFilename="contratos-eventos-zinc.csv"
            emptyTitle="Nenhum contrato emitido ainda"
            emptyDescription="Gere o primeiro contrato a partir de um modelo padrão ou vinculado a um evento da agenda."
            emptyActionLabel={canCreate ? 'Emitir Primeiro Contrato' : undefined}
            onEmptyAction={canCreate ? openNewContract : undefined}
          />
        </SectionCard>
      ),
    },
    {
      id: 'modelos',
      label: `Modelos de Contrato (${overview.templates.length})`,
      content: (
        <TemplatesPanel
          templates={overview.templates}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          onReload={loadAll}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Contratos ativos"
            value={overview.kpis.totalContracts - overview.kpis.cancelledCount}
            helper={`${overview.kpis.draftCount} em rascunho`}
            icon={FileSignature}
            tone="primary"
          />
          <StatCard
            label="Aguardando assinatura"
            value={overview.kpis.awaitingSignatureCount}
            helper="Pendentes de coleta"
            icon={Clock}
            tone={overview.kpis.awaitingSignatureCount > 0 ? 'amber' : 'default'}
          />
          <StatCard
            label="Assinados / Vigentes"
            value={overview.kpis.signedCount}
            helper={`${formatBRL(overview.kpis.signedAmountCents)} assinados`}
            icon={CheckCircle2}
            tone="success"
          />
          <StatCard
            label="Valor total contratado"
            value={formatBRL(overview.kpis.totalContractedCents)}
            helper="Soma vigente com aditivos"
            icon={Wallet}
            tone="default"
          />
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={openNewContract}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#007AB8]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Contrato</span>
          </button>
        )}
      </div>

      <Tabs items={tabs} activeId={subTab} onChange={setSubTab} fillViewport />

      {formOpen && (
        <ContractFormModal
          key={editingContract?.id ?? 'new-contract'}
          initialContract={editingContract}
          templates={overview.templates}
          clients={overview.clients}
          buffetEvents={overview.buffetEvents}
          consultants={overview.consultants}
          companySummary={overview.companySummary}
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await loadAll();
          }}
        />
      )}

      {selectedContractId && (
        <ContractDetailModal
          key={selectedContractId}
          contractId={selectedContractId}
          sourceRow={selectedRow}
          canEdit={canEdit}
          canDelete={canDelete}
          canApprove={canApprove}
          canExport={canExport}
          onClose={() => setSelectedContractId(null)}
          onEdit={openEditContract}
          onChanged={loadAll}
        />
      )}
    </div>
  );
}
