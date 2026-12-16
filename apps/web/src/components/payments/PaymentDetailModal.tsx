import { useEffect, useState } from 'react';
import {
  PAYMENT_CHARGE_CHANNEL_LABELS,
  PAYMENT_TRANSACTION_STATUS_LABELS,
  formatBRL,
  formatDateBR,
  formatDateTimeBR,
  formatFeePercentBps,
  getSaoPauloDateKey,
  type PaymentTransactionStatus,
} from '@zinc/shared';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  DatePicker,
  FormField,
  MoneyInput,
  Skeleton,
  StatusBadge,
  useToast,
  type StatusVariant,
} from '../ui';
import type { PaymentBankAccountOption, PaymentTransactionDetailResponse } from './types';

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

interface PaymentDetailModalProps {
  transactionId: string;
  bankAccounts: PaymentBankAccountOption[];
  canCreate: boolean;
  canEdit: boolean;
  canApproveRefund: boolean;
  onClose: () => void;
  onMutated: () => Promise<void>;
}

export function PaymentDetailModal({
  transactionId,
  bankAccounts,
  canCreate,
  canEdit,
  canApproveRefund,
  onClose,
  onMutated,
}: PaymentDetailModalProps) {
  const { showToast } = useToast();

  const [detail, setDetail] = useState<PaymentTransactionDetailResponse['item'] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [busy, setBusy] = useState(false);

  // Confirmação
  const [showConfirmPanel, setShowConfirmPanel] = useState(false);
  const [confirmBankId, setConfirmBankId] = useState('');
  const [confirmDate, setConfirmDate] = useState(getSaoPauloDateKey());
  const [confirmNsu, setConfirmNsu] = useState('');
  const [confirmEndToEnd, setConfirmEndToEnd] = useState('');
  const [autoSettle, setAutoSettle] = useState(true);

  // Estorno
  const [showRefundPanel, setShowRefundPanel] = useState(false);
  const [refundAmountCents, setRefundAmountCents] = useState(0);
  const [refundReason, setRefundReason] = useState('');
  const [reverseFinanceSettlement, setReverseFinanceSettlement] = useState(true);

  // Conciliação
  const [reconcileNote, setReconcileNote] = useState('');

  // Dialogs
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const currentKey = `${transactionId}:${reloadToken}`;
  const loading = loadedKey !== currentKey;

  useEffect(() => {
    let active = true;
    apiFetch<PaymentTransactionDetailResponse>(`/api/v1/payments/transactions/${transactionId}`)
      .then((res) => {
        if (!active) return;
        setDetail(res.item);
        setConfirmBankId(res.item.bankAccountId ?? bankAccounts[0]?.id ?? '');
        const remainingRefundable = Math.max(
          0,
          res.item.grossAmountCents - res.item.refundedAmountCents,
        );
        setRefundAmountCents(remainingRefundable);
        setReconcileNote(res.item.reconciledNote ?? '');
        setLoadedKey(currentKey);
      })
      .catch((err) => {
        if (!active) return;
        setLoadedKey(currentKey);
        showToast({
          title: err instanceof ApiClientError ? err.message : 'Erro ao carregar cobrança.',
          tone: 'error',
        });
      });
    return () => {
      active = false;
    };
  }, [bankAccounts, currentKey, showToast, transactionId]);

  const refresh = async () => {
    setReloadToken((v) => v + 1);
    await onMutated();
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ title: `${label} copiado para a área de transferência.`, tone: 'success' });
    } catch {
      showToast({ title: 'Não foi possível copiar automaticamente.', tone: 'warning' });
    }
  };

  const handleConfirmPayment = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/payments/transactions/${detail.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          bankAccountId: confirmBankId || null,
          settledDate: confirmDate,
          nsuOrAuthCode: confirmNsu.trim(),
          endToEndId: confirmEndToEnd.trim(),
          autoSettleInstallment: autoSettle,
        }),
      });
      showToast({ title: 'Recebimento confirmado com sucesso.', tone: 'success' });
      setShowConfirmPanel(false);
      await refresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao confirmar pagamento.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRefund = async () => {
    if (!detail) return;
    if (!refundReason.trim() || refundAmountCents <= 0) {
      showToast({ title: 'Informe valor e motivo do estorno.', tone: 'warning' });
      return;
    }
    setBusy(true);
    try {
      await apiFetch(`/api/v1/payments/transactions/${detail.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({
          refundAmountCents,
          reason: refundReason.trim(),
          reverseFinanceSettlement,
        }),
      });
      showToast({ title: 'Estorno registrado com sucesso.', tone: 'success' });
      setShowRefundPanel(false);
      setRefundReason('');
      await refresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar estorno.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleReconcile = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/payments/transactions/${detail.id}/reconcile`, {
        method: 'POST',
        body: JSON.stringify({
          reconciled: !detail.reconciled,
          reconciledNote: reconcileNote.trim(),
        }),
      });
      showToast({
        title: !detail.reconciled ? 'Transação marcada como conciliada.' : 'Conciliação reaberta.',
        tone: 'success',
      });
      await refresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao atualizar conciliação.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelCharge = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/payments/transactions/${detail.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelamento manual pelo usuário' }),
      });
      showToast({ title: 'Cobrança cancelada.', tone: 'info' });
      setConfirmCancelOpen(false);
      await refresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao cancelar cobrança.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCharge = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/payments/transactions/${detail.id}`, { method: 'DELETE' });
      showToast({ title: 'Registro removido.', tone: 'info' });
      setConfirmDeleteOpen(false);
      await onMutated();
      onClose();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao remover registro.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Detalhes da cobrança ou transação"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#0099E5]">
                {detail?.code ?? 'Carregando...'}
              </span>
              {detail && (
                <StatusBadge
                  variant={paymentStatusVariant(detail.status)}
                  label={PAYMENT_TRANSACTION_STATUS_LABELS[detail.status]}
                />
              )}
              {detail?.reconciled && (
                <StatusBadge variant="info" label="Conciliada" />
              )}
            </div>
            <h2 className="truncate text-base font-bold text-[#0B1E38] dark:text-slate-100">
              {detail?.title ?? 'Detalhes da cobrança'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1E38] dark:hover:bg-slate-800"
            aria-label="Fechar detalhes"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loading || !detail ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : (
            <>
              {/* Resumo financeiro */}
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/50">
                <div>
                  <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                    Valor bruto
                  </span>
                  <span className="text-base font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(detail.grossAmountCents)}
                  </span>
                  <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                    {PAYMENT_CHARGE_CHANNEL_LABELS[detail.channel]}
                    {detail.installmentsCount > 1 ? ` · ${detail.installmentsCount}x` : ''}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                    Taxa operadora ({formatFeePercentBps(detail.feeBps)})
                  </span>
                  <span className="text-base font-bold tabular-nums text-[#F59E0B]">
                    - {formatBRL(detail.feeAmountCents)}
                  </span>
                  <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                    {detail.terminal ? `${detail.terminal.brand} · ${detail.terminal.name}` : 'Sem taxa / direto'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                    Valor líquido
                  </span>
                  <span className="text-base font-bold tabular-nums text-[#10B981]">
                    {formatBRL(detail.netAmountCents)}
                  </span>
                  <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                    Previsto {detail.expectedSettlementDate ? formatDateBR(detail.expectedSettlementDate) : '-'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] text-[#64748B] dark:text-slate-400">
                    Estornado / Conta
                  </span>
                  <span className="text-base font-bold tabular-nums text-[#EF4444]">
                    {formatBRL(detail.refundedAmountCents)}
                  </span>
                  <span className="block truncate text-[11px] text-[#64748B] dark:text-slate-400">
                    {detail.bankAccount?.name ?? 'Sem conta'}
                  </span>
                </div>
              </div>

              {/* Vínculos */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] dark:text-slate-400">
                <span>
                  Emissão: <strong className="text-[#0B1E38] dark:text-slate-200">{formatDateBR(detail.issueDate)}</strong>
                </span>
                {detail.settledDate && (
                  <span>
                    Recebido em:{' '}
                    <strong className="text-[#0B1E38] dark:text-slate-200">
                      {formatDateBR(detail.settledDate)}
                    </strong>
                  </span>
                )}
                {detail.client && (
                  <span>
                    Cliente: <strong className="text-[#0B1E38] dark:text-slate-200">{detail.client.fullName}</strong>
                  </span>
                )}
                {detail.buffetEvent && (
                  <span>
                    Evento:{' '}
                    <strong className="text-[#0B1E38] dark:text-slate-200">
                      {detail.buffetEvent.code} — {detail.buffetEvent.title}
                    </strong>
                  </span>
                )}
                {detail.financeInstallment && (
                  <span>
                    Parcela:{' '}
                    <strong className="text-[#0B1E38] dark:text-slate-200">
                      {detail.financeInstallment.entry.code} ({detail.financeInstallment.installmentNumber}/
                      {detail.financeInstallment.totalInstallments})
                    </strong>
                  </span>
                )}
              </div>

              {/* QR Code Pix e Copia e Cola */}
              {detail.pixPayload && (
                <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:grid-cols-[200px_1fr] dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="flex flex-col items-center justify-center rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                    <img
                      src={`/api/v1/payments/transactions/${detail.id}/qr.svg`}
                      alt={`QR Code Pix ${detail.code}`}
                      className="h-44 w-44 object-contain"
                    />
                    <a
                      href={`/api/v1/payments/transactions/${detail.id}/qr.svg`}
                      download={`${detail.code}-pix-qr.svg`}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0099E5] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Baixar QR SVG
                    </a>
                  </div>
                  <div className="flex flex-col justify-between space-y-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                        Pix Copia e Cola (Padrão BCB EMV)
                      </h3>
                      <p className="text-xs text-[#64748B] dark:text-slate-400">
                        Chave: <span className="font-mono">{detail.pixKeyUsed}</span> · Txid:{' '}
                        <span className="font-mono">{detail.pixTxid}</span>
                      </p>
                      <textarea
                        readOnly
                        rows={3}
                        value={detail.pixPayload}
                        aria-label="Código Pix Copia e Cola"
                        className="mt-2 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2.5 font-mono text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(detail.pixPayload, 'Pix Copia e Cola')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copiar código Pix
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Link de Pagamento */}
              {detail.paymentLinkUrl && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      Link de pagamento registrado
                    </span>
                    <span className="block truncate font-mono text-xs text-[#0B1E38] dark:text-slate-200">
                      {detail.paymentLinkUrl}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(detail.paymentLinkUrl, 'Link de pagamento')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Copiar link
                  </button>
                </div>
              )}

              {/* Barra de Ações */}
              <div className="flex flex-wrap items-center gap-2 border-y border-[#E2E8F0] py-3 dark:border-slate-800">
                {canCreate &&
                  (detail.status === 'pendente' || detail.status === 'aguardando_confirmacao') && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowConfirmPanel((v) => !v);
                        setShowRefundPanel(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirmar recebimento
                    </button>
                  )}

                {canApproveRefund &&
                  (detail.status === 'confirmada' || detail.status === 'estornada_parcial') && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowRefundPanel((v) => !v);
                        setShowConfirmPanel(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#EF4444]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-red-50 dark:bg-slate-900"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Registrar estorno
                    </button>
                  )}

                {canEdit && detail.status !== 'cancelada' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleToggleReconcile}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                    {detail.reconciled ? 'Reabrir conciliação' : 'Marcar conciliada'}
                  </button>
                )}

                {canEdit &&
                  (detail.status === 'pendente' || detail.status === 'aguardando_confirmacao') && (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#64748B] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancelar cobrança
                    </button>
                  )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Excluir
                  </button>
                )}
              </div>

              {/* Painel Confirmar Recebimento */}
              {showConfirmPanel && (
                <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/20">
                  <h4 className="text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                    Confirmar liquidação desta cobrança
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FormField label="Conta / Caixa de crédito">
                      <select
                        value={confirmBankId}
                        onChange={(e) => setConfirmBankId(e.target.value)}
                        className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        {bankAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.name}
                          </option>
                        ))}
                      </select>
                    </FormField>
                    <FormField label="Data do recebimento">
                      <DatePicker value={confirmDate} onChange={setConfirmDate} />
                    </FormField>
                    <FormField label="NSU / Código autorização (opcional)">
                      <input
                        type="text"
                        value={confirmNsu}
                        onChange={(e) => setConfirmNsu(e.target.value)}
                        className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm font-mono text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </FormField>
                    <FormField label="EndToEnd ID Pix (opcional)">
                      <input
                        type="text"
                        value={confirmEndToEnd}
                        onChange={(e) => setConfirmEndToEnd(e.target.value)}
                        className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm font-mono text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </FormField>
                  </div>
                  {detail.financeInstallmentId && (
                    <label className="flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={autoSettle}
                        onChange={(e) => setAutoSettle(e.target.checked)}
                        className="h-4 w-4 rounded border-[#CBD5E1]"
                      />
                      Dar baixa automática na parcela financeira vinculada
                    </label>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowConfirmPanel(false)}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38]"
                    >
                      Fechar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleConfirmPayment}
                      className="rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
                    >
                      {busy ? 'Confirmando...' : 'Confirmar agora'}
                    </button>
                  </div>
                </div>
              )}

              {/* Painel de Estorno */}
              {showRefundPanel && (
                <div className="space-y-3 rounded-lg border border-red-200 bg-red-50/50 p-3.5 dark:border-red-900 dark:bg-red-950/20">
                  <h4 className="text-xs font-bold text-[#EF4444]">
                    Registrar estorno parcial ou total
                  </h4>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <FormField label="Valor do estorno" required>
                      <MoneyInput
                        valueCents={refundAmountCents}
                        onChangeCents={setRefundAmountCents}
                      />
                    </FormField>
                    <FormField label="Motivo do estorno" required>
                      <input
                        type="text"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        placeholder="Ex.: Desistência parcial / devolução de sinal"
                        className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </FormField>
                  </div>
                  {detail.financeSettlementId && (
                    <label className="flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={reverseFinanceSettlement}
                        onChange={(e) => setReverseFinanceSettlement(e.target.checked)}
                        className="h-4 w-4 rounded border-[#CBD5E1]"
                      />
                      Se estorno for total, estornar também a baixa automática no Financeiro
                    </label>
                  )}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRefundPanel(false)}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38]"
                    >
                      Fechar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRefund}
                      className="rounded-lg bg-[#EF4444] px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-60"
                    >
                      {busy ? 'Estornando...' : 'Aplicar estorno'}
                    </button>
                  </div>
                </div>
              )}

              {/* Histórico de Estornos */}
              {detail.refunds.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-[#0B1E38] dark:text-slate-200">
                    Histórico de estornos ({detail.refunds.length})
                  </h4>
                  <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
                    {detail.refunds.map((ref) => (
                      <div
                        key={ref.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#EF4444]">
                            {ref.refundCode}
                          </span>{' '}
                          <span className="text-[#0B1E38] dark:text-slate-200">{ref.reason}</span>
                          {ref.financeReversed && (
                            <span className="ml-2 text-[11px] text-[#64748B]">
                              · Financeiro estornado
                            </span>
                          )}
                        </div>
                        <div className="text-right tabular-nums">
                          <span className="font-bold text-[#EF4444]">
                            - {formatBRL(ref.amountCents)}
                          </span>{' '}
                          <span className="text-[#64748B]">
                            · {formatDateTimeBR(ref.createdAt)} ({ref.createdByName || 'Sistema'})
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Comprovantes e Anexos */}
              <div className="pt-1">
                <AttachmentManager
                  entityType="PaymentTransaction"
                  entityId={detail.id}
                  canCreate={canCreate || canEdit}
                  canDelete={canEdit}
                  onChanged={refresh}
                />
              </div>
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancelOpen}
        title="Cancelar cobrança?"
        description="A cobrança será marcada como cancelada e não poderá ser confirmada posteriormente."
        confirmLabel="Cancelar cobrança"
        danger={false}
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={handleCancelCharge}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Excluir registro de pagamento?"
        description="Esta ação remove o registro da listagem mantendo trilha de auditoria."
        confirmLabel="Excluir"
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteCharge}
      />
    </div>
  );
}
