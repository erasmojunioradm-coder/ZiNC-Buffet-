import { useState, type FormEvent } from 'react';
import {
  BANK_ACCOUNT_TYPES,
  BANK_ACCOUNT_TYPE_LABELS,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  formatBRL,
  getSaoPauloDateKey,
  type BankAccountType,
  type PaymentMethod,
} from '@zinc/shared';
import { ArrowLeftRight, Edit3, Landmark, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  ConfirmDialog,
  DatePicker,
  FormField,
  MoneyInput,
  SectionCard,
  StatusBadge,
  useToast,
} from '../ui';
import type { BankAccountRecord, BankTransferRecord } from './types';

function formatIsoDateBR(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export interface AccountsAndTransfersPanelProps {
  bankAccounts: BankAccountRecord[];
  transfers: BankTransferRecord[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  onRefresh: () => Promise<void>;
}

export function AccountsAndTransfersPanel({
  bankAccounts,
  transfers,
  canCreate,
  canEdit,
  canDelete,
  canApprove,
  onRefresh,
}: AccountsAndTransfersPanelProps) {
  const { showToast } = useToast();
  const today = getSaoPauloDateKey();

  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccountRecord | null>(null);
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<BankAccountType>('conta_corrente');
  const [bankName, setBankName] = useState('');
  const [branch, setBranch] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [initialBalanceCents, setInitialBalanceCents] = useState(0);
  const [initialBalanceDate, setInitialBalanceDate] = useState(today);
  const [isDefault, setIsDefault] = useState(false);
  const [active, setActive] = useState(true);
  const [savingAccount, setSavingAccount] = useState(false);
  const [deleteAccountTarget, setDeleteAccountTarget] = useState<BankAccountRecord | null>(null);

  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [sourceAccountId, setSourceAccountId] = useState('');
  const [targetAccountId, setTargetAccountId] = useState('');
  const [transferAmountCents, setTransferAmountCents] = useState(0);
  const [transferDate, setTransferDate] = useState(today);
  const [transferMethod, setTransferMethod] = useState<PaymentMethod>('transferencia');
  const [transferDescription, setTransferDescription] = useState('');
  const [savingTransfer, setSavingTransfer] = useState(false);
  const [reverseTransferTarget, setReverseTransferTarget] = useState<BankTransferRecord | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const openNewAccount = () => {
    setEditingAccount(null);
    setName('');
    setAccountType('conta_corrente');
    setBankName('');
    setBranch('');
    setAccountNumber('');
    setInitialBalanceCents(0);
    setInitialBalanceDate(today);
    setIsDefault(false);
    setActive(true);
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: BankAccountRecord) => {
    setEditingAccount(acc);
    setName(acc.name);
    setAccountType(acc.accountType);
    setBankName(acc.bankName);
    setBranch(acc.branch);
    setAccountNumber(acc.accountNumber);
    setInitialBalanceCents(acc.initialBalanceCents);
    setInitialBalanceDate(acc.initialBalanceDate || today);
    setIsDefault(acc.isDefault);
    setActive(acc.active);
    setAccountModalOpen(true);
  };

  const handleSaveAccount = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const payload = {
        name: name.trim(),
        accountType,
        bankName: bankName.trim(),
        branch: branch.trim(),
        accountNumber: accountNumber.trim(),
        initialBalanceCents,
        initialBalanceDate,
        isDefault,
        active,
      };
      if (editingAccount) {
        await apiFetch(`/api/v1/finance/bank-accounts/${editingAccount.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Conta/caixa atualizada.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/finance/bank-accounts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Conta/caixa cadastrada.', tone: 'success' });
      }
      setAccountModalOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar conta.',
        tone: 'error',
      });
    } finally {
      setSavingAccount(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deleteAccountTarget) return;
    try {
      await apiFetch(`/api/v1/finance/bank-accounts/${deleteAccountTarget.id}`, {
        method: 'DELETE',
      });
      showToast({ title: 'Conta removida.', tone: 'success' });
      setDeleteAccountTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Não foi possível excluir a conta.',
        tone: 'error',
      });
    }
  };

  const openTransferModal = () => {
    const activeAccounts = bankAccounts.filter((b) => b.active);
    setSourceAccountId(activeAccounts[0]?.id ?? '');
    setTargetAccountId(activeAccounts[1]?.id ?? activeAccounts[0]?.id ?? '');
    setTransferAmountCents(0);
    setTransferDate(today);
    setTransferMethod('transferencia');
    setTransferDescription('');
    setTransferModalOpen(true);
  };

  const handleSaveTransfer = async (e: FormEvent) => {
    e.preventDefault();
    setSavingTransfer(true);
    try {
      await apiFetch('/api/v1/finance/transfers', {
        method: 'POST',
        body: JSON.stringify({
          sourceAccountId,
          targetAccountId,
          amountCents: transferAmountCents,
          transferDate,
          paymentMethod: transferMethod,
          description: transferDescription.trim(),
        }),
      });
      showToast({
        title: 'Transferência interna entre contas da ZiNC Buffet realizada.',
        tone: 'success',
      });
      setTransferModalOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar transferência.',
        tone: 'error',
      });
    } finally {
      setSavingTransfer(false);
    }
  };

  const handleReverseTransfer = async (e: FormEvent) => {
    e.preventDefault();
    if (!reverseTransferTarget) return;
    try {
      await apiFetch(`/api/v1/finance/transfers/${reverseTransferTarget.id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: reverseReason.trim() }),
      });
      showToast({ title: 'Transferência estornada.', tone: 'success' });
      setReverseTransferTarget(null);
      setReverseReason('');
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao estornar transferência.',
        tone: 'error',
      });
    }
  };

  const activeAccounts = bankAccounts.filter((b) => b.active);

  return (
    <div className="space-y-3">
      <SectionCard
        title="Contas Bancárias, Caixas e Carteiras"
        description="Gerencie as contas financeiras exclusivas do ZiNC Buffet"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreate && activeAccounts.length >= 2 && (
              <button
                type="button"
                onClick={openTransferModal}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <ArrowLeftRight className="h-4 w-4 text-[#0099E5]" strokeWidth={1.75} />
                Transferir entre contas
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={openNewAccount}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <Plus className="h-4 w-4" />
                Nova conta / caixa
              </button>
            )}
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {bankAccounts.map((acc) => (
            <div
              key={acc.id}
              className="flex flex-col justify-between rounded-[12px] border border-[#E2E8F0] bg-[#F4F7FA]/60 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Landmark className="h-4 w-4 shrink-0 text-[#0099E5]" strokeWidth={1.75} />
                    <p className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                      {acc.name}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {acc.isDefault && <StatusBadge label="Padrão" variant="info" />}
                    {!acc.active && <StatusBadge label="Inativa" variant="neutral" />}
                  </div>
                </div>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  {BANK_ACCOUNT_TYPE_LABELS[acc.accountType] ?? acc.accountType}
                  {acc.bankName ? ` · ${acc.bankName}` : ''}
                  {acc.accountNumber ? ` · Conta ${acc.accountNumber}` : ''}
                </p>
              </div>

              <div className="mt-4 flex items-end justify-between border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <div>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">Saldo atual</p>
                  <p
                    className={`font-mono text-base font-bold tabular-nums ${
                      acc.currentBalanceCents >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {formatBRL(acc.currentBalanceCents)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditAccount(acc)}
                      className="rounded-lg border border-[#CBD5E1] bg-white p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      title="Editar conta"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {canDelete && !acc.isDefault && (
                    <button
                      type="button"
                      onClick={() => setDeleteAccountTarget(acc)}
                      className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
                      title="Excluir conta"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        title="Transferências entre contas do ZiNC Buffet"
        description="Movimentações internas entre caixas, carteiras e bancos da mesma empresa"
      >
        {transfers.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#64748B] dark:text-slate-400">
            Nenhuma transferência interna registrada até o momento.
          </p>
        ) : (
          <div className="space-y-2">
            {transfers.map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs dark:border-slate-800"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#64748B] dark:text-slate-400">
                      {t.code}
                    </span>
                    <span className="font-bold text-[#0B1E38] dark:text-slate-100">
                      {t.sourceAccount.name} → {t.targetAccount.name}
                    </span>
                    {t.reversedAt && <StatusBadge label="Estornada" variant="neutral" />}
                  </div>
                  <p className="text-[#64748B] dark:text-slate-400">
                    {formatIsoDateBR(t.transferDate)} · {t.description} ·{' '}
                    {PAYMENT_METHOD_LABELS[t.paymentMethod]}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(t.amountCents)}
                  </span>
                  {!t.reversedAt && (canApprove || canDelete) && (
                    <button
                      type="button"
                      onClick={() => {
                        setReverseTransferTarget(t);
                        setReverseReason('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Estornar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* Modal Conta/Caixa */}
      {accountModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                {editingAccount ? 'Editar Conta / Caixa' : 'Nova Conta / Caixa'}
              </h3>
              <button
                type="button"
                onClick={() => setAccountModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="space-y-3 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Nome da conta ou caixa" required>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: Conta Banco Inter, Caixa Recepção"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Tipo" required>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as BankAccountType)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {BANK_ACCOUNT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {BANK_ACCOUNT_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FormField label="Instituição / Banco">
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Agência">
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Número da conta">
                  <input
                    type="text"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Saldo inicial de abertura">
                  <MoneyInput
                    valueCents={initialBalanceCents}
                    onChangeCents={setInitialBalanceCents}
                  />
                </FormField>
                <FormField label="Data do saldo inicial">
                  <DatePicker value={initialBalanceDate} onChange={setInitialBalanceDate} />
                </FormField>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0099E5]"
                  />
                  Conta padrão para baixas
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0099E5]"
                  />
                  Conta ativa
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                >
                  {savingAccount ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Transferência */}
      {transferModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                Transferência entre Contas do ZiNC Buffet
              </h3>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTransfer} className="space-y-3 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Conta de origem" required>
                  <select
                    value={sourceAccountId}
                    onChange={(e) => setSourceAccountId(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {activeAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({formatBRL(b.currentBalanceCents)})
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Conta de destino" required>
                  <select
                    value={targetAccountId}
                    onChange={(e) => setTargetAccountId(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {activeAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({formatBRL(b.currentBalanceCents)})
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <FormField label="Valor" required>
                  <MoneyInput
                    valueCents={transferAmountCents}
                    onChangeCents={setTransferAmountCents}
                  />
                </FormField>
                <FormField label="Data" required>
                  <DatePicker value={transferDate} onChange={setTransferDate} />
                </FormField>
                <FormField label="Meio" required>
                  <select
                    value={transferMethod}
                    onChange={(e) => setTransferMethod(e.target.value as PaymentMethod)}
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
              <FormField label="Descrição" required>
                <input
                  type="text"
                  required
                  value={transferDescription}
                  onChange={(e) => setTransferDescription(e.target.value)}
                  placeholder="Ex.: Depósito de fechamento do caixa semanal"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingTransfer}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                >
                  {savingTransfer ? 'Transferindo...' : 'Confirmar Transferência'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reverseTransferTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0B1E38]/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleReverseTransfer}
            className="w-full max-w-md space-y-4 rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
              Estornar Transferência {reverseTransferTarget.code}
            </h3>
            <FormField label="Motivo do estorno" required>
              <input
                type="text"
                required
                minLength={3}
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReverseTransferTarget(null)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                Voltar
              </button>
              <button
                type="submit"
                className="min-h-[38px] rounded-lg bg-rose-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-rose-700"
              >
                Estornar
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteAccountTarget)}
        title="Remover conta / caixa?"
        description={
          deleteAccountTarget
            ? `Deseja remover "${deleteAccountTarget.name}"? Só é permitido se não houver movimentações vinculadas.`
            : ''
        }
        confirmLabel="Remover"
        danger
        onCancel={() => setDeleteAccountTarget(null)}
        onConfirm={() => {
          void handleDeleteAccount();
        }}
      />
    </div>
  );
}
