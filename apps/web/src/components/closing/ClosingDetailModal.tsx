import { useEffect, useState, type FormEvent } from 'react';
import {
  CLOSING_ITEM_TYPES,
  CLOSING_ITEM_TYPE_LABELS,
  CLOSING_PAYERS,
  CLOSING_PAYER_LABELS,
  CLOSING_STATUS_LABELS,
  CLOSING_STRUCTURE_BASES,
  CLOSING_STRUCTURE_BASE_LABELS,
  formatBRL,
  formatDateBR,
  formatFeePercentBps,
  type ClosingItemType,
  type ClosingPayer,
  type ClosingStatus,
  type ClosingStructureBase,
} from '@zinc/shared';
import {
  CheckCircle2,
  FileDown,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import { ConfirmDialog, StatusBadge, useToast, type StatusVariant } from '../ui';
import type { ClosingDetailResponse, ClosingOverviewResponse } from './types';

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

interface ClosingDetailModalProps {
  closingId: string | null;
  bankAccounts: ClosingOverviewResponse['bankAccounts'];
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canExport: boolean;
  onClose: () => void;
  onChanged: () => void;
}

export function ClosingDetailModal({
  closingId,
  bankAccounts,
  canCreate,
  canEdit,
  canApprove,
  canExport,
  onClose,
  onChanged,
}: ClosingDetailModalProps) {
  const { showToast } = useToast();
  const [detail, setDetail] = useState<ClosingDetailResponse | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const [loadedKey, setLoadedKey] = useState('');
  const [subTab, setSubTab] = useState<'dre' | 'base' | 'itens' | 'anexos'>('dre');

  // Parâmetros editáveis de 30% e Parceria
  const [partnerName, setPartnerName] = useState('Parceria Comercial');
  const [structureFeePercent, setStructureFeePercent] = useState('30');
  const [structureBase, setStructureBase] = useState<ClosingStructureBase>('receita_bruta');
  const [zincSharePercent, setZincSharePercent] = useState('50');
  const [taxPercent, setTaxPercent] = useState('0');
  const [notes, setNotes] = useState('');
  const [partnerNotes, setPartnerNotes] = useState('');

  // Novo item / Pix de compra
  const [itemType, setItemType] = useState<ClosingItemType>('pix_compra');
  const [description, setDescription] = useState('');
  const [amountReais, setAmountReais] = useState('');
  const [paidBy, setPaidBy] = useState<ClosingPayer>('zinc');
  const [payeeName, setPayeeName] = useState('');
  const [pixKey, setPixKey] = useState('');
  const [pixTxidOrReceipt, setPixTxidOrReceipt] = useState('');
  const [occurredDate, setOccurredDate] = useState('');
  const [launchInFinance, setLaunchInFinance] = useState(false);
  const [itemBankAccountId, setItemBankAccountId] = useState(bankAccounts[0]?.id ?? '');

  // Conclusão / Reabertura / Exclusão
  const [generatePartnerPayable, setGeneratePartnerPayable] = useState(true);
  const [concludeDueDate, setConcludeDueDate] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentKey = closingId ? `${closingId}:${reloadToken}` : '';
  const loading = Boolean(closingId) && loadedKey !== currentKey;

  useEffect(() => {
    if (!closingId) return;
    let active = true;
    apiFetch<ClosingDetailResponse>(`/api/v1/closing/${closingId}`)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setPartnerName(res.item.partnerName);
        setStructureFeePercent((res.item.structureFeeBps / 100).toString());
        setStructureBase(res.item.structureBase as ClosingStructureBase);
        setZincSharePercent((res.item.zincShareBps / 100).toString());
        setTaxPercent((res.item.taxPercentBps / 100).toString());
        setNotes(res.item.notes);
        setPartnerNotes(res.item.partnerNotes);
        setErrorMsg(null);
        setLoadedKey(`${closingId}:${reloadToken}`);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof ApiClientError ? err.message : 'Erro ao carregar detalhes do fechamento.',
        );
        setLoadedKey(`${closingId}:${reloadToken}`);
      });

    return () => {
      active = false;
    };
  }, [closingId, reloadToken]);

  if (!closingId) return null;

  const closing = detail?.item;
  const snapshot = detail?.snapshot;
  const isConcluded = closing?.status === 'concluido';

  const refreshDetail = () => {
    setReloadToken((n) => n + 1);
    onChanged();
  };

  const parsePercentBps = (raw: string, fallback: number): number => {
    const val = Number(raw.replace(',', '.'));
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) : fallback;
  };

  const parseCurrencyCents = (raw: string): number => {
    const clean = raw.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
    const num = Number(clean);
    return Number.isFinite(num) && num > 0 ? Math.round(num * 100) : 0;
  };

  const handleSync = async () => {
    if (!closing) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}/sync`, { method: 'POST' });
      showToast({
        title: 'Base única atualizada',
        description: 'Contratos, recebimentos, requisições de estoque e contas a pagar ressincronizados.',
        tone: 'success',
      });
      refreshDetail();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Falha ao ressincronizar base.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!closing) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          partnerName: partnerName.trim() || 'Parceria Comercial',
          structureFeeBps: parsePercentBps(structureFeePercent, 3000),
          structureBase,
          structureFeeOverrideCents: null,
          taxPercentBps: parsePercentBps(taxPercent, 0),
          zincShareBps: Math.min(10000, parsePercentBps(zincSharePercent, 5000)),
          notes: notes.trim(),
          partnerNotes: partnerNotes.trim(),
        }),
      });
      showToast({
        title: 'Parâmetros recalculados',
        description: 'DRE, reserva de estrutura e divisão ZiNC × Parceria atualizados.',
        tone: 'success',
      });
      refreshDetail();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Falha ao salvar parâmetros.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!closing) return;
    const amountCents = parseCurrencyCents(amountReais);
    if (amountCents <= 0) {
      setErrorMsg('Informe um valor válido em reais (ex.: 150,00).');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}/items`, {
        method: 'POST',
        body: JSON.stringify({
          itemType,
          description: description.trim(),
          amountCents,
          occurredDate: occurredDate.trim(),
          paidBy,
          payeeName: payeeName.trim(),
          pixKey: pixKey.trim(),
          pixTxidOrReceipt: pixTxidOrReceipt.trim(),
          launchInFinance,
          bankAccountId: launchInFinance ? itemBankAccountId || null : null,
        }),
      });
      setDescription('');
      setAmountReais('');
      setPayeeName('');
      setPixKey('');
      setPixTxidOrReceipt('');
      setLaunchInFinance(false);
      showToast({
        title: 'Lançamento registrado no fechamento',
        description: 'Totais da DRE e acerto da Parceria atualizados automaticamente.',
        tone: 'success',
      });
      refreshDetail();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Falha ao lançar item.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleReimbursed = async (itemId: string, nextValue: boolean) => {
    if (!closing) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}/items/${itemId}/reimbursed`, {
        method: 'PATCH',
        body: JSON.stringify({ reimbursed: nextValue }),
      });
      refreshDetail();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Falha ao atualizar reembolso.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    if (!closing) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}/items/${itemId}`, { method: 'DELETE' });
      showToast({ title: 'Lançamento removido', tone: 'info' });
      refreshDetail();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Falha ao remover lançamento.');
    } finally {
      setBusy(false);
    }
  };

  const handleConclude = async () => {
    if (!closing) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}/conclude`, {
        method: 'POST',
        body: JSON.stringify({
          generatePartnerPayable,
          dueDate: concludeDueDate.trim(),
          notes: '',
        }),
      });
      showToast({
        title: `Fechamento ${closing.code} concluído`,
        description: generatePartnerPayable
          ? 'Relatório encerrado e conta a pagar de repasse lançada no Financeiro.'
          : 'Fechamento encerrado e travado para conferência.',
        tone: 'success',
      });
      refreshDetail();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Erro ao concluir fechamento.');
    } finally {
      setBusy(false);
    }
  };

  const handleReopen = async (e: FormEvent) => {
    e.preventDefault();
    if (!closing) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason: reopenReason.trim() }),
      });
      setReopenReason('');
      setShowReopenBox(false);
      showToast({
        title: `Fechamento ${closing.code} reaberto`,
        description: 'Edições e ressincronização liberadas novamente.',
        tone: 'info',
      });
      refreshDetail();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Erro ao reabrir fechamento.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClosing = async () => {
    if (!closing) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/closing/${closing.id}`, { method: 'DELETE' });
      showToast({ title: `Fechamento ${closing.code} excluído`, tone: 'info' });
      setConfirmDeleteOpen(false);
      onChanged();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Erro ao excluir fechamento.');
      setConfirmDeleteOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#0099E5]">
                {closing?.code ?? '...'}
              </span>
              {closing && (
                <StatusBadge
                  variant={closingStatusVariant(closing.status as ClosingStatus)}
                  label={CLOSING_STATUS_LABELS[closing.status as ClosingStatus] ?? closing.status}
                />
              )}
              <h2 className="truncate text-base font-bold text-[#0B1E38] dark:text-slate-50">
                {closing?.title ?? 'Carregando fechamento...'}
              </h2>
            </div>
            {closing && (
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Cliente: {closing.clientName} · Data: {formatDateBR(closing.eventDate)} ·{' '}
                {closing.guestCount} convidados · Parceria: {closing.partnerName}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {closing && canExport && (
              <>
                <a
                  href={`/api/v1/closing/${closing.id}/report/zinc.pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#0099E5]" />
                  Relatório ZiNC (PDF)
                </a>
                <a
                  href={`/api/v1/closing/${closing.id}/report/parceria.pdf`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <FileDown className="h-3.5 w-3.5 text-[#10B981]" />
                  Relatório Parceria (PDF)
                </a>
              </>
            )}

            {closing && canCreate && !isConcluded && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSync}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                Sincronizar Base
              </button>
            )}

            {closing && canApprove && isConcluded && (
              <button
                type="button"
                onClick={() => setShowReopenBox((v) => !v)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#F59E0B] bg-[#F59E0B]/10 px-3 py-1.5 text-xs font-semibold text-[#B45309] hover:bg-[#F59E0B]/20"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reabrir
              </button>
            )}

            {closing && canApprove && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                aria-label="Excluir fechamento"
                className="inline-flex min-h-[34px] items-center rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#EF4444] hover:bg-[#EF4444]/10 dark:border-slate-700 dark:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0B1E38] dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sub-navegação */}
        <div className="flex items-center gap-1 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-2 dark:border-slate-800 dark:bg-slate-950/60">
          {[
            { id: 'dre', label: 'DRE, 30% e Parceria' },
            { id: 'base', label: 'Base Única da Festa' },
            { id: 'itens', label: `Extras e Pix de Compras (${closing?.items.length ?? 0})` },
            { id: 'anexos', label: 'Comprovantes / Anexos' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                subTab === tab.id
                  ? 'bg-[#0099E5] text-white shadow-xs'
                  : 'text-[#64748B] hover:bg-white hover:text-[#0B1E38] dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Conteúdo */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs font-medium text-[#B91C1C] dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          {showReopenBox && isConcluded && (
            <form
              onSubmit={handleReopen}
              className="flex flex-wrap items-end gap-3 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] p-3 dark:bg-amber-950/30"
            >
              <div className="min-w-[240px] flex-1">
                <label className="mb-1 block text-xs font-semibold text-[#92400E] dark:text-amber-300">
                  Motivo para reabrir fechamento *
                </label>
                <input
                  type="text"
                  required
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Ex.: Inclusão de Pix extra de hortifruti ou ajuste de comissão"
                  className="w-full rounded-lg border border-[#F59E0B]/50 bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[34px] rounded-lg bg-[#F59E0B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#D97706]"
              >
                Confirmar Reabertura
              </button>
            </form>
          )}

          {loading || !closing ? (
            <div className="py-10 text-center text-sm text-[#64748B]">
              Carregando demonstrativo financeiro da festa...
            </div>
          ) : subTab === 'dre' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Coluna DRE */}
              <div className="space-y-3 rounded-[12px] border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-950 lg:col-span-7">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                    DRE Consolidada da Festa
                  </h3>
                  <span className="text-xs font-medium text-[#64748B] tabular-nums">
                    Margem líquida: {formatFeePercentBps(closing.marginPercentBps)}
                  </span>
                </div>

                <dl className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[#475569] dark:text-slate-300">
                      (+) Receita contratual / aditivos
                    </dt>
                    <dd className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                      {formatBRL(closing.contractRevenueCents)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-xs text-[#64748B]">
                    <dt className="pl-3">Recebimentos confirmados até o momento</dt>
                    <dd className="tabular-nums">{formatBRL(closing.receivedAmountCents)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569] dark:text-slate-300">
                      (+) Receitas extras no fechamento
                    </dt>
                    <dd className="font-medium tabular-nums text-[#10B981]">
                      {formatBRL(closing.extraRevenueCents)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569] dark:text-slate-300">
                      (-) Descontos / abatimentos
                    </dt>
                    <dd className="font-medium tabular-nums text-[#EF4444]">
                      -{formatBRL(closing.discountsCents)}
                    </dd>
                  </div>

                  <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 font-bold dark:border-slate-800">
                    <dt className="text-[#0B1E38] dark:text-slate-100">(=) Receita Bruta</dt>
                    <dd className="tabular-nums text-[#0B1E38] dark:text-slate-100">
                      {formatBRL(closing.grossRevenueCents)}
                    </dd>
                  </div>

                  <div className="flex justify-between">
                    <dt className="text-[#475569] dark:text-slate-300">
                      (-) Taxas de maquininhas / cartões
                    </dt>
                    <dd className="tabular-nums text-[#EF4444]">
                      -{formatBRL(closing.paymentFeesCents)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[#475569] dark:text-slate-300">
                      (-) Impostos ({formatFeePercentBps(closing.taxPercentBps)})
                    </dt>
                    <dd className="tabular-nums text-[#EF4444]">
                      -{formatBRL(closing.taxDeductionCents)}
                    </dd>
                  </div>

                  <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 font-bold dark:border-slate-800">
                    <dt className="text-[#0B1E38] dark:text-slate-100">(=) Receita Líquida</dt>
                    <dd className="tabular-nums text-[#0099E5]">
                      {formatBRL(closing.netRevenueCents)}
                    </dd>
                  </div>

                  <div className="flex justify-between rounded-lg bg-[#F4F7FA] px-2.5 py-1.5 font-semibold dark:bg-slate-900">
                    <dt className="text-[#0B1E38] dark:text-slate-100">
                      (-) Reserva Estrutura ZiNC ({formatFeePercentBps(closing.structureFeeBps)})
                    </dt>
                    <dd className="tabular-nums text-[#0B1E38] dark:text-slate-100">
                      -{formatBRL(closing.structureFeeCents)}
                    </dd>
                  </div>

                  <div className="pt-1 text-xs font-semibold text-[#64748B]">
                    Custos Diretos Operacionais
                  </div>
                  <div className="flex justify-between text-xs">
                    <dt className="pl-2 text-[#475569] dark:text-slate-300">
                      Insumos / requisições de estoque
                    </dt>
                    <dd className="tabular-nums">-{formatBRL(closing.autoSuppliesCostCents)}</dd>
                  </div>
                  <div className="flex justify-between text-xs">
                    <dt className="pl-2 text-[#475569] dark:text-slate-300">
                      Contas a pagar no centro de custo
                    </dt>
                    <dd className="tabular-nums">
                      -{formatBRL(closing.autoFinanceExpensesCents)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-xs">
                    <dt className="pl-2 text-[#475569] dark:text-slate-300">
                      Comissões comerciais
                    </dt>
                    <dd className="tabular-nums">-{formatBRL(closing.autoCommissionsCents)}</dd>
                  </div>
                  <div className="flex justify-between text-xs">
                    <dt className="pl-2 text-[#475569] dark:text-slate-300">
                      Pix de compras diretas (fechamento)
                    </dt>
                    <dd className="tabular-nums">-{formatBRL(closing.pixPurchasesCents)}</dd>
                  </div>
                  <div className="flex justify-between text-xs">
                    <dt className="pl-2 text-[#475569] dark:text-slate-300">
                      Equipe / diárias e outros custos
                    </dt>
                    <dd className="tabular-nums">
                      -{formatBRL(closing.manualStaffCostsCents + closing.manualOtherCostsCents)}
                    </dd>
                  </div>

                  <div className="flex justify-between border-t border-[#E2E8F0] pt-2 text-base font-bold dark:border-slate-800">
                    <dt className="text-[#0B1E38] dark:text-slate-50">
                      (=) Lucro Líquido Partilhável
                    </dt>
                    <dd
                      className={`tabular-nums ${
                        closing.distributableProfitCents >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {formatBRL(closing.distributableProfitCents)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Coluna Divisão Parceria + Configurações + Conclusão */}
              <div className="space-y-4 lg:col-span-5">
                <div className="space-y-2.5 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-950">
                  <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                    Acerto ZiNC × {closing.partnerName}
                  </h3>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">
                        ZiNC ({formatFeePercentBps(closing.zincShareBps)} do lucro)
                      </span>
                      <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                        {formatBRL(closing.zincProfitShareCents)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">+ 30% Estrutura ZiNC</span>
                      <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                        {formatBRL(closing.structureFeeCents)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">+ Reembolso Pix pagos pela ZiNC</span>
                      <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                        {formatBRL(closing.zincReimbursementCents)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 text-sm font-bold text-[#0B1E38] dark:border-slate-800 dark:text-slate-50">
                      <span>Total Retido ZiNC</span>
                      <span className="tabular-nums text-[#0099E5]">
                        {formatBRL(closing.zincTotalRetentionCents)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 space-y-1.5 border-t border-dashed border-[#CBD5E1] pt-2.5 text-xs dark:border-slate-700">
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">
                        {closing.partnerName} ({formatFeePercentBps(closing.partnerShareBps)} do lucro)
                      </span>
                      <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                        {formatBRL(closing.partnerProfitShareCents)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">+ Reembolso Pix pagos pela Parceria</span>
                      <span className="font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                        {formatBRL(closing.partnerReimbursementCents)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[#E2E8F0] pt-1.5 text-sm font-bold dark:border-slate-800">
                      <span className="text-[#0B1E38] dark:text-slate-100">
                        Repasse Líquido Parceria
                      </span>
                      <span className="tabular-nums text-[#10B981]">
                        {formatBRL(closing.partnerNetTransferCents)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Parâmetros editáveis */}
                <form
                  onSubmit={handleSaveSettings}
                  className="space-y-2.5 rounded-[12px] border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                      Regras de Estrutura e Parceria
                    </h4>
                    {isConcluded && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B]">
                        <Lock className="h-3 w-3" /> Concluído
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">
                        Parceria / Sócia
                      </label>
                      <input
                        type="text"
                        disabled={isConcluded || !canEdit}
                        value={partnerName}
                        onChange={(e) => setPartnerName(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">
                        % Estrutura ZiNC
                      </label>
                      <input
                        type="text"
                        disabled={isConcluded || !canEdit}
                        value={structureFeePercent}
                        onChange={(e) => setStructureFeePercent(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs tabular-nums disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">
                        % Cota ZiNC
                      </label>
                      <input
                        type="text"
                        disabled={isConcluded || !canEdit}
                        value={zincSharePercent}
                        onChange={(e) => setZincSharePercent(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs tabular-nums disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">
                        Base Estrutura
                      </label>
                      <select
                        disabled={isConcluded || !canEdit}
                        value={structureBase}
                        onChange={(e) => setStructureBase(e.target.value as ClosingStructureBase)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-2 py-1.5 text-xs disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                      >
                        {CLOSING_STRUCTURE_BASES.map((b) => (
                          <option key={b} value={b}>
                            {CLOSING_STRUCTURE_BASE_LABELS[b]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[11px] font-semibold text-[#475569]">
                        % Imposto / NF
                      </label>
                      <input
                        type="text"
                        disabled={isConcluded || !canEdit}
                        value={taxPercent}
                        onChange={(e) => setTaxPercent(e.target.value)}
                        className="w-full rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs tabular-nums disabled:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  {!isConcluded && canEdit && (
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      Recalcular regras e observações
                    </button>
                  )}
                </form>

                {/* Concluir fechamento */}
                {!isConcluded && canApprove && (
                  <div className="space-y-2.5 rounded-[12px] border border-[#10B981]/30 bg-[#ECFDF5]/60 p-4 dark:bg-emerald-950/20">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#065F46] dark:text-emerald-300">
                        Encerramento Oficial (Alçada Gerencial)
                      </span>
                    </div>
                    {closing.partnerNetTransferCents > 0 && !closing.partnerFinanceEntryId && (
                      <div className="space-y-2 text-xs">
                        <label className="flex items-center gap-2 text-[#065F46] dark:text-emerald-200">
                          <input
                            type="checkbox"
                            checked={generatePartnerPayable}
                            onChange={(e) => setGeneratePartnerPayable(e.target.checked)}
                          />
                          Gerar conta a pagar de repasse ({formatBRL(closing.partnerNetTransferCents)})
                        </label>
                        {generatePartnerPayable && (
                          <input
                            type="date"
                            value={concludeDueDate}
                            onChange={(e) => setConcludeDueDate(e.target.value)}
                            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs dark:bg-slate-900"
                          />
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConclude}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#10B981] py-2 text-xs font-bold text-white hover:bg-[#059669] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Concluir Fechamento
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : subTab === 'base' ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-[12px] border border-[#E2E8F0] p-4 dark:border-slate-800">
                <h4 className="mb-2 text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                  Contratos Vinculados ({snapshot?.contracts.length ?? 0})
                </h4>
                {snapshot?.contracts.length ? (
                  <ul className="space-y-1.5 text-xs">
                    {snapshot.contracts.map((c) => (
                      <li key={c.id} className="flex justify-between border-b border-slate-100 pb-1">
                        <span>
                          <strong className="font-mono text-[#0099E5]">{c.code}</strong> — {c.title}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatBRL(c.finalAmountCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Sem contrato formal vinculado — usando valor contratado na Agenda.
                  </p>
                )}
              </div>

              <div className="rounded-[12px] border border-[#E2E8F0] p-4 dark:border-slate-800">
                <h4 className="mb-2 text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                  Pix e Maquininhas Confirmados ({snapshot?.payments.length ?? 0})
                </h4>
                {snapshot?.payments.length ? (
                  <ul className="space-y-1.5 text-xs">
                    {snapshot.payments.map((p) => (
                      <li key={p.id} className="flex justify-between border-b border-slate-100 pb-1">
                        <span>
                          <strong className="font-mono text-[#0099E5]">{p.code}</strong> — {p.title}
                        </span>
                        <span className="tabular-nums">
                          {formatBRL(p.grossAmountCents - p.refundedAmountCents)} (taxa{' '}
                          {formatBRL(p.feeAmountCents)})
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Nenhuma transação Pix/Maquininha vinculada diretamente ao evento.
                  </p>
                )}
              </div>

              <div className="rounded-[12px] border border-[#E2E8F0] p-4 dark:border-slate-800">
                <h4 className="mb-2 text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                  Requisições de Estoque da Festa ({snapshot?.requisitions.length ?? 0})
                </h4>
                {snapshot?.requisitions.length ? (
                  <ul className="space-y-1.5 text-xs">
                    {snapshot.requisitions.map((r) => (
                      <li key={r.id} className="flex justify-between border-b border-slate-100 pb-1">
                        <span>
                          <strong className="font-mono text-[#0099E5]">{r.code}</strong> ({r.itemsCount}{' '}
                          insumos · {r.status})
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatBRL(r.estimatedCostCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Nenhuma requisição de estoque vinculada até o momento.
                  </p>
                )}
              </div>

              <div className="rounded-[12px] border border-[#E2E8F0] p-4 dark:border-slate-800">
                <h4 className="mb-2 text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                  Financeiro Centro de Custo ({snapshot?.financeEntries.length ?? 0}) e Comissões (
                  {snapshot?.commissions.length ?? 0})
                </h4>
                <div className="space-y-1.5 text-xs">
                  {snapshot?.financeEntries.map((f) => (
                    <div key={f.id} className="flex justify-between border-b border-slate-100 pb-1">
                      <span>
                        <strong className="font-mono">{f.code}</strong> [{f.entryType}] {f.title}
                      </span>
                      <span className="tabular-nums">{formatBRL(f.totalAmountCents)}</span>
                    </div>
                  ))}
                  {snapshot?.commissions.map((cm) => (
                    <div key={cm.id} className="flex justify-between border-b border-slate-100 pb-1">
                      <span>
                        Comissão {cm.consultantName} ({cm.contractCode || 'evento'})
                      </span>
                      <span className="tabular-nums text-[#EF4444]">
                        {formatBRL(cm.commissionAmountCents)}
                      </span>
                    </div>
                  ))}
                  {!snapshot?.financeEntries.length && !snapshot?.commissions.length && (
                    <p className="text-[#64748B]">
                      Nenhum lançamento direto no centro de custo ou comissão registrada.
                    </p>
                  )}
                </div>
              </div>
            </div>
          ) : subTab === 'itens' ? (
            <div className="space-y-4">
              {!isConcluded && canEdit && (
                <form
                  onSubmit={handleAddItem}
                  className="space-y-3 rounded-[12px] border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-950"
                >
                  <div className="flex items-center gap-2">
                    <Plus className="h-4 w-4 text-[#0099E5]" />
                    <h4 className="text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                      Lançar Extra, Desconto ou Pix de Compra Direta
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">Tipo *</label>
                      <select
                        value={itemType}
                        onChange={(e) => setItemType(e.target.value as ClosingItemType)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        {CLOSING_ITEM_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {CLOSING_ITEM_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-semibold">Descrição *</label>
                      <input
                        type="text"
                        required
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Ex.: Pix compra frutas/gelo ou Hora extra contratada"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">Valor (R$) *</label>
                      <input
                        type="text"
                        required
                        value={amountReais}
                        onChange={(e) => setAmountReais(e.target.value)}
                        placeholder="250,00"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">Quem pagou</label>
                      <select
                        value={paidBy}
                        onChange={(e) => setPaidBy(e.target.value as ClosingPayer)}
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        {CLOSING_PAYERS.map((p) => (
                          <option key={p} value={p}>
                            {CLOSING_PAYER_LABELS[p]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">
                        Favorecido / Fornecedor
                      </label>
                      <input
                        type="text"
                        value={payeeName}
                        onChange={(e) => setPayeeName(e.target.value)}
                        placeholder="Sacolão / Mercado"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">Chave Pix</label>
                      <input
                        type="text"
                        value={pixKey}
                        onChange={(e) => setPixKey(e.target.value)}
                        placeholder="CNPJ / Celular / E-mail"
                        className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">
                        ID Comprovante / Data
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={pixTxidOrReceipt}
                          onChange={(e) => setPixTxidOrReceipt(e.target.value)}
                          placeholder="E2E / Recibo"
                          className="min-w-0 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        <input
                          type="date"
                          value={occurredDate}
                          onChange={(e) => setOccurredDate(e.target.value)}
                          className="w-[125px] rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {itemType !== 'receita_extra' && itemType !== 'desconto_ajuste' ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label className="flex items-center gap-1.5 text-[#475569] dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={launchInFinance}
                            onChange={(e) => setLaunchInFinance(e.target.checked)}
                          />
                          Espelhar no Contas a Pagar da festa
                        </label>
                        {launchInFinance && bankAccounts.length > 0 && (
                          <select
                            value={itemBankAccountId}
                            onChange={(e) => setItemBankAccountId(e.target.value)}
                            className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1 text-xs dark:bg-slate-900"
                          >
                            <option value="">Apenas lançar em aberto</option>
                            {bankAccounts.map((b) => (
                              <option key={b.id} value={b.id}>
                                Baixar imediatamente em: {b.name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    ) : (
                      <span />
                    )}

                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[34px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
                    >
                      Adicionar ao fechamento
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto rounded-[12px] border border-[#E2E8F0] dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#64748B] dark:bg-slate-950">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Tipo</th>
                      <th className="px-3 py-2 font-semibold">Descrição / Favorecido</th>
                      <th className="px-3 py-2 font-semibold">Responsável</th>
                      <th className="px-3 py-2 font-semibold">Pix / Ref.</th>
                      <th className="px-3 py-2 text-right font-semibold">Valor</th>
                      <th className="px-3 py-2 text-center font-semibold">Reembolsado</th>
                      <th className="px-3 py-2 text-right font-semibold">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                    {closing.items.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-[#64748B]">
                          Nenhum extra, desconto ou Pix de compra avulso lançado ainda.
                        </td>
                      </tr>
                    ) : (
                      closing.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-medium">
                            {CLOSING_ITEM_TYPE_LABELS[item.itemType as ClosingItemType] ??
                              item.itemType}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-semibold text-[#0B1E38] dark:text-slate-100">
                              {item.description}
                            </div>
                            {item.payeeName && (
                              <div className="text-[11px] text-[#64748B]">{item.payeeName}</div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-[#475569] dark:text-slate-300">
                            {CLOSING_PAYER_LABELS[item.paidBy as ClosingPayer] ?? item.paidBy}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[#64748B]">
                            {item.pixKey || item.pixTxidOrReceipt || '-'}
                          </td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums">
                            {formatBRL(item.amountCents)}
                          </td>
                          <td className="px-3 py-2 text-center">
                            {item.paidBy === 'zinc' || item.paidBy === 'parceria' ? (
                              <input
                                type="checkbox"
                                disabled={isConcluded || !canEdit || busy}
                                checked={item.reimbursed}
                                onChange={(e) => handleToggleReimbursed(item.id, e.target.checked)}
                              />
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {!isConcluded && canEdit && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteItem(item.id)}
                                className="rounded p-1 text-[#EF4444] hover:bg-[#EF4444]/10"
                                title="Remover lançamento"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <AttachmentManager
              entityType="EventClosing"
              entityId={closing.id}
              canCreate={canEdit && !isConcluded}
              canDelete={canEdit && !isConcluded}
              onChanged={refreshDetail}
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Excluir fechamento?"
        description={`O fechamento ${closing?.code ?? ''} será removido logicamente mantendo o histórico na auditoria.`}
        confirmLabel="Excluir"
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteClosing}
      />
    </div>
  );
}
