import { useState, type FormEvent } from 'react';
import {
  CARD_TERMINAL_BRANDS,
  DEFAULT_BRAND_RATE_PRESETS,
  TERMINAL_CONNECTION_MODES,
  TERMINAL_CONNECTION_MODE_LABELS,
  type CardTerminalBrand,
  type TerminalConnectionMode,
} from '@zinc/shared';
import { CreditCard, Sparkles, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { FormField, useToast } from '../ui';
import type { CardTerminalRecord, PaymentBankAccountOption } from './types';

interface TerminalFormModalProps {
  bankAccounts: PaymentBankAccountOption[];
  editingTerminal?: CardTerminalRecord | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function bpsToPercentInput(bps: number): string {
  return (bps / 100).toFixed(2).replace('.', ',');
}

function percentInputToBps(raw: string): number {
  const num = Number.parseFloat(raw.replace(',', '.').trim());
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(5000, Math.round(num * 100));
}

export function TerminalFormModal({
  bankAccounts,
  editingTerminal,
  onClose,
  onSaved,
}: TerminalFormModalProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(editingTerminal);

  const initialPreset = DEFAULT_BRAND_RATE_PRESETS.SumUp;

  const [name, setName] = useState(editingTerminal?.name ?? 'SumUp Principal Salão');
  const [brand, setBrand] = useState<CardTerminalBrand>(editingTerminal?.brand ?? 'SumUp');
  const [model, setModel] = useState(editingTerminal?.model ?? 'Solo');
  const [serialNumber, setSerialNumber] = useState(editingTerminal?.serialNumber ?? '');
  const [connectionMode, setConnectionMode] = useState<TerminalConnectionMode>(
    editingTerminal?.connectionMode ?? 'sumup_solo',
  );
  const [defaultBankAccountId, setDefaultBankAccountId] = useState(
    editingTerminal?.defaultBankAccountId ?? bankAccounts.find((b) => b.isDefault)?.id ?? bankAccounts[0]?.id ?? '',
  );

  const [debitRate, setDebitRate] = useState(
    bpsToPercentInput(editingTerminal?.debitFeeBps ?? initialPreset.debitFeeBps),
  );
  const [creditCashRate, setCreditCashRate] = useState(
    bpsToPercentInput(editingTerminal?.creditCashFeeBps ?? initialPreset.creditCashFeeBps),
  );
  const [credit2To6Rate, setCredit2To6Rate] = useState(
    bpsToPercentInput(
      editingTerminal?.creditInstallment2To6FeeBps ?? initialPreset.creditInstallment2To6FeeBps,
    ),
  );
  const [credit7To12Rate, setCredit7To12Rate] = useState(
    bpsToPercentInput(
      editingTerminal?.creditInstallment7To12FeeBps ?? initialPreset.creditInstallment7To12FeeBps,
    ),
  );
  const [pixMachineRate, setPixMachineRate] = useState(
    bpsToPercentInput(editingTerminal?.pixMachineFeeBps ?? initialPreset.pixMachineFeeBps),
  );
  const [anticipationRate, setAnticipationRate] = useState(
    bpsToPercentInput(editingTerminal?.anticipationFeeBps ?? initialPreset.anticipationFeeBps),
  );

  const [settlementDaysDebit, setSettlementDaysDebit] = useState(
    editingTerminal?.settlementDaysDebit ?? initialPreset.settlementDaysDebit,
  );
  const [settlementDaysCredit, setSettlementDaysCredit] = useState(
    editingTerminal?.settlementDaysCredit ?? initialPreset.settlementDaysCredit,
  );
  const [settlementDaysPix, setSettlementDaysPix] = useState(
    editingTerminal?.settlementDaysPix ?? initialPreset.settlementDaysPix,
  );
  const [isDefault, setIsDefault] = useState(editingTerminal?.isDefault ?? true);
  const [active, setActive] = useState(editingTerminal?.active ?? true);
  const [notes, setNotes] = useState(editingTerminal?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const applyBrandPreset = (targetBrand: CardTerminalBrand) => {
    const preset = DEFAULT_BRAND_RATE_PRESETS[targetBrand];
    setDebitRate(bpsToPercentInput(preset.debitFeeBps));
    setCreditCashRate(bpsToPercentInput(preset.creditCashFeeBps));
    setCredit2To6Rate(bpsToPercentInput(preset.creditInstallment2To6FeeBps));
    setCredit7To12Rate(bpsToPercentInput(preset.creditInstallment7To12FeeBps));
    setPixMachineRate(bpsToPercentInput(preset.pixMachineFeeBps));
    setAnticipationRate(bpsToPercentInput(preset.anticipationFeeBps));
    setSettlementDaysDebit(preset.settlementDaysDebit);
    setSettlementDaysCredit(preset.settlementDaysCredit);
    setSettlementDaysPix(preset.settlementDaysPix);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast({ title: 'Informe o nome da maquininha.', tone: 'warning' });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        brand,
        model: model.trim(),
        serialNumber: serialNumber.trim(),
        connectionMode,
        defaultBankAccountId: defaultBankAccountId || null,
        debitFeeBps: percentInputToBps(debitRate),
        creditCashFeeBps: percentInputToBps(creditCashRate),
        creditInstallment2To6FeeBps: percentInputToBps(credit2To6Rate),
        creditInstallment7To12FeeBps: percentInputToBps(credit7To12Rate),
        pixMachineFeeBps: percentInputToBps(pixMachineRate),
        anticipationFeeBps: percentInputToBps(anticipationRate),
        settlementDaysDebit: Math.max(0, Number(settlementDaysDebit) || 0),
        settlementDaysCredit: Math.max(0, Number(settlementDaysCredit) || 0),
        settlementDaysPix: Math.max(0, Number(settlementDaysPix) || 0),
        isDefault,
        active,
        notes: notes.trim(),
      };

      if (isEditing && editingTerminal) {
        await apiFetch(`/api/v1/payments/terminals/${editingTerminal.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Maquininha e taxas atualizadas.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/payments/terminals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Maquininha cadastrada com sucesso.', tone: 'success' });
      }

      await onSaved();
      onClose();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar maquininha.',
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
      aria-label={isEditing ? 'Editar maquininha' : 'Cadastrar maquininha'}
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                {isEditing ? `Editar ${editingTerminal?.name}` : 'Nova maquininha / terminal'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Configure taxas da SumUp ou outra operadora e a conta de destino no ZiNC Buffet.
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Nome identificador" required>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: SumUp Solo Recepção"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Marca / Operadora" required>
              <div className="flex gap-2">
                <select
                  value={brand}
                  onChange={(e) => setBrand(e.target.value as CardTerminalBrand)}
                  className="min-h-[38px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {CARD_TERMINAL_BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => applyBrandPreset(brand)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  title="Preencher taxas médias da marca selecionada"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                  Sugerir taxas
                </button>
              </div>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Modelo">
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Solo / Top / Smart"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Modo de conexão">
              <select
                value={connectionMode}
                onChange={(e) => setConnectionMode(e.target.value as TerminalConnectionMode)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {TERMINAL_CONNECTION_MODES.map((m) => (
                  <option key={m} value={m}>
                    {TERMINAL_CONNECTION_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Número de série / ID">
              <input
                type="text"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="Opcional"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm font-mono text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <FormField label="Conta bancária / caixa de destino padrão">
            <select
              value={defaultBankAccountId}
              onChange={(e) => setDefaultBankAccountId(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Selecionar manualmente na cobrança</option>
              {bankAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </FormField>

          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
            <h3 className="mb-2.5 text-xs font-bold text-[#0B1E38] dark:text-slate-200">
              Tabela de taxas (%) e prazo de recebimento
            </h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <FormField label="Débito (%)">
                <input
                  type="text"
                  value={debitRate}
                  onChange={(e) => setDebitRate(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Crédito 1x (%)">
                <input
                  type="text"
                  value={creditCashRate}
                  onChange={(e) => setCreditCashRate(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Crédito 2x–6x (%)">
                <input
                  type="text"
                  value={credit2To6Rate}
                  onChange={(e) => setCredit2To6Rate(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Crédito 7x–12x (%)">
                <input
                  type="text"
                  value={credit7To12Rate}
                  onChange={(e) => setCredit7To12Rate(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Pix na máquina (%)">
                <input
                  type="text"
                  value={pixMachineRate}
                  onChange={(e) => setPixMachineRate(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Adicional antecipação (%)">
                <input
                  type="text"
                  value={anticipationRate}
                  onChange={(e) => setAnticipationRate(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-3 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
              <FormField label="Prazo Débito (dias)">
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={settlementDaysDebit}
                  onChange={(e) => setSettlementDaysDebit(Number(e.target.value))}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Prazo Crédito (dias)">
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={settlementDaysCredit}
                  onChange={(e) => setSettlementDaysCredit(Number(e.target.value))}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Prazo Pix (dias)">
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={settlementDaysPix}
                  onChange={(e) => setSettlementDaysPix(Number(e.target.value))}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </FormField>
            </div>
          </div>

          <FormField label="Observações operacionais">
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Senha de estorno guardada com a gerência; usar conta Caixa Itaú."
              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-200">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#0099E5]"
              />
              Definir como maquininha padrão do Buffet
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-200">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#0099E5]"
              />
              Terminal ativo para cobranças
            </label>
          </div>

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
              {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Cadastrar maquininha'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
