import { useState, type FormEvent } from 'react';
import {
  EXTRA_SERVICE_CATEGORIES,
  EXTRA_SERVICE_CATEGORY_LABELS,
  EXTRA_SERVICE_PRICING_MODES,
  EXTRA_SERVICE_PRICING_MODE_LABELS,
  formatBRL,
  type ExtraServiceCategory,
  type ExtraServicePricingMode,
} from '@zinc/shared';
import { Percent, Plus, Trash2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  ConfirmDialog,
  DataTable,
  FormField,
  MoneyInput,
  SectionCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import type { ExtraServiceRecord } from './types';

export interface ExtraServicesPanelProps {
  extraServices: ExtraServiceRecord[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void>;
}

export function ExtraServicesPanel({
  extraServices,
  canCreate,
  canEdit,
  canDelete,
  onRefresh,
}: ExtraServicesPanelProps) {
  const { showToast } = useToast();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<ExtraServiceRecord | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExtraServiceRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ExtraServiceCategory>('bartender');
  const [pricingMode, setPricingMode] = useState<ExtraServicePricingMode>('por_hora');
  const [salePriceCents, setSalePriceCents] = useState(0);
  const [estimatedCostCents, setEstimatedCostCents] = useState(0);
  const [minQuantity, setMinQuantity] = useState('1');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [activeFlag, setActiveFlag] = useState(true);

  const [bulkPercent, setBulkPercent] = useState('5');
  const [bulkReason, setBulkReason] = useState('Reajuste anual de serviços extras');
  const [bulkSaving, setBulkSaving] = useState(false);

  const openNewModal = () => {
    setEditing(null);
    setCode('');
    setName('');
    setCategory('bartender');
    setPricingMode('por_hora');
    setSalePriceCents(0);
    setEstimatedCostCents(0);
    setMinQuantity('1');
    setDescription('');
    setNotes('');
    setActiveFlag(true);
    setEditorOpen(true);
  };

  const openEditModal = (srv: ExtraServiceRecord) => {
    setEditing(srv);
    setCode(srv.code);
    setName(srv.name);
    setCategory(srv.category);
    setPricingMode(srv.pricingMode);
    setSalePriceCents(srv.salePriceCents);
    setEstimatedCostCents(srv.estimatedCostCents);
    setMinQuantity(String(srv.minQuantity));
    setDescription(srv.description);
    setNotes(srv.notes);
    setActiveFlag(srv.active);
    setEditorOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        category,
        pricingMode,
        salePriceCents,
        estimatedCostCents,
        minQuantity: Math.max(1, Number.parseInt(minQuantity, 10) || 1),
        description: description.trim(),
        notes: notes.trim(),
        active: activeFlag,
      };
      if (editing) {
        await apiFetch(`/api/v1/extra-services/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Serviço extra atualizado.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/extra-services', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Serviço extra cadastrado.', tone: 'success' });
      }
      setEditorOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar serviço extra.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBulkAdjust = async (e: FormEvent) => {
    e.preventDefault();
    const percent = Number(bulkPercent.replace(',', '.'));
    if (!Number.isFinite(percent) || percent === 0) {
      showToast({ title: 'Informe um percentual diferente de zero.', tone: 'warning' });
      return;
    }
    setBulkSaving(true);
    try {
      const res = await apiFetch<{ updatedCount: number }>('/api/v1/extra-services/bulk-adjust', {
        method: 'POST',
        body: JSON.stringify({
          percent,
          reason: bulkReason.trim() || 'Reajuste de serviços extras',
        }),
      });
      setBulkOpen(false);
      await onRefresh();
      showToast({
        title: `${res.updatedCount} serviço(s) extra(s) reajustado(s).`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao reajustar serviços.',
        tone: 'error',
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/extra-services/${deleteTarget.id}`, { method: 'DELETE' });
      showToast({ title: `Serviço "${deleteTarget.name}" inativado.`, tone: 'success' });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao inativar serviço.',
        tone: 'error',
      });
    }
  };

  const liveMarginCents = salePriceCents - estimatedCostCents;
  const liveMarginPct =
    salePriceCents > 0 ? Math.round((liveMarginCents / salePriceCents) * 10000) / 100 : 0;

  const columns: DataTableColumn<ExtraServiceRecord>[] = [
    {
      key: 'name',
      header: 'Serviço Extra',
      sortable: true,
      sortValue: (r) => r.name,
      csvValue: (r) => `${r.code} - ${r.name}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {r.code} · {EXTRA_SERVICE_CATEGORY_LABELS[r.category]}
          </p>
        </div>
      ),
    },
    {
      key: 'pricing',
      header: 'Cobrança & Mínimo',
      sortable: true,
      sortValue: (r) => r.pricingMode,
      csvValue: (r) => `${EXTRA_SERVICE_PRICING_MODE_LABELS[r.pricingMode]} (mín. ${r.minQuantity})`,
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {EXTRA_SERVICE_PRICING_MODE_LABELS[r.pricingMode]}
          </p>
          <p className="text-slate-500 dark:text-slate-400 tabular-nums">
            Quantidade mínima: {r.minQuantity}
          </p>
        </div>
      ),
    },
    {
      key: 'values',
      header: 'Preço / Custo / Margem',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.salePriceCents,
      csvValue: (r) => formatBRL(r.salePriceCents),
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            Venda: {formatBRL(r.salePriceCents)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Custo: {formatBRL(r.estimatedCostCents)} · Margem: {r.marginPercent}%
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      align: 'center',
      sortable: true,
      sortValue: (r) => (r.active ? 1 : 0),
      csvValue: (r) => (r.active ? 'Ativo' : 'Inativo'),
      render: (r) => (
        <StatusBadge
          label={r.active ? 'Ativo' : 'Inativo'}
          variant={r.active ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Ações',
      align: 'right',
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5">
          {canEdit && (
            <button
              type="button"
              onClick={() => openEditModal(r)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Editar
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(r)}
              aria-label={`Inativar ${r.name}`}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/50 dark:hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <SectionCard
        title="Catálogo de serviços extras para eventos"
        description="Decoração terceirizada, DJ, som e iluminação, Espaço Kids, bartender, garçons extras, copeiros, churrasqueiro, recreadores e fotógrafo."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                disabled={extraServices.length === 0}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Percent className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span>Reajustar preços (%)</span>
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={openNewModal}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Novo serviço extra</span>
              </button>
            )}
          </div>
        }
      >
        <DataTable
          rows={extraServices}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Buscar serviço extra..."
          searchPredicate={(r, q) =>
            r.name.toLowerCase().includes(q) ||
            r.code.toLowerCase().includes(q) ||
            EXTRA_SERVICE_CATEGORY_LABELS[r.category].toLowerCase().includes(q)
          }
          csvFilename="servicos-extras-zinc-buffet.csv"
          emptyTitle="Nenhum serviço extra cadastrado"
          emptyDescription="Cadastre adicionais contratáveis em propostas e festas do ZiNC Buffet."
          emptyActionLabel={canCreate ? 'Cadastrar serviço extra' : undefined}
          onEmptyAction={canCreate ? openNewModal : undefined}
        />
      </SectionCard>

      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Editar serviço extra' : 'Novo serviço extra'}
        >
          <form
            onSubmit={handleSave}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                {editing ? `Editar Serviço (${editing.code})` : 'Novo Serviço Extra de Evento'}
              </h3>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <FormField label="Código (opcional)">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Auto (SRV-...)"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-9">
                  <FormField label="Nome do serviço" required>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: Bar de Drinks com Bartender (5 horas)"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <FormField label="Categoria" required>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExtraServiceCategory)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {EXTRA_SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {EXTRA_SERVICE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Modo de cobrança" required>
                  <select
                    value={pricingMode}
                    onChange={(e) => setPricingMode(e.target.value as ExtraServicePricingMode)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {EXTRA_SERVICE_PRICING_MODES.map((m) => (
                      <option key={m} value={m}>
                        {EXTRA_SERVICE_PRICING_MODE_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Quantidade mínima">
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    value={minQuantity}
                    onChange={(e) => setMinQuantity(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <FormField label="Preço de venda (R$)" required>
                  <MoneyInput valueCents={salePriceCents} onChangeCents={setSalePriceCents} />
                </FormField>
                <FormField label="Custo operacional estimado (R$)">
                  <MoneyInput
                    valueCents={estimatedCostCents}
                    onChangeCents={setEstimatedCostCents}
                  />
                </FormField>
              </div>

              <div className="rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/6 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                <span className="text-slate-600 dark:text-slate-300">Margem estimada: </span>
                <strong className="tabular-nums text-[#0099E5] dark:text-[#00D2FF]">
                  {formatBRL(liveMarginCents)} ({liveMarginPct}%)
                </strong>
              </div>

              <FormField label="Descrição comercial para propostas">
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <FormField label="Observações internas">
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>

              <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={activeFlag}
                  onChange={(e) => setActiveFlag(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0099E5]"
                />
                <span>Serviço extra ativo no catálogo</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
              >
                {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar serviço'}
              </button>
            </div>
          </form>
        </div>
      )}

      {bulkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Reajustar preços de serviços extras"
        >
          <form
            onSubmit={handleBulkAdjust}
            className="w-full max-w-md rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl space-y-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                Reajuste em massa nos serviços extras
              </h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <FormField label="Percentual (%)" hint="Ex.: 10 ou -5" required>
              <input
                type="text"
                inputMode="decimal"
                required
                value={bulkPercent}
                onChange={(e) => setBulkPercent(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Motivo">
              <input
                type="text"
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={bulkSaving}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8]"
              >
                {bulkSaving ? 'Aplicando...' : 'Aplicar reajuste'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Inativar serviço extra?"
        description={
          deleteTarget
            ? `Confirma inativar "${deleteTarget.name}" (${deleteTarget.code}) do catálogo?`
            : ''
        }
        confirmLabel="Inativar"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
