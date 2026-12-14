import { useState, type FormEvent } from 'react';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  getSaoPauloDateKey,
  type FinanceEntryType,
  type PaymentMethod,
} from '@zinc/shared';
import { FileSpreadsheet, Plus, Save, Trash2 } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { SpreadsheetImportModal } from '../import/SpreadsheetImportModal';
import { DatePicker, FormField, InlineHelp, MoneyInput, SectionCard, useToast } from '../ui';
import type { BankAccountRecord, ChartAccountRecord } from './types';

interface OpeningTitleDraft {
  key: string;
  entryType: FinanceEntryType;
  title: string;
  counterpartyName: string;
  chartAccountId: string;
  dueDate: string;
  amountCents: number;
  paymentMethod: PaymentMethod;
}

export interface OpeningBalancesPanelProps {
  bankAccounts: BankAccountRecord[];
  chartAccounts: ChartAccountRecord[];
  canCreate: boolean;
  onRefresh: () => Promise<void>;
}

export function OpeningBalancesPanel({
  bankAccounts,
  chartAccounts,
  canCreate,
  onRefresh,
}: OpeningBalancesPanelProps) {
  const { showToast } = useToast();
  const today = getSaoPauloDateKey();

  const [cutoffDate, setCutoffDate] = useState(today);
  const [accountBalances, setAccountBalances] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const acc of bankAccounts) {
      map[acc.id] = acc.initialBalanceCents;
    }
    return map;
  });
  const [titles, setTitles] = useState<OpeningTitleDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const defaultReceitaChart = chartAccounts.find((c) => c.type === 'receita' && c.active);
  const defaultDespesaChart = chartAccounts.find((c) => c.type === 'despesa' && c.active);

  const addDraftTitle = (entryType: FinanceEntryType) => {
    const chartId =
      entryType === 'receber'
        ? defaultReceitaChart?.id ?? ''
        : defaultDespesaChart?.id ?? '';
    setTitles((prev) => [
      ...prev,
      {
        key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        entryType,
        title: '',
        counterpartyName: '',
        chartAccountId: chartId,
        dueDate: cutoffDate,
        amountCents: 0,
        paymentMethod: 'pix',
      },
    ]);
  };

  const updateDraft = (key: string, patch: Partial<OpeningTitleDraft>) => {
    setTitles((prev) => prev.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  };

  const removeDraft = (key: string) => {
    setTitles((prev) => prev.filter((t) => t.key !== key));
  };

  const handleApplyOpeningBalances = async (e: FormEvent) => {
    e.preventDefault();
    for (const t of titles) {
      if (!t.title.trim() || t.amountCents <= 0 || !t.chartAccountId) {
        showToast({
          title: 'Preencha descrição, categoria e valor maior que zero em todos os títulos listados.',
          tone: 'warning',
        });
        return;
      }
    }

    setSaving(true);
    try {
      const result = await apiFetch<{
        updatedAccountsCount: number;
        createdTitlesCount: number;
        cutoffDate: string;
      }>('/api/v1/finance/opening-balances', {
        method: 'POST',
        body: JSON.stringify({
          cutoffDate,
          accounts: bankAccounts.map((acc) => ({
            bankAccountId: acc.id,
            balanceCents: accountBalances[acc.id] ?? acc.initialBalanceCents,
          })),
          titles: titles.map((t) => ({
            entryType: t.entryType,
            title: t.title.trim(),
            counterpartyName: t.counterpartyName.trim(),
            chartAccountId: t.chartAccountId,
            dueDate: t.dueDate,
            amountCents: t.amountCents,
            paymentMethod: t.paymentMethod,
          })),
        }),
      });
      showToast({
        title: `Implantação salva: ${result.updatedAccountsCount} conta(s) atualizada(s) e ${result.createdTitlesCount} título(s) lançado(s).`,
        tone: 'success',
      });
      setTitles([]);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao salvar saldos iniciais.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      <InlineHelp text="Use esta tela na implantação do sistema para informar a data de corte, o saldo real existente em cada banco/caixa e os sinais ou parcelas de festas já fechadas (a receber) ou compromissos em aberto (a pagar), sem perder o histórico anterior." />

      <SectionCard
        title="Saldos Iniciais de Implantação"
        description="Defina a data de corte, os saldos das contas e lance ou importe os títulos em aberto"
        actions={
          canCreate ? (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <FileSpreadsheet className="h-4 w-4 text-[#0099E5]" strokeWidth={1.75} />
              Importar títulos via planilha (.csv / .xlsx)
            </button>
          ) : null
        }
      >
        <form onSubmit={handleApplyOpeningBalances} className="space-y-5">
          <div className="max-w-xs">
            <FormField label="Data de corte da implantação" required>
              <DatePicker value={cutoffDate} onChange={setCutoffDate} />
            </FormField>
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
              1. Saldo inicial de cada conta bancária e caixa
            </h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {bankAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F4F7FA]/60 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <FormField
                    label={acc.name}
                    hint={acc.initialBalanceDate ? `Último corte: ${acc.initialBalanceDate}` : undefined}
                  >
                    <MoneyInput
                      valueCents={accountBalances[acc.id] ?? acc.initialBalanceCents}
                      onChangeCents={(cents) =>
                        setAccountBalances((prev) => ({ ...prev, [acc.id]: cents }))
                      }
                      disabled={!canCreate}
                    />
                  </FormField>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                  2. Títulos em aberto na data de corte (digitação rápida)
                </h4>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Informe sinais/parcelas de festas já fechadas a receber ou despesas a pagar já assumidas.
                </p>
              </div>
              {canCreate && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => addDraftTitle('receber')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5 text-emerald-600" />
                    Receber em aberto
                  </button>
                  <button
                    type="button"
                    onClick={() => addDraftTitle('pagar')}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5 text-rose-600" />
                    Pagar em aberto
                  </button>
                </div>
              )}
            </div>

            {titles.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#CBD5E1] px-4 py-5 text-center text-xs text-[#64748B] dark:border-slate-700 dark:text-slate-400">
                Nenhum título digitado acima. Você pode adicionar linhas manualmente ou usar o botão &ldquo;Importar títulos via planilha&rdquo;.
              </p>
            ) : (
              <div className="space-y-2">
                {titles.map((t) => {
                  const charts = chartAccounts.filter(
                    (c) => c.type === (t.entryType === 'receber' ? 'receita' : 'despesa') && c.active,
                  );
                  return (
                    <div
                      key={t.key}
                      className="grid grid-cols-1 gap-2 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA]/50 p-3 md:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="md:col-span-2">
                        <FormField label="Tipo">
                          <select
                            value={t.entryType}
                            onChange={(e) => {
                              const nextType = e.target.value as FinanceEntryType;
                              const nextChart = chartAccounts.find(
                                (c) =>
                                  c.type === (nextType === 'receber' ? 'receita' : 'despesa') &&
                                  c.active,
                              );
                              updateDraft(t.key, {
                                entryType: nextType,
                                chartAccountId: nextChart?.id ?? '',
                              });
                            }}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            <option value="receber">A Receber</option>
                            <option value="pagar">A Pagar</option>
                          </select>
                        </FormField>
                      </div>
                      <div className="md:col-span-3">
                        <FormField label="Descrição do título" required>
                          <input
                            type="text"
                            required
                            value={t.title}
                            onChange={(e) => updateDraft(t.key, { title: e.target.value })}
                            placeholder="Ex.: Saldo Festa 15 Anos"
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>
                      </div>
                      <div className="md:col-span-2">
                        <FormField label="Cliente / Fornecedor">
                          <input
                            type="text"
                            value={t.counterpartyName}
                            onChange={(e) =>
                              updateDraft(t.key, { counterpartyName: e.target.value })
                            }
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>
                      </div>
                      <div className="md:col-span-2">
                        <FormField label="Categoria">
                          <select
                            value={t.chartAccountId}
                            onChange={(e) => updateDraft(t.key, { chartAccountId: e.target.value })}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            {charts.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </FormField>
                      </div>
                      <div className="md:col-span-1">
                        <FormField label="Venc.">
                          <DatePicker
                            value={t.dueDate}
                            onChange={(v) => updateDraft(t.key, { dueDate: v })}
                          />
                        </FormField>
                      </div>
                      <div className="md:col-span-2 flex items-end gap-1.5">
                        <div className="flex-1">
                          <FormField label="Valor">
                            <MoneyInput
                              valueCents={t.amountCents}
                              onChangeCents={(c) => updateDraft(t.key, { amountCents: c })}
                            />
                          </FormField>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDraft(t.key)}
                          className="mb-0.5 rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400"
                          title="Remover linha"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="md:col-span-12 flex items-center gap-2 text-xs text-[#64748B]">
                        <span>Forma prevista:</span>
                        <select
                          value={t.paymentMethod}
                          onChange={(e) =>
                            updateDraft(t.key, { paymentMethod: e.target.value as PaymentMethod })
                          }
                          className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          {PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>
                              {PAYMENT_METHOD_LABELS[pm]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {canCreate && (
            <div className="flex justify-end border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Aplicando...' : 'Salvar Saldos Iniciais'}
              </button>
            </div>
          )}
        </form>
      </SectionCard>

      <SpreadsheetImportModal
        open={importOpen}
        kind="opening_balances"
        extraCommitBody={{ cutoffDate }}
        onClose={() => setImportOpen(false)}
        onImported={() => {
          void onRefresh();
        }}
      />
    </div>
  );
}
