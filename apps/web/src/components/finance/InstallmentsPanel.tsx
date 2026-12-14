import { useMemo, useState, type FormEvent } from 'react';
import {
  FINANCE_ORIGIN_LABELS,
  INSTALLMENT_INTERVAL_LABELS,
  INSTALLMENT_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  calculateLateCharges,
  formatBRL,
  generateInstallmentSchedule,
  getSaoPauloDateKey,
  type FinanceEntryType,
  type FinanceOrigin,
  type InstallmentInterval,
  type PaymentMethod,
} from '@zinc/shared';
import {
  CheckCircle2,
  Eye,
  Paperclip,
  Plus,
  Receipt,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  DataTable,
  DatePicker,
  EmptyState,
  FormField,
  MoneyInput,
  SectionCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import type {
  BankAccountRecord,
  ChartAccountRecord,
  CostCenterRecord,
  FinanceInstallmentRow,
  FinanceSettlementRecord,
  SimpleClientOption,
  SimpleSupplierOption,
} from './types';

function formatIsoDateBR(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export interface InstallmentsPanelProps {
  installments: FinanceInstallmentRow[];
  chartAccounts: ChartAccountRecord[];
  costCenters: CostCenterRecord[];
  bankAccounts: BankAccountRecord[];
  clients: SimpleClientOption[];
  suppliers: SimpleSupplierOption[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  onRefresh: () => Promise<void>;
}

type FilterView = 'todas' | 'receber' | 'pagar' | 'abertas' | 'vencidas' | 'pagas';

export function InstallmentsPanel({
  installments,
  chartAccounts,
  costCenters,
  bankAccounts,
  clients,
  suppliers,
  canCreate,
  canEdit,
  canDelete,
  canApprove,
  onRefresh,
}: InstallmentsPanelProps) {
  const { showToast } = useToast();
  const today = getSaoPauloDateKey();

  const [filterView, setFilterView] = useState<FilterView>('todas');
  const [search, setSearch] = useState('');

  // Modal de criação (Lançamento manual / Despesa avulsa)
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [entryType, setEntryType] = useState<FinanceEntryType>('receber');
  const [origin, setOrigin] = useState<FinanceOrigin>('manual');
  const [title, setTitle] = useState('');
  const [counterpartyName, setCounterpartyName] = useState('');
  const [clientId, setClientId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [chartAccountId, setChartAccountId] = useState('');
  const [costCenterId, setCostCenterId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [issueDate, setIssueDate] = useState(today);
  const [firstDueDate, setFirstDueDate] = useState(today);
  const [totalAmountCents, setTotalAmountCents] = useState(0);
  const [installmentInterval, setInstallmentInterval] = useState<InstallmentInterval>('unico');
  const [installmentsCount, setInstallmentsCount] = useState(1);
  const [finePercentStr, setFinePercentStr] = useState('2.00');
  const [dailyInterestPercentStr, setDailyInterestPercentStr] = useState('0.33');
  const [confirmImmediate, setConfirmImmediate] = useState(false);
  const [immediateBankAccountId, setImmediateBankAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  // Modal de Baixa (Parcial ou Total)
  const [settleTarget, setSettleTarget] = useState<FinanceInstallmentRow | null>(null);
  const [settleBankId, setSettleBankId] = useState('');
  const [settleDate, setSettleDate] = useState(today);
  const [settlePrincipalCents, setSettlePrincipalCents] = useState(0);
  const [settleFineCents, setSettleFineCents] = useState(0);
  const [settleInterestCents, setSettleInterestCents] = useState(0);
  const [settleDiscountCents, setSettleDiscountCents] = useState(0);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('pix');
  const [settleNotes, setSettleNotes] = useState('');
  const [savingSettle, setSavingSettle] = useState(false);

  // Modal de Detalhes / Anexos / Estorno
  const [detailTarget, setDetailTarget] = useState<FinanceInstallmentRow | null>(null);
  const [reverseTarget, setReverseTarget] = useState<FinanceSettlementRecord | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [reversing, setReversing] = useState(false);

  // Exclusão de lançamento sem baixas
  const [deleteEntryTarget, setDeleteEntryTarget] = useState<FinanceInstallmentRow | null>(null);

  const filteredInstallments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return installments.filter((row) => {
      if (filterView === 'receber' && row.entry.entryType !== 'receber') return false;
      if (filterView === 'pagar' && row.entry.entryType !== 'pagar') return false;
      if (
        filterView === 'abertas' &&
        !['aberta', 'parcial', 'estornada'].includes(row.status)
      ) {
        return false;
      }
      if (filterView === 'vencidas' && !row.isOverdue) return false;
      if (filterView === 'pagas' && row.status !== 'paga') return false;

      if (term) {
        const hay = `${row.entry.code} ${row.entry.title} ${row.entry.counterpartyName} ${row.entry.chartAccount.name} ${row.entry.costCenter?.name ?? ''}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [installments, filterView, search]);

  const availableChartsForType = useMemo(() => {
    const targetType = entryType === 'receber' ? 'receita' : 'despesa';
    return chartAccounts.filter((c) => c.type === targetType && c.active);
  }, [chartAccounts, entryType]);

  const schedulePreview = useMemo(() => {
    if (totalAmountCents <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(firstDueDate)) return [];
    try {
      return generateInstallmentSchedule({
        totalCents: totalAmountCents,
        count: installmentsCount,
        firstDueDate,
        interval: installmentInterval,
      });
    } catch {
      return [];
    }
  }, [totalAmountCents, installmentsCount, firstDueDate, installmentInterval]);

  const openCreateModal = (mode: 'receber' | 'pagar' | 'despesa_avulsa') => {
    const nextType: FinanceEntryType = mode === 'receber' ? 'receber' : 'pagar';
    const nextOrigin: FinanceOrigin = mode === 'despesa_avulsa' ? 'despesa_avulsa' : 'manual';
    const charts = chartAccounts.filter(
      (c) => c.type === (nextType === 'receber' ? 'receita' : 'despesa') && c.active,
    );
    const preferredChart =
      mode === 'despesa_avulsa'
        ? charts.find((c) => c.name.toLowerCase().includes('aluguel') || c.name.toLowerCase().includes('energia')) ??
          charts[0]
        : charts[0];
    const defaultAcc = bankAccounts.find((b) => b.isDefault && b.active) ?? bankAccounts.find((b) => b.active);

    setEntryType(nextType);
    setOrigin(nextOrigin);
    setTitle('');
    setCounterpartyName('');
    setClientId('');
    setSupplierId('');
    setChartAccountId(preferredChart?.id ?? '');
    setCostCenterId(costCenters[0]?.id ?? '');
    setPaymentMethod('pix');
    setIssueDate(today);
    setFirstDueDate(today);
    setTotalAmountCents(0);
    setInstallmentInterval('unico');
    setInstallmentsCount(1);
    setFinePercentStr('2.00');
    setDailyInterestPercentStr('0.33');
    setConfirmImmediate(false);
    setImmediateBankAccountId(defaultAcc?.id ?? '');
    setNotes('');
    setEntryModalOpen(true);
  };

  const handleEntryTypeChange = (nextType: FinanceEntryType) => {
    setEntryType(nextType);
    if (nextType === 'receber' && origin === 'despesa_avulsa') {
      setOrigin('manual');
    }
    const charts = chartAccounts.filter(
      (c) => c.type === (nextType === 'receber' ? 'receita' : 'despesa') && c.active,
    );
    setChartAccountId(charts[0]?.id ?? '');
    setClientId('');
    setSupplierId('');
  };

  const handleCreateEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (!chartAccountId) {
      showToast({ title: 'Selecione uma categoria do plano de contas.', tone: 'warning' });
      return;
    }
    if (totalAmountCents <= 0) {
      showToast({ title: 'Informe um valor total maior que zero.', tone: 'warning' });
      return;
    }

    const fineBps = Math.max(0, Math.round((Number.parseFloat(finePercentStr.replace(',', '.')) || 0) * 100));
    const interestBps = Math.max(
      0,
      Math.round((Number.parseFloat(dailyInterestPercentStr.replace(',', '.')) || 0) * 100),
    );

    setSavingEntry(true);
    try {
      await apiFetch('/api/v1/finance/entries', {
        method: 'POST',
        body: JSON.stringify({
          entryType,
          origin,
          title: title.trim(),
          counterpartyType: clientId ? 'cliente' : supplierId ? 'fornecedor' : 'outro',
          counterpartyName: counterpartyName.trim(),
          clientId: clientId || null,
          supplierId: supplierId || null,
          chartAccountId,
          costCenterId: costCenterId || null,
          defaultPaymentMethod: paymentMethod,
          issueDate,
          firstDueDate,
          totalAmountCents,
          installmentsCount: installmentInterval === 'unico' ? 1 : installmentsCount,
          installmentInterval,
          finePercentBps: fineBps,
          dailyInterestPercentBps: interestBps,
          notes: notes.trim(),
          confirmImmediateSettlement:
            (installmentInterval === 'unico' || installmentsCount === 1) && confirmImmediate,
          immediateBankAccountId:
            (installmentInterval === 'unico' || installmentsCount === 1) && confirmImmediate
              ? immediateBankAccountId || null
              : null,
        }),
      });
      showToast({
        title:
          origin === 'despesa_avulsa'
            ? 'Despesa operacional registrada.'
            : 'Lançamento financeiro criado com sucesso.',
        tone: 'success',
      });
      setEntryModalOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Não foi possível salvar o lançamento.',
        tone: 'error',
      });
    } finally {
      setSavingEntry(false);
    }
  };

  const openSettleModal = (row: FinanceInstallmentRow) => {
    const defaultAcc = bankAccounts.find((b) => b.isDefault && b.active) ?? bankAccounts.find((b) => b.active);
    const charges = calculateLateCharges({
      principalCents: row.amountCents,
      paidPrincipalCents: row.paidAmountCents,
      dueDate: row.dueDate,
      referenceDate: today,
      finePercentBps: row.entry.finePercentBps,
      dailyInterestPercentBps: row.entry.dailyInterestPercentBps,
    });

    setSettleTarget(row);
    setSettleBankId(defaultAcc?.id ?? '');
    setSettleDate(today);
    setSettlePrincipalCents(charges.outstandingPrincipalCents);
    setSettleFineCents(charges.fineCents);
    setSettleInterestCents(charges.interestCents);
    setSettleDiscountCents(0);
    setSettleMethod(row.entry.defaultPaymentMethod);
    setSettleNotes('');
  };

  const handleSettleDateChange = (nextDate: string) => {
    setSettleDate(nextDate);
    if (settleTarget && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      const charges = calculateLateCharges({
        principalCents: settleTarget.amountCents,
        paidPrincipalCents: settleTarget.paidAmountCents,
        dueDate: settleTarget.dueDate,
        referenceDate: nextDate,
        finePercentBps: settleTarget.entry.finePercentBps,
        dailyInterestPercentBps: settleTarget.entry.dailyInterestPercentBps,
      });
      setSettleFineCents(charges.fineCents);
      setSettleInterestCents(charges.interestCents);
    }
  };

  const handleConfirmSettlement = async (e: FormEvent) => {
    e.preventDefault();
    if (!settleTarget) return;
    if (!settleBankId) {
      showToast({ title: 'Selecione a conta ou caixa.', tone: 'warning' });
      return;
    }

    setSavingSettle(true);
    try {
      await apiFetch(`/api/v1/finance/installments/${settleTarget.id}/settle`, {
        method: 'POST',
        body: JSON.stringify({
          bankAccountId: settleBankId,
          settledDate: settleDate,
          principalCents: settlePrincipalCents,
          fineCents: settleFineCents,
          interestCents: settleInterestCents,
          discountCents: settleDiscountCents,
          paymentMethod: settleMethod,
          notes: settleNotes.trim(),
        }),
      });
      showToast({
        title:
          settleTarget.entry.entryType === 'receber'
            ? 'Recebimento confirmado e saldo atualizado.'
            : 'Pagamento confirmado e saldo atualizado.',
        tone: 'success',
      });
      setSettleTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar baixa.',
        tone: 'error',
      });
    } finally {
      setSavingSettle(false);
    }
  };

  const handleConfirmReverse = async (e: FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    setReversing(true);
    try {
      await apiFetch(`/api/v1/finance/settlements/${reverseTarget.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reverseReason.trim() }),
      });
      showToast({ title: 'Baixa financeira estornada com auditoria.', tone: 'success' });
      setReverseTarget(null);
      setReverseReason('');
      setDetailTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao estornar baixa.',
        tone: 'error',
      });
    } finally {
      setReversing(false);
    }
  };

  const handleDeleteEntry = async () => {
    if (!deleteEntryTarget) return;
    try {
      await apiFetch(`/api/v1/finance/entries/${deleteEntryTarget.entryId}`, {
        method: 'DELETE',
      });
      showToast({ title: 'Lançamento financeiro cancelado.', tone: 'success' });
      setDeleteEntryTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Não foi possível cancelar o lançamento.',
        tone: 'error',
      });
    }
  };

  const columns: DataTableColumn<FinanceInstallmentRow>[] = [
    {
      key: 'title',
      header: 'Lançamento',
      sortable: true,
      sortValue: (r) => `${r.entry.code} ${r.entry.title}`,
      csvValue: (r) => `${r.entry.code} - ${r.entry.title}`,
      render: (r) => (
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <StatusBadge
              label={r.entry.entryType === 'receber' ? 'Receber' : 'Pagar'}
              variant={r.entry.entryType === 'receber' ? 'success' : 'danger'}
            />
            <span className="font-mono text-xs text-[#64748B] dark:text-slate-400">
              {r.entry.code}
            </span>
            <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              ({r.installmentNumber}/{r.totalInstallments})
            </span>
          </div>
          <p className="mt-0.5 truncate font-semibold text-[#0B1E38] dark:text-slate-100">
            {r.entry.title}
          </p>
          <p className="truncate text-xs text-[#64748B] dark:text-slate-400">
            {r.entry.counterpartyName || FINANCE_ORIGIN_LABELS[r.entry.origin]} ·{' '}
            {r.entry.chartAccount.name}
            {r.entry.costCenter ? ` · ${r.entry.costCenter.name}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'dueDate',
      header: 'Vencimento',
      sortable: true,
      sortValue: (r) => r.dueDate,
      csvValue: (r) => r.dueDate,
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
            {formatIsoDateBR(r.dueDate)}
          </p>
          {r.isOverdue && (
            <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
              {r.lateCharges.daysOverdue} dia(s) em atraso
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Valor / Saldo',
      sortable: true,
      sortValue: (r) => r.amountCents,
      csvValue: (r) => formatBRL(r.amountCents),
      render: (r) => (
        <div className="tabular-nums">
          <p className="font-mono text-sm font-bold text-[#0B1E38] dark:text-slate-100">
            {formatBRL(r.amountCents)}
          </p>
          {r.paidAmountCents > 0 && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
              Pago: {formatBRL(r.paidAmountCents)}
            </p>
          )}
          {r.lateCharges.outstandingPrincipalCents > 0 &&
            (r.lateCharges.fineCents > 0 || r.lateCharges.interestCents > 0) && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Atualizado: {formatBRL(r.lateCharges.totalDueCents)}
              </p>
            )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      sortable: true,
      sortValue: (r) => r.status,
      csvValue: (r) => INSTALLMENT_STATUS_LABELS[r.status] ?? r.status,
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge
            label={r.isOverdue ? 'Vencida' : INSTALLMENT_STATUS_LABELS[r.status] ?? r.status}
            variant={
              r.status === 'paga'
                ? 'success'
                : r.isOverdue
                  ? 'danger'
                  : r.status === 'parcial'
                    ? 'warning'
                    : r.status === 'estornada'
                      ? 'neutral'
                      : 'info'
            }
          />
          {r.attachmentsCount > 0 && (
            <span
              className="inline-flex items-center gap-1 text-xs text-[#64748B] dark:text-slate-400"
              title={`${r.attachmentsCount} comprovante(s) anexado(s)`}
            >
              <Paperclip className="h-3.5 w-3.5" />
              {r.attachmentsCount}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      render: (r) => {
        const canSettleThis =
          canEdit && ['aberta', 'parcial', 'estornada'].includes(r.status);
        const hasActiveSettlement = r.settlements.some((s) => !s.reversedAt);
        return (
          <div className="flex items-center justify-end gap-1">
            {canSettleThis && (
              <button
                type="button"
                onClick={() => openSettleModal(r)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#0099E5] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {r.entry.entryType === 'receber' ? 'Receber' : 'Pagar'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setDetailTarget(r)}
              title="Detalhes, comprovantes e baixas"
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <Eye className="h-3.5 w-3.5" />
              Detalhes
            </button>
            {canDelete && !hasActiveSettlement && (
              <button
                type="button"
                onClick={() => setDeleteEntryTarget(r)}
                title="Cancelar lançamento"
                className="inline-flex min-h-[32px] items-center rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const remainingPrincipal = settleTarget
    ? Math.max(0, settleTarget.amountCents - settleTarget.paidAmountCents)
    : 0;
  const settleNetTotalCents = Math.max(
    0,
    settlePrincipalCents + settleFineCents + settleInterestCents - settleDiscountCents,
  );

  return (
    <div className="space-y-3">
      <SectionCard
        title="Contas a Receber e a Pagar"
        description="Controle manual, parcelamento automático, despesas operacionais avulsas, baixas parciais/totais e comprovantes"
        actions={
          canCreate ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openCreateModal('despesa_avulsa')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <Receipt className="h-4 w-4 text-[#0099E5]" strokeWidth={1.75} />
                Despesa avulsa
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('pagar')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <Plus className="h-4 w-4 text-rose-600" />
                Conta a pagar
              </button>
              <button
                type="button"
                onClick={() => openCreateModal('receber')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <Plus className="h-4 w-4" />
                Conta a receber
              </button>
            </div>
          ) : null
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-1 dark:border-slate-800 dark:bg-slate-950">
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'receber', label: 'A Receber' },
                { id: 'pagar', label: 'A Pagar' },
                { id: 'abertas', label: 'Em Aberto' },
                { id: 'vencidas', label: 'Vencidas' },
                { id: 'pagas', label: 'Quitadas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterView(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  filterView === tab.id
                    ? 'bg-[#0099E5] text-white'
                    : 'text-[#64748B] hover:text-[#0B1E38] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, título, cliente ou fornecedor..."
            className="min-h-[36px] w-full max-w-xs rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        {filteredInstallments.length === 0 ? (
          <EmptyState
            illustration="document"
            title="Nenhuma parcela encontrada neste filtro"
            description="Cadastre uma conta a receber, uma conta a pagar parcelada ou uma despesa operacional avulsa (aluguel, gás, luz, internet)."
            actionLabel={canCreate ? 'Novo lançamento financeiro' : undefined}
            onAction={canCreate ? () => openCreateModal('receber') : undefined}
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filteredInstallments}
            rowKey={(r) => r.id}
            searchPlaceholder="Filtrar tabela..."
            csvFilename="contas-receber-pagar-zinc.csv"
          />
        )}
      </SectionCard>

      {/* Modal: Novo lançamento / Despesa avulsa */}
      {entryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Novo lançamento financeiro"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {origin === 'despesa_avulsa'
                    ? 'Registrar Despesa Operacional Avulsa'
                    : 'Novo Lançamento Financeiro'}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  {origin === 'despesa_avulsa'
                    ? 'Aluguel de salão/cozinha, gás, energia, água, internet ou manutenção sem pedido de compra.'
                    : 'Parcelamento automático mensal, quinzenal ou semanal com rateio exato de centavos.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEntryModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEntry} className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FormField label="Natureza" required>
                  <select
                    value={entryType}
                    onChange={(e) => handleEntryTypeChange(e.target.value as FinanceEntryType)}
                    disabled={origin === 'despesa_avulsa'}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="receber">Conta a receber (Entrada)</option>
                    <option value="pagar">Conta a pagar (Saída)</option>
                  </select>
                </FormField>

                <FormField label="Origem do lançamento" required>
                  <select
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value as FinanceOrigin)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="manual">Lançamento manual</option>
                    {entryType === 'pagar' && (
                      <option value="despesa_avulsa">Despesa operacional avulsa</option>
                    )}
                    {entryType === 'receber' && (
                      <option value="pagamento_cliente">Pagamento de cliente</option>
                    )}
                  </select>
                </FormField>

                <FormField label="Forma de pagamento padrão" required>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {PAYMENT_METHOD_LABELS[pm]}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Descrição / Título" required>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      origin === 'despesa_avulsa'
                        ? 'Ex.: Aluguel salão principal, Gás GLP cozinha...'
                        : 'Ex.: Sinal festa 15 anos, Compra bebidas...'
                    }
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>

                {entryType === 'receber' ? (
                  <FormField label="Cliente cadastrado (opcional)">
                    <select
                      value={clientId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setClientId(id);
                        const found = clients.find((c) => c.id === id);
                        if (found) setCounterpartyName(found.fullName);
                      }}
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="">Informar nome livremente abaixo</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName}
                        </option>
                      ))}
                    </select>
                  </FormField>
                ) : (
                  <FormField label="Fornecedor cadastrado (opcional)">
                    <select
                      value={supplierId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSupplierId(id);
                        const found = suppliers.find((s) => s.id === id);
                        if (found) setCounterpartyName(found.tradeName || found.companyName);
                      }}
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="">Informar nome livremente abaixo</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.tradeName || s.companyName}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FormField label={entryType === 'receber' ? 'Pagador / Cliente' : 'Favorecido / Fornecedor'}>
                  <input
                    type="text"
                    value={counterpartyName}
                    onChange={(e) => setCounterpartyName(e.target.value)}
                    placeholder="Nome de quem paga ou recebe"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>

                <FormField label="Plano de Contas (Categoria)" required>
                  <select
                    required
                    value={chartAccountId}
                    onChange={(e) => setChartAccountId(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {availableChartsForType.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code ? `${c.code} · ` : ''}
                        {c.name}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Centro de Custo">
                  <select
                    value={costCenterId}
                    onChange={(e) => setCostCenterId(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Sem centro de custo</option>
                    {costCenters.map((cc) => (
                      <option key={cc.id} value={cc.id}>
                        {cc.code ? `${cc.code} · ` : ''}
                        {cc.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <FormField label="Valor Total" required>
                  <MoneyInput valueCents={totalAmountCents} onChangeCents={setTotalAmountCents} />
                </FormField>
                <FormField label="Data de Emissão" required>
                  <DatePicker value={issueDate} onChange={setIssueDate} />
                </FormField>
                <FormField label="1º Vencimento" required>
                  <DatePicker value={firstDueDate} onChange={setFirstDueDate} />
                </FormField>
                <FormField label="Periodicidade">
                  <select
                    value={installmentInterval}
                    onChange={(e) => {
                      const next = e.target.value as InstallmentInterval;
                      setInstallmentInterval(next);
                      if (next === 'unico') setInstallmentsCount(1);
                      else if (installmentsCount < 2) setInstallmentsCount(2);
                    }}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {(Object.keys(INSTALLMENT_INTERVAL_LABELS) as InstallmentInterval[]).map((k) => (
                      <option key={k} value={k}>
                        {INSTALLMENT_INTERVAL_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FormField label="Nº de Parcelas">
                  <input
                    type="number"
                    min={1}
                    max={60}
                    disabled={installmentInterval === 'unico'}
                    value={installmentInterval === 'unico' ? 1 : installmentsCount}
                    onChange={(e) =>
                      setInstallmentsCount(Math.max(1, Math.min(60, Number(e.target.value) || 1)))
                    }
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Multa por atraso (%)">
                  <input
                    type="text"
                    value={finePercentStr}
                    onChange={(e) => setFinePercentStr(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Juros ao dia (%)">
                  <input
                    type="text"
                    value={dailyInterestPercentStr}
                    onChange={(e) => setDailyInterestPercentStr(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              {schedulePreview.length > 1 && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="mb-2 text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                    Prévia do parcelamento ({schedulePreview.length}x com rateio exato de centavos):
                  </p>
                  <div className="grid max-h-32 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                    {schedulePreview.map((p) => (
                      <div
                        key={p.installmentNumber}
                        className="flex items-center justify-between rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs tabular-nums dark:border-slate-800 dark:bg-slate-900"
                      >
                        <span className="text-[#64748B] dark:text-slate-400">
                          {p.installmentNumber}/{p.totalInstallments} · {formatIsoDateBR(p.dueDate)}
                        </span>
                        <span className="font-mono font-semibold text-[#0B1E38] dark:text-slate-100">
                          {formatBRL(p.amountCents)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(installmentInterval === 'unico' || installmentsCount === 1) && (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA]/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#0B1E38] dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={confirmImmediate}
                      onChange={(e) => setConfirmImmediate(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#0099E5]"
                    />
                    Confirmar que este valor já foi {entryType === 'receber' ? 'recebido' : 'pago'} agora (baixa imediata)
                  </label>
                  {confirmImmediate && (
                    <div className="mt-2">
                      <FormField label="Conta ou caixa movimentada" required>
                        <select
                          value={immediateBankAccountId}
                          onChange={(e) => setImmediateBankAccountId(e.target.value)}
                          className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          {bankAccounts
                            .filter((b) => b.active)
                            .map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name} ({formatBRL(b.currentBalanceCents)})
                              </option>
                            ))}
                        </select>
                      </FormField>
                    </div>
                  )}
                </div>
              )}

              <FormField label="Observações">
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEntryModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                >
                  {savingEntry ? 'Salvando...' : 'Salvar Lançamento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Registrar Baixa (Parcial ou Total) */}
      {settleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar baixa financeira"
        >
          <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {settleTarget.entry.entryType === 'receber'
                    ? 'Confirmar Recebimento'
                    : 'Confirmar Pagamento'}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  {settleTarget.entry.code} · Parcela {settleTarget.installmentNumber}/
                  {settleTarget.totalInstallments} · Saldo principal em aberto:{' '}
                  <strong className="tabular-nums">{formatBRL(remainingPrincipal)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettleTarget(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSettlement} className="flex-1 space-y-3 overflow-y-auto p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Data da baixa" required>
                  <DatePicker value={settleDate} onChange={handleSettleDateChange} />
                </FormField>
                <FormField label="Forma de pagamento" required>
                  <select
                    value={settleMethod}
                    onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {PAYMENT_METHOD_LABELS[pm]}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <FormField label="Conta bancária ou caixa" required>
                <select
                  value={settleBankId}
                  onChange={(e) => setSettleBankId(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {bankAccounts
                    .filter((b) => b.active)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} (Saldo: {formatBRL(b.currentBalanceCents)})
                      </option>
                    ))}
                </select>
              </FormField>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField
                  label="Valor principal baixado (permite parcial)"
                  required
                  hint={`Máximo em aberto: ${formatBRL(remainingPrincipal)}`}
                >
                  <MoneyInput
                    valueCents={settlePrincipalCents}
                    onChangeCents={setSettlePrincipalCents}
                  />
                </FormField>
                <FormField label="Desconto concedido/obtido">
                  <MoneyInput
                    valueCents={settleDiscountCents}
                    onChangeCents={setSettleDiscountCents}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Multa">
                  <MoneyInput valueCents={settleFineCents} onChangeCents={setSettleFineCents} />
                </FormField>
                <FormField label="Juros">
                  <MoneyInput
                    valueCents={settleInterestCents}
                    onChangeCents={setSettleInterestCents}
                  />
                </FormField>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] px-4 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#64748B] dark:text-slate-400">
                    Total líquido movimentado na conta:
                  </span>
                  <span className="font-mono text-base font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(settleNetTotalCents)}
                  </span>
                </div>
                {settlePrincipalCents < remainingPrincipal && (
                  <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                    Baixa parcial: restará{' '}
                    <strong className="tabular-nums">
                      {formatBRL(remainingPrincipal - settlePrincipalCents)}
                    </strong>{' '}
                    em aberto nesta parcela.
                  </p>
                )}
              </div>

              <FormField label="Observações da baixa">
                <input
                  type="text"
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  placeholder="Ex.: Comprovante Pix conferido no extrato"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSettleTarget(null)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSettle}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                >
                  {savingSettle ? 'Confirmando...' : 'Confirmar Baixa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Detalhes, Comprovantes Anexados e Histórico de Baixas/Estornos */}
      {detailTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Detalhes da parcela financeira"
        >
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {detailTarget.entry.code} — {detailTarget.entry.title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Parcela {detailTarget.installmentNumber}/{detailTarget.totalInstallments} · Vencimento{' '}
                  {formatIsoDateBR(detailTarget.dueDate)} · {detailTarget.entry.chartAccount.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-[#64748B] dark:text-slate-400">Valor da parcela</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(detailTarget.amountCents)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-[#64748B] dark:text-slate-400">Principal pago</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatBRL(detailTarget.paidAmountCents)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-[#64748B] dark:text-slate-400">Multa / Juros pagos</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(detailTarget.finePaidCents + detailTarget.interestPaidCents)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-[#64748B] dark:text-slate-400">Em aberto</p>
                  <p className="font-mono text-sm font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {formatBRL(detailTarget.lateCharges.outstandingPrincipalCents)}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                  Histórico de recebimentos / pagamentos desta parcela
                </h4>
                {detailTarget.settlements.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#CBD5E1] px-4 py-4 text-center text-xs text-[#64748B] dark:border-slate-700 dark:text-slate-400">
                    Nenhuma baixa registrada ainda nesta parcela.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailTarget.settlements.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs dark:border-slate-800"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                              {formatBRL(s.amountCents)}
                            </span>
                            <span className="text-[#64748B] dark:text-slate-400">
                              em {formatIsoDateBR(s.settledDate)} · {s.bankAccount.name} ·{' '}
                              {PAYMENT_METHOD_LABELS[s.paymentMethod]}
                            </span>
                            {s.reversedAt && <StatusBadge label="Estornada" variant="neutral" />}
                          </div>
                          {s.notes && (
                            <p className="mt-0.5 text-[#64748B] dark:text-slate-400">{s.notes}</p>
                          )}
                          {s.reversedAt && (
                            <p className="mt-0.5 text-rose-600 dark:text-rose-400">
                              Estorno por {s.reversedByName}: {s.reverseReason}
                            </p>
                          )}
                        </div>
                        {!s.reversedAt && (canApprove || canDelete) && (
                          <button
                            type="button"
                            onClick={() => {
                              setReverseTarget(s);
                              setReverseReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Estornar
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
                <h4 className="mb-2 text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                  Comprovantes e documentos anexados
                </h4>
                <AttachmentManager
                  entityType="FinanceInstallment"
                  entityId={detailTarget.id}
                  canCreate={canEdit || canCreate}
                  canDelete={canDelete || canEdit}
                  onChanged={() => {
                    void onRefresh();
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Motivo do Estorno */}
      {reverseTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1E38]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Estornar baixa financeira"
        >
          <form
            onSubmit={handleConfirmReverse}
            className="w-full max-w-md space-y-4 rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
              Confirmar Estorno de Baixa
            </h3>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Valor de <strong className="tabular-nums">{formatBRL(reverseTarget.amountCents)}</strong> na conta{' '}
              <strong>{reverseTarget.bankAccount.name}</strong> será revertido e registrado na auditoria.
            </p>
            <FormField label="Motivo do estorno" required>
              <input
                type="text"
                required
                minLength={3}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="Ex.: Baixa lançada na conta incorreta ou devolução Pix"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                Voltar
              </button>
              <button
                type="submit"
                disabled={reversing}
                className="min-h-[38px] rounded-lg bg-rose-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {reversing ? 'Estornando...' : 'Confirmar Estorno'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteEntryTarget)}
        title="Cancelar lançamento financeiro?"
        description={
          deleteEntryTarget
            ? `Deseja cancelar o lançamento ${deleteEntryTarget.entry.code} (${deleteEntryTarget.entry.title})?`
            : ''
        }
        confirmLabel="Cancelar lançamento"
        danger
        onCancel={() => setDeleteEntryTarget(null)}
        onConfirm={() => {
          void handleDeleteEntry();
        }}
      />
    </div>
  );
}
