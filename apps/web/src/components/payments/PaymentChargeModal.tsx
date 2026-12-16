import { useMemo, useState, type FormEvent } from 'react';
import {
  PAYMENT_CHARGE_CHANNELS,
  PAYMENT_CHARGE_CHANNEL_LABELS,
  calculatePaymentChargeBreakdown,
  formatBRL,
  formatDateBR,
  formatFeePercentBps,
  getSaoPauloDateKey,
  type PaymentChargeChannel,
} from '@zinc/shared';
import { QrCode, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { FormField, MoneyInput, useToast } from '../ui';
import type {
  CardTerminalRecord,
  CompanyPixSummary,
  OpenInstallmentOption,
  PaymentBankAccountOption,
} from './types';

interface PaymentChargeModalProps {
  companyPix: CompanyPixSummary;
  terminals: CardTerminalRecord[];
  bankAccounts: PaymentBankAccountOption[];
  clients: Array<{ id: string; fullName: string }>;
  events: Array<{ id: string; code: string; title: string; eventDate: string; clientId: string }>;
  contracts: Array<{
    id: string;
    code: string;
    title: string;
    clientId: string;
    buffetEventId: string | null;
    finalAmountCents: number;
  }>;
  openInstallments: OpenInstallmentOption[];
  onClose: () => void;
  onCreated: (createdTransactionId: string) => Promise<void>;
}

export function PaymentChargeModal({
  companyPix,
  terminals,
  bankAccounts,
  clients,
  events,
  contracts,
  openInstallments,
  onClose,
  onCreated,
}: PaymentChargeModalProps) {
  const { showToast } = useToast();
  const activeTerminals = terminals.filter((t) => t.active);
  const defaultTerminal = activeTerminals.find((t) => t.isDefault) ?? activeTerminals[0] ?? null;

  const [channel, setChannel] = useState<PaymentChargeChannel>('pix_estatico_copia_cola');
  const [financeInstallmentId, setFinanceInstallmentId] = useState('');
  const [title, setTitle] = useState('');
  const [grossAmountCents, setGrossAmountCents] = useState(0);
  const [installmentsCount, setInstallmentsCount] = useState(1);
  const [terminalId, setTerminalId] = useState(defaultTerminal?.id ?? '');
  const [bankAccountId, setBankAccountId] = useState(
    defaultTerminal?.defaultBankAccountId ??
      bankAccounts.find((b) => b.isDefault)?.id ??
      bankAccounts[0]?.id ??
      '',
  );
  const [clientId, setClientId] = useState('');
  const [buffetEventId, setBuffetEventId] = useState('');
  const [contractId, setContractId] = useState('');
  const [pixKeyOverride, setPixKeyOverride] = useState(companyPix.pixKey);
  const [cardBrandLabel, setCardBrandLabel] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  const [nsuOrAuthCode, setNsuOrAuthCode] = useState('');
  const [paymentLinkUrl, setPaymentLinkUrl] = useState('');
  const [confirmImmediately, setConfirmImmediately] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedTerminal = useMemo(
    () => terminals.find((t) => t.id === terminalId) ?? null,
    [terminalId, terminals],
  );

  const isMachineChannel =
    channel === 'maquininha_debito' ||
    channel === 'maquininha_credito_avista' ||
    channel === 'maquininha_credito_parcelado' ||
    channel === 'maquininha_pix';

  const isPixFlow =
    channel === 'pix_estatico_copia_cola' ||
    channel === 'pix_dinamico_manual' ||
    channel === 'maquininha_pix';

  const today = getSaoPauloDateKey();
  const breakdown = useMemo(
    () =>
      calculatePaymentChargeBreakdown({
        grossAmountCents,
        channel,
        installmentsCount: channel === 'maquininha_credito_parcelado' ? Math.max(2, installmentsCount) : 1,
        issueDate: today,
        terminal: selectedTerminal,
      }),
    [channel, grossAmountCents, installmentsCount, selectedTerminal, today],
  );

  const handleSelectInstallment = (nextId: string) => {
    setFinanceInstallmentId(nextId);
    const found = openInstallments.find((i) => i.id === nextId);
    if (!found) return;
    const remaining = Math.max(0, found.amountCents - found.paidAmountCents);
    setGrossAmountCents(remaining);
    setTitle(
      `${found.entry.title} (${found.installmentNumber}/${found.totalInstallments})`,
    );
    if (found.entry.clientId) setClientId(found.entry.clientId);
  };

  const handleSelectContract = (nextContractId: string) => {
    setContractId(nextContractId);
    const found = contracts.find((c) => c.id === nextContractId);
    if (!found) return;
    if (!clientId) setClientId(found.clientId);
    if (!buffetEventId && found.buffetEventId) setBuffetEventId(found.buffetEventId);
    if (!title) setTitle(`Recebimento ${found.code} — ${found.title}`);
    if (grossAmountCents === 0) setGrossAmountCents(found.finalAmountCents);
  };

  const handleChannelChange = (next: PaymentChargeChannel) => {
    setChannel(next);
    if (next === 'maquininha_credito_parcelado' && installmentsCount < 2) {
      setInstallmentsCount(3);
    } else if (next !== 'maquininha_credito_parcelado') {
      setInstallmentsCount(1);
    }
    if (
      next === 'maquininha_debito' ||
      next === 'maquininha_credito_avista' ||
      next === 'maquininha_credito_parcelado'
    ) {
      setConfirmImmediately(true);
    } else {
      setConfirmImmediately(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || grossAmountCents <= 0) {
      showToast({ title: 'Informe descrição e valor maior que zero.', tone: 'warning' });
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{ item: { id: string; code: string } }>(
        '/api/v1/payments/transactions',
        {
          method: 'POST',
          body: JSON.stringify({
            title: title.trim(),
            channel,
            terminalId: isMachineChannel || channel === 'link_pagamento' ? terminalId || null : null,
            clientId: clientId || null,
            buffetEventId: buffetEventId || null,
            contractId: contractId || null,
            financeInstallmentId: financeInstallmentId || null,
            bankAccountId: bankAccountId || null,
            grossAmountCents,
            installmentsCount:
              channel === 'maquininha_credito_parcelado' ? Math.max(2, installmentsCount) : 1,
            issueDate: today,
            cardBrandLabel: cardBrandLabel.trim(),
            cardLast4: cardLast4.trim(),
            nsuOrAuthCode: nsuOrAuthCode.trim(),
            paymentLinkUrl: paymentLinkUrl.trim(),
            pixKeyOverride: isPixFlow ? pixKeyOverride.trim() : '',
            confirmImmediately,
            autoSettleInstallment: true,
            notes: notes.trim(),
          }),
        },
      );

      showToast({
        title: `Cobrança ${res.item.code} gerada com sucesso.`,
        tone: 'success',
      });
      await onCreated(res.item.id);
      onClose();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao gerar cobrança.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Nova cobrança Pix ou Maquininha"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <QrCode className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                Nova cobrança Pix, Link ou Maquininha
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Gere QR Code Pix offline padrão BCB ou registre venda na maquininha com cálculo automático de taxa e baixa.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0B1E38] dark:hover:bg-slate-800"
            aria-label="Fechar janela"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
              Canal de pagamento
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PAYMENT_CHARGE_CHANNELS.map((c) => {
                const active = channel === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleChannelChange(c)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#0099E5] bg-[#0099E5] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {PAYMENT_CHARGE_CHANNEL_LABELS[c]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Vincular a parcela em aberto (opcional)">
              <select
                value={financeInstallmentId}
                onChange={(e) => handleSelectInstallment(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Cobrança avulsa / sem parcela prévia</option>
                {openInstallments.map((inst) => {
                  const rem = Math.max(0, inst.amountCents - inst.paidAmountCents);
                  return (
                    <option key={inst.id} value={inst.id}>
                      {inst.entry.code} ({inst.installmentNumber}/{inst.totalInstallments}) —{' '}
                      {inst.entry.counterpartyName || inst.entry.title} · Saldo {formatBRL(rem)}
                    </option>
                  );
                })}
              </select>
            </FormField>

            <FormField label="Valor bruto da cobrança" required>
              <MoneyInput
                valueCents={grossAmountCents}
                onChangeCents={setGrossAmountCents}
                ariaLabel="Valor bruto da cobrança"
              />
            </FormField>
          </div>

          <FormField label="Descrição da cobrança" required>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Sinal casamento Ana & Lucas — Parcela 1"
              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Cliente">
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Não vinculado</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Festa / Evento">
              <select
                value={buffetEventId}
                onChange={(e) => setBuffetEventId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Não vinculado</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.code} — {ev.title} ({formatDateBR(ev.eventDate)})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Contrato">
              <select
                value={contractId}
                onChange={(e) => handleSelectContract(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Não vinculado</option>
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(isMachineChannel || channel === 'link_pagamento') && (
              <FormField label="Maquininha / Operadora">
                <select
                  value={terminalId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTerminalId(id);
                    const found = terminals.find((t) => t.id === id);
                    if (found?.defaultBankAccountId) {
                      setBankAccountId(found.defaultBankAccountId);
                    }
                  }}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Sem maquininha específica (taxa padrão)</option>
                  {activeTerminals.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.brand} — {t.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}

            <FormField label="Conta / Caixa destino">
              <select
                value={bankAccountId}
                onChange={(e) => setBankAccountId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {bankAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </FormField>

            {isPixFlow && (
              <FormField
                label="Chave Pix recebedora"
                hint={
                  companyPix.pixKey
                    ? 'Pré-carregada do cadastro da ZiNC Buffet.'
                    : 'Configure a chave padrão em Administração → Dados da Empresa.'
                }
                required={channel !== 'maquininha_pix'}
              >
                <input
                  type="text"
                  value={pixKeyOverride}
                  onChange={(e) => setPixKeyOverride(e.target.value)}
                  placeholder="CNPJ, telefone, e-mail ou chave aleatória"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            )}
          </div>

          {channel === 'maquininha_credito_parcelado' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="Número de parcelas">
                <input
                  type="number"
                  min={2}
                  max={24}
                  value={installmentsCount}
                  onChange={(e) => setInstallmentsCount(Math.max(2, Number(e.target.value) || 2))}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Bandeira (Visa, Master...)">
                <input
                  type="text"
                  value={cardBrandLabel}
                  onChange={(e) => setCardBrandLabel(e.target.value)}
                  placeholder="Ex.: Mastercard"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <FormField label="4 últimos dígitos">
                <input
                  type="text"
                  maxLength={4}
                  value={cardLast4}
                  onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="1234"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            </div>
          )}

          {isMachineChannel && channel !== 'maquininha_credito_parcelado' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField label="NSU / Código autorização">
                <input
                  type="text"
                  value={nsuOrAuthCode}
                  onChange={(e) => setNsuOrAuthCode(e.target.value)}
                  placeholder="Comprovante da máquina"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Bandeira">
                <input
                  type="text"
                  value={cardBrandLabel}
                  onChange={(e) => setCardBrandLabel(e.target.value)}
                  placeholder="Visa / Elo / Master"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Últimos 4 dígitos">
                <input
                  type="text"
                  maxLength={4}
                  value={cardLast4}
                  onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="0000"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            </div>
          )}

          {channel === 'link_pagamento' && (
            <FormField
              label="URL do link de pagamento (opcional)"
              hint="Se vazio, o ZiNC gera automaticamente uma referência rastreável para envio."
            >
              <input
                type="text"
                value={paymentLinkUrl}
                onChange={(e) => setPaymentLinkUrl(e.target.value)}
                placeholder="https://pay.sumup.com/..."
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          )}

          {/* Prévia transparente de taxa e valor líquido */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950/50">
            <div>
              <span className="block text-[#64748B] dark:text-slate-400">Valor bruto</span>
              <span className="text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                {formatBRL(breakdown.grossAmountCents)}
              </span>
            </div>
            <div>
              <span className="block text-[#64748B] dark:text-slate-400">
                Taxa ({formatFeePercentBps(breakdown.feeBps)})
              </span>
              <span className="text-sm font-bold tabular-nums text-[#F59E0B]">
                - {formatBRL(breakdown.feeAmountCents)}
              </span>
            </div>
            <div>
              <span className="block text-[#64748B] dark:text-slate-400">Líquido ZiNC</span>
              <span className="text-sm font-bold tabular-nums text-[#10B981]">
                {formatBRL(breakdown.netAmountCents)}
              </span>
            </div>
            <div>
              <span className="block text-[#64748B] dark:text-slate-400">Previsão repasse</span>
              <span className="text-sm font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                {formatDateBR(breakdown.expectedSettlementDate)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-200">
              <input
                type="checkbox"
                checked={confirmImmediately}
                onChange={(e) => setConfirmImmediately(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#0099E5]"
              />
              Pagamento já aprovado / recebido agora (dá baixa automática na parcela vinculada)
            </label>
          </div>

          <FormField label="Observações internas">
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Informações adicionais da negociação ou comprovante."
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
            >
              {saving ? 'Gerando...' : confirmImmediately ? 'Registrar recebimento' : 'Gerar cobrança'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
