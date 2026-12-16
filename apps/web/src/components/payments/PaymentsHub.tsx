import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PAYMENT_CHARGE_CHANNEL_LABELS,
  PAYMENT_TRANSACTION_STATUS_LABELS,
  TERMINAL_CONNECTION_MODE_LABELS,
  formatBRL,
  formatDateBR,
  formatFeePercentBps,
  type PaymentTransactionStatus,
} from '@zinc/shared';
import {
  CreditCard,
  Download,
  Edit3,
  Plus,
  QrCode,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  ConfirmDialog,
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
import { PaymentChargeModal } from './PaymentChargeModal';
import { PaymentDetailModal } from './PaymentDetailModal';
import { TerminalFormModal } from './TerminalFormModal';
import type {
  CardTerminalRecord,
  PaymentTransactionRecord,
  PaymentsOverviewResponse,
} from './types';

function paymentStatusVariant(status: PaymentTransactionStatus): StatusVariant {
  switch (status) {
    case 'confirmada':
      return 'success';
    case 'pendente':
    case 'aguardando_confirmacao':
      return 'amber';
    case 'estornada_parcial':
      return 'warning';
    case 'estornada_total':
    case 'cancelada':
    case 'expirada':
      return 'danger';
  }
}

export function PaymentsHub() {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('payments:create');
  const canEdit = hasPermission('payments:edit');
  const canApproveRefund = hasPermission('payments:approve');
  const canExport = hasPermission('payments:export');

  const [overview, setOverview] = useState<PaymentsOverviewResponse | null>(null);
  const [loadedToken, setLoadedToken] = useState(-1);
  const [reloadToken, setReloadToken] = useState(0);
  const [subView, setSubView] = useState<'charges' | 'terminals'>('charges');

  const [showChargeModal, setShowChargeModal] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [showTerminalModal, setShowTerminalModal] = useState(false);
  const [editingTerminal, setEditingTerminal] = useState<CardTerminalRecord | null>(null);
  const [deletingTerminal, setDeletingTerminal] = useState<CardTerminalRecord | null>(null);

  const loading = loadedToken !== reloadToken;

  useEffect(() => {
    let active = true;
    apiFetch<PaymentsOverviewResponse>('/api/v1/payments/overview')
      .then((res) => {
        if (!active) return;
        setOverview(res);
        setLoadedToken(reloadToken);
      })
      .catch((err) => {
        if (!active) return;
        setLoadedToken(reloadToken);
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Erro ao carregar Pix e Maquininhas.',
          tone: 'error',
        });
      });

    return () => {
      active = false;
    };
  }, [reloadToken, showToast]);

  const reload = async () => {
    setReloadToken((v) => v + 1);
  };

  const handleDeleteTerminal = async () => {
    if (!deletingTerminal) return;
    try {
      await apiFetch(`/api/v1/payments/terminals/${deletingTerminal.id}`, {
        method: 'DELETE',
      });
      showToast({ title: `Maquininha "${deletingTerminal.name}" removida.`, tone: 'info' });
      setDeletingTerminal(null);
      await reload();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao remover maquininha.',
        tone: 'error',
      });
    }
  };

  const columns: DataTableColumn<PaymentTransactionRecord>[] = [
    {
      key: 'code',
      header: 'Código',
      render: (row) => (
        <div>
          <span className="font-mono text-xs font-bold text-[#0099E5]">{row.code}</span>
          <span className="block text-[11px] tabular-nums text-[#64748B] dark:text-slate-400">
            {formatDateBR(row.issueDate)}
          </span>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Cobrança / Vínculo',
      render: (row) => (
        <div className="max-w-[260px]">
          <p className="truncate font-semibold text-[#0B1E38] dark:text-slate-100">{row.title}</p>
          <p className="truncate text-[11px] text-[#64748B] dark:text-slate-400">
            {row.client?.fullName ?? 'Sem cliente'}
            {row.buffetEvent ? ` · ${row.buffetEvent.code}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'channel',
      header: 'Meio / Maquininha',
      render: (row) => (
        <div>
          <span className="block text-xs font-medium text-[#0B1E38] dark:text-slate-200">
            {PAYMENT_CHARGE_CHANNEL_LABELS[row.channel]}
          </span>
          <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
            {row.terminal
              ? `${row.terminal.brand} (${row.terminal.name})`
              : row.pixKeyUsed
                ? `Pix ${row.pixKeyUsed}`
                : '-'}
          </span>
        </div>
      ),
    },
    {
      key: 'gross',
      header: 'Bruto / Taxa',
      align: 'right',
      render: (row) => (
        <div className="tabular-nums">
          <span className="block font-bold text-[#0B1E38] dark:text-slate-100">
            {formatBRL(row.grossAmountCents)}
          </span>
          <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
            {row.feeAmountCents > 0
              ? `Taxa -${formatBRL(row.feeAmountCents)} (${formatFeePercentBps(row.feeBps)})`
              : 'Taxa 0,00%'}
          </span>
        </div>
      ),
    },
    {
      key: 'net',
      header: 'Líquido',
      align: 'right',
      render: (row) => (
        <div className="tabular-nums">
          <span className="block font-bold text-[#10B981]">
            {formatBRL(row.netAmountCents)}
          </span>
          <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
            {row.reconciled ? 'Conciliada' : 'A conciliar'}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      render: (row) => (
        <StatusBadge
          variant={paymentStatusVariant(row.status)}
          label={PAYMENT_TRANSACTION_STATUS_LABELS[row.status]}
        />
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => (
        <button
          type="button"
          onClick={() => setSelectedTxId(row.id)}
          className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          Abrir
        </button>
      ),
    },
  ];

  if (loading && !overview) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const kpis = overview?.kpis;
  const transactions = overview?.transactions ?? [];
  const terminals = overview?.terminals ?? [];
  const hasPixKey = Boolean(overview?.companyPix.pixKey?.trim());

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Barra superior de ações */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setSubView('charges')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === 'charges'
                ? 'bg-[#0099E5] text-white'
                : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-300'
            }`}
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            Cobranças Pix e Cartão ({transactions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('terminals')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === 'terminals'
                ? 'bg-[#0099E5] text-white'
                : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-300'
            }`}
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
            Maquininhas e Taxas ({terminals.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && transactions.length > 0 && (
            <a
              href="/api/v1/payments/reconciliation/export"
              download="conciliacao-pix-maquininhas-zinc.csv"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Exportar Conciliação
            </a>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditingTerminal(null);
                setShowTerminalModal(true);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <CreditCard className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
              Nova Maquininha
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowChargeModal(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Nova Cobrança Pix / Cartão
            </button>
          )}
        </div>
      </div>

      {!hasPixKey && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              Nenhuma chave Pix padrão cadastrada no ZiNC Buffet. Cadastre a chave Pix da empresa para gerar QR Codes automaticamente em 1 clique.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/administracao?aba=empresa')}
            className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 shadow-xs hover:bg-amber-100 dark:bg-slate-800 dark:text-amber-200"
          >
            Configurar chave Pix
          </button>
        </div>
      )}

      {/* KPIs compactos */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Recebido Bruto"
          value={formatBRL(kpis?.grossConfirmedCents ?? 0)}
          helper={`${kpis?.confirmedCount ?? 0} cobranças confirmadas`}
          tone="primary"
        />
        <StatCard
          label="Líquido ziNC"
          value={formatBRL(kpis?.netConfirmedCents ?? 0)}
          helper={`Pix: ${formatBRL(kpis?.pixConfirmedCents ?? 0)}`}
          tone="success"
        />
        <StatCard
          label="Taxas de Cartão"
          value={formatBRL(kpis?.totalFeesCents ?? 0)}
          helper={`Cartão/Link: ${formatBRL((kpis?.cardConfirmedCents ?? 0) + (kpis?.linkConfirmedCents ?? 0))}`}
          tone="warning"
        />
        <StatCard
          label="Pendentes / Estornos"
          value={String(kpis?.pendingCount ?? 0)}
          helper={`Estornado: ${formatBRL(kpis?.totalRefundedCents ?? 0)}`}
          tone={(kpis?.pendingCount ?? 0) > 0 ? 'amber' : 'default'}
        />
      </div>

      {/* Área principal */}
      {subView === 'charges' ? (
        <SectionCard
          title="Cobranças Pix, Links e Maquininhas"
          description="Emita QR Codes Pix BCB offline, registre vendas SumUp/maquininhas com cálculo automático de taxa e concilie com o Financeiro."
          className="flex min-h-0 flex-1 flex-col"
        >
          {transactions.length === 0 ? (
            <EmptyState
              illustration="document"
              title="Nenhuma cobrança Pix ou de maquininha registrada"
              description="Gere a primeira cobrança Pix com QR Code ou lance uma venda passada na SumUp vinculada ao contrato ou parcela do cliente."
              actionLabel={canCreate ? 'Gerar primeira cobrança' : undefined}
              onAction={canCreate ? () => setShowChargeModal(true) : undefined}
            />
          ) : (
            <DataTable
              rows={transactions}
              columns={columns}
              rowKey={(row) => row.id}
              searchPlaceholder="Buscar por código, título, cliente, evento ou NSU..."
              searchPredicate={(row, q) =>
                `${row.code} ${row.title} ${row.client?.fullName ?? ''} ${row.buffetEvent?.code ?? ''} ${row.nsuOrAuthCode} ${row.pixTxid}`
                  .toLowerCase()
                  .includes(q)
              }
              filterLabel="Situação"
              filterOptions={[
                { label: 'Todas', value: 'all' },
                { label: 'Pendentes', value: 'pendentes' },
                { label: 'Confirmadas', value: 'confirmada' },
                { label: 'Estornadas', value: 'estornadas' },
                { label: 'Não conciliadas', value: 'nao_conciliadas' },
              ]}
              filterPredicate={(row, val) => {
                if (val === 'all') return true;
                if (val === 'pendentes') {
                  return row.status === 'pendente' || row.status === 'aguardando_confirmacao';
                }
                if (val === 'confirmada') return row.status === 'confirmada';
                if (val === 'estornadas') {
                  return row.status === 'estornada_parcial' || row.status === 'estornada_total';
                }
                if (val === 'nao_conciliadas') return !row.reconciled;
                return true;
              }}
              csvFilename="cobrancas-pix-maquininhas-zinc.csv"
            />
          )}
        </SectionCard>
      ) : (
        <SectionCard
          title="Maquininhas Cadastradas (SumUp e outras marcas)"
          description="Mantenha as taxas de débito, crédito à vista/parcelado, Pix na máquina e prazos de repasse sempre atualizados."
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {terminals.length === 0 ? (
            <EmptyState
              illustration="document"
              title="Nenhuma maquininha cadastrada"
              description="Cadastre sua SumUp ou outro terminal para calcular automaticamente as taxas de cartão e prazos de recebimento."
              actionLabel={canEdit ? 'Cadastrar primeira maquininha' : undefined}
              onAction={
                canEdit
                  ? () => {
                      setEditingTerminal(null);
                      setShowTerminalModal(true);
                    }
                  : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {terminals.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                            {t.name}
                          </h3>
                          {t.isDefault && <StatusBadge variant="info" label="Padrão" />}
                          <StatusBadge
                            variant={t.active ? 'success' : 'neutral'}
                            label={t.active ? 'Ativa' : 'Inativa'}
                          />
                        </div>
                        <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                          {t.brand} {t.model} · {TERMINAL_CONNECTION_MODE_LABELS[t.connectionMode]}
                          {t.defaultBankAccount ? ` · Destino: ${t.defaultBankAccount.name}` : ''}
                        </p>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTerminal(t);
                              setShowTerminalModal(true);
                            }}
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1E38] dark:hover:bg-slate-800"
                            aria-label={`Editar ${t.name}`}
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTerminal(t)}
                            className="rounded-lg p-1.5 text-[#64748B] hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-slate-800"
                            aria-label={`Excluir ${t.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#F8FAFC] p-2.5 text-xs tabular-nums dark:bg-slate-950/60">
                      <div>
                        <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                          Débito
                        </span>
                        <span className="font-bold text-[#0B1E38] dark:text-slate-100">
                          {formatFeePercentBps(t.debitFeeBps)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                          Crédito 1x
                        </span>
                        <span className="font-bold text-[#0B1E38] dark:text-slate-100">
                          {formatFeePercentBps(t.creditCashFeeBps)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                          2x–6x / 7x–12x
                        </span>
                        <span className="font-bold text-[#0B1E38] dark:text-slate-100">
                          {formatFeePercentBps(t.creditInstallment2To6FeeBps)} /{' '}
                          {formatFeePercentBps(t.creditInstallment7To12FeeBps)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {showChargeModal && overview && (
        <PaymentChargeModal
          companyPix={overview.companyPix}
          terminals={overview.terminals}
          bankAccounts={overview.bankAccounts}
          clients={overview.clients}
          events={overview.events}
          contracts={overview.contracts}
          openInstallments={overview.openInstallments}
          onClose={() => setShowChargeModal(false)}
          onCreated={async (createdId) => {
            await reload();
            setSelectedTxId(createdId);
          }}
        />
      )}

      {selectedTxId && overview && (
        <PaymentDetailModal
          transactionId={selectedTxId}
          bankAccounts={overview.bankAccounts}
          canCreate={canCreate}
          canEdit={canEdit}
          canApproveRefund={canApproveRefund}
          onClose={() => setSelectedTxId(null)}
          onMutated={reload}
        />
      )}

      {showTerminalModal && overview && (
        <TerminalFormModal
          bankAccounts={overview.bankAccounts}
          editingTerminal={editingTerminal}
          onClose={() => {
            setShowTerminalModal(false);
            setEditingTerminal(null);
          }}
          onSaved={reload}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingTerminal)}
        title="Remover maquininha?"
        description={`A maquininha "${deletingTerminal?.name ?? ''}" será desativada para novas cobranças, preservando o histórico passado.`}
        confirmLabel="Remover"
        danger
        onCancel={() => setDeletingTerminal(null)}
        onConfirm={handleDeleteTerminal}
      />
    </div>
  );
}
