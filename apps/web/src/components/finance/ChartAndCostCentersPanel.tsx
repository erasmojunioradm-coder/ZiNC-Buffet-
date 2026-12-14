import { useState, type FormEvent } from 'react';
import {
  CHART_ACCOUNT_TYPE_LABELS,
  COST_CENTER_TYPE_LABELS,
  type ChartAccountType,
  type CostCenterType,
} from '@zinc/shared';
import { FolderTree, Plus, Trash2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  ConfirmDialog,
  DatePicker,
  FormField,
  SectionCard,
  StatusBadge,
  useToast,
} from '../ui';
import type { ChartAccountRecord, CostCenterRecord } from './types';

export interface ChartAndCostCentersPanelProps {
  chartAccounts: ChartAccountRecord[];
  costCenters: CostCenterRecord[];
  canCreate: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void>;
}

export function ChartAndCostCentersPanel({
  chartAccounts,
  costCenters,
  canCreate,
  canDelete,
  onRefresh,
}: ChartAndCostCentersPanelProps) {
  const { showToast } = useToast();

  const [chartModalOpen, setChartModalOpen] = useState(false);
  const [chartCode, setChartCode] = useState('');
  const [chartName, setChartName] = useState('');
  const [chartType, setChartType] = useState<ChartAccountType>('despesa');
  const [chartGroup, setChartGroup] = useState('Operacional');
  const [savingChart, setSavingChart] = useState(false);
  const [deleteChartTarget, setDeleteChartTarget] = useState<ChartAccountRecord | null>(null);

  const [ccModalOpen, setCcModalOpen] = useState(false);
  const [ccCode, setCcCode] = useState('');
  const [ccName, setCcName] = useState('');
  const [ccType, setCcType] = useState<CostCenterType>('evento_festa');
  const [ccEventDate, setCcEventDate] = useState('');
  const [ccNotes, setCcNotes] = useState('');
  const [savingCc, setSavingCc] = useState(false);
  const [deleteCcTarget, setDeleteCcTarget] = useState<CostCenterRecord | null>(null);

  const handleSaveChart = async (e: FormEvent) => {
    e.preventDefault();
    setSavingChart(true);
    try {
      await apiFetch('/api/v1/finance/chart-accounts', {
        method: 'POST',
        body: JSON.stringify({
          code: chartCode.trim(),
          name: chartName.trim(),
          type: chartType,
          parentGroup: chartGroup.trim() || 'Operacional',
          active: true,
        }),
      });
      showToast({ title: 'Categoria adicionada ao plano de contas.', tone: 'success' });
      setChartModalOpen(false);
      setChartCode('');
      setChartName('');
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao criar categoria.',
        tone: 'error',
      });
    } finally {
      setSavingChart(false);
    }
  };

  const handleDeleteChart = async () => {
    if (!deleteChartTarget) return;
    try {
      await apiFetch(`/api/v1/finance/chart-accounts/${deleteChartTarget.id}`, {
        method: 'DELETE',
      });
      showToast({ title: 'Categoria removida.', tone: 'success' });
      setDeleteChartTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Não foi possível remover a categoria.',
        tone: 'error',
      });
    }
  };

  const handleSaveCostCenter = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCc(true);
    try {
      await apiFetch('/api/v1/finance/cost-centers', {
        method: 'POST',
        body: JSON.stringify({
          code: ccCode.trim(),
          name: ccName.trim(),
          type: ccType,
          eventDate: ccEventDate,
          notes: ccNotes.trim(),
          active: true,
        }),
      });
      showToast({ title: 'Centro de custo cadastrado.', tone: 'success' });
      setCcModalOpen(false);
      setCcCode('');
      setCcName('');
      setCcEventDate('');
      setCcNotes('');
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao criar centro de custo.',
        tone: 'error',
      });
    } finally {
      setSavingCc(false);
    }
  };

  const handleDeleteCostCenter = async () => {
    if (!deleteCcTarget) return;
    try {
      await apiFetch(`/api/v1/finance/cost-centers/${deleteCcTarget.id}`, {
        method: 'DELETE',
      });
      showToast({ title: 'Centro de custo removido.', tone: 'success' });
      setDeleteCcTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError ? err.message : 'Não foi possível remover o centro de custo.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      <div className="lg:col-span-7">
        <SectionCard
          title="Plano de Contas (Receitas e Despesas)"
          description="Classificação financeira simples e adaptada à rotina do ZiNC Buffet"
          actions={
            canCreate ? (
              <button
                type="button"
                onClick={() => setChartModalOpen(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <Plus className="h-4 w-4" />
                Nova categoria
              </button>
            ) : null
          }
        >
          <div className="space-y-1.5">
            {chartAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs dark:border-slate-800"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {acc.code && (
                      <span className="font-mono font-semibold text-[#64748B] dark:text-slate-400">
                        {acc.code}
                      </span>
                    )}
                    <span className="truncate font-semibold text-[#0B1E38] dark:text-slate-100">
                      {acc.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    {acc.parentGroup}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={CHART_ACCOUNT_TYPE_LABELS[acc.type]}
                    variant={acc.type === 'receita' ? 'success' : 'danger'}
                  />
                  {canDelete && !acc.isSystem && (
                    <button
                      type="button"
                      onClick={() => setDeleteChartTarget(acc)}
                      className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                      title="Remover categoria"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="lg:col-span-5">
        <SectionCard
          title="Centros de Custo"
          description="Separe resultados por evento/festa ou por área administrativa"
          actions={
            canCreate ? (
              <button
                type="button"
                onClick={() => setCcModalOpen(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <Plus className="h-4 w-4" />
                Novo centro
              </button>
            ) : null
          }
        >
          <div className="space-y-2">
            {costCenters.map((cc) => (
              <div
                key={cc.id}
                className="flex items-start justify-between gap-2 rounded-lg border border-[#E2E8F0] px-3 py-2 text-xs dark:border-slate-800"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <FolderTree className="h-3.5 w-3.5 shrink-0 text-[#0099E5]" strokeWidth={1.75} />
                    {cc.code && (
                      <span className="font-mono text-[#64748B] dark:text-slate-400">
                        {cc.code}
                      </span>
                    )}
                    <span className="truncate font-semibold text-[#0B1E38] dark:text-slate-100">
                      {cc.name}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                    {COST_CENTER_TYPE_LABELS[cc.type]}
                    {cc.notes ? ` · ${cc.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge
                    label={cc.type === 'evento_festa' ? 'Evento' : 'Admin'}
                    variant={cc.type === 'evento_festa' ? 'info' : 'neutral'}
                  />
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteCcTarget(cc)}
                      className="rounded p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                      title="Remover centro de custo"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      {/* Modal Nova Categoria */}
      {chartModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                Nova Categoria do Plano de Contas
              </h3>
              <button
                type="button"
                onClick={() => setChartModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveChart} className="space-y-3 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Código (ex.: 2.11)">
                  <input
                    type="text"
                    value={chartCode}
                    onChange={(e) => setChartCode(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Tipo" required>
                  <select
                    value={chartType}
                    onChange={(e) => setChartType(e.target.value as ChartAccountType)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="receita">Receita</option>
                    <option value="despesa">Despesa</option>
                  </select>
                </FormField>
              </div>
              <FormField label="Nome da categoria" required>
                <input
                  type="text"
                  required
                  value={chartName}
                  onChange={(e) => setChartName(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Grupo">
                <input
                  type="text"
                  value={chartGroup}
                  onChange={(e) => setChartGroup(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setChartModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingChart}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
                >
                  {savingChart ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Novo Centro de Custo */}
      {ccModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                Novo Centro de Custo
              </h3>
              <button
                type="button"
                onClick={() => setCcModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCostCenter} className="space-y-3 p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Código (ex.: CC-01)">
                  <input
                    type="text"
                    value={ccCode}
                    onChange={(e) => setCcCode(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Classificação" required>
                  <select
                    value={ccType}
                    onChange={(e) => setCcType(e.target.value as CostCenterType)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="evento_festa">Evento / Festa</option>
                    <option value="administrativo">Categoria administrativa</option>
                  </select>
                </FormField>
              </div>
              <FormField label="Nome do centro de custo" required>
                <input
                  type="text"
                  required
                  value={ccName}
                  onChange={(e) => setCcName(e.target.value)}
                  placeholder="Ex.: Casamento Ana & Pedro"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              {ccType === 'evento_festa' && (
                <FormField label="Data do evento (opcional)">
                  <DatePicker value={ccEventDate} onChange={setCcEventDate} />
                </FormField>
              )}
              <FormField label="Observações">
                <input
                  type="text"
                  value={ccNotes}
                  onChange={(e) => setCcNotes(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCcModalOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCc}
                  className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
                >
                  {savingCc ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteChartTarget)}
        title="Excluir categoria financeira?"
        description={deleteChartTarget ? `Deseja remover "${deleteChartTarget.name}"?` : ''}
        confirmLabel="Remover"
        danger
        onCancel={() => setDeleteChartTarget(null)}
        onConfirm={() => {
          void handleDeleteChart();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteCcTarget)}
        title="Excluir centro de custo?"
        description={deleteCcTarget ? `Deseja remover "${deleteCcTarget.name}"?` : ''}
        confirmLabel="Remover"
        danger
        onCancel={() => setDeleteCcTarget(null)}
        onConfirm={() => {
          void handleDeleteCostCenter();
        }}
      />
    </div>
  );
}
