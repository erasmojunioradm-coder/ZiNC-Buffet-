import { useMemo, useState, type FormEvent } from 'react';
import {
  CONSUMPTION_UNITS,
  PURCHASE_UNITS,
  STORAGE_LOCATIONS,
  STORAGE_LOCATION_LABELS,
  SUPPLY_GROUPS,
  SUPPLY_GROUP_LABELS,
  calculateUnitConsumptionCost,
  formatBRL,
  type StorageLocation,
  type SupplyGroup,
} from '@zinc/shared';
import {
  FileSpreadsheet,
  Percent,
  Plus,
  Printer,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { SpreadsheetImportModal } from '../import/SpreadsheetImportModal';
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
import type { SupplyRecord } from './types';

export interface SuppliesPanelProps {
  supplies: SupplyRecord[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void>;
}

export function SuppliesPanel({
  supplies,
  canCreate,
  canEdit,
  canDelete,
  onRefresh,
}: SuppliesPanelProps) {
  const { showToast } = useToast();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<SupplyRecord | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SupplyRecord | null>(null);
  const [saving, setSaving] = useState(false);

  // Form states
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [supplyGroup, setSupplyGroup] = useState<SupplyGroup>('alimento');
  const [categoryLabel, setCategoryLabel] = useState('');
  const [purchaseUnit, setPurchaseUnit] = useState('kg');
  const [consumptionUnit, setConsumptionUnit] = useState('g');
  const [conversionFactor, setConversionFactor] = useState('1000');
  const [yieldPercent, setYieldPercent] = useState('100');
  const [purchaseCostCents, setPurchaseCostCents] = useState(0);
  const [defaultShelfLifeDays, setDefaultShelfLifeDays] = useState('30');
  const [minStockConsumption, setMinStockConsumption] = useState('0');
  const [storageLocation, setStorageLocation] = useState<StorageLocation>('despensa_seca');
  const [supplierName, setSupplierName] = useState('');
  const [barcode, setBarcode] = useState('');
  const [allergenInfo, setAllergenInfo] = useState('');
  const [notes, setNotes] = useState('');
  const [activeFlag, setActiveFlag] = useState(true);

  // Bulk adjust states
  const [bulkPercent, setBulkPercent] = useState('5');
  const [bulkGroup, setBulkGroup] = useState<string>('all');
  const [bulkReason, setBulkReason] = useState('Atualização de custo de fornecedores');
  const [bulkSaving, setBulkSaving] = useState(false);

  // Kitchen labels states
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [labelCopies, setLabelCopies] = useState('1');
  const [labelLotHint, setLabelLotHint] = useState('');

  const liveUnitCost = useMemo(() => {
    const factor = Number(conversionFactor.replace(',', '.')) || 1;
    const yieldVal = Number(yieldPercent.replace(',', '.')) || 100;
    return calculateUnitConsumptionCost(purchaseCostCents, factor, yieldVal);
  }, [purchaseCostCents, conversionFactor, yieldPercent]);

  const openNewModal = () => {
    setEditing(null);
    setCode('');
    setName('');
    setSupplyGroup('alimento');
    setCategoryLabel('');
    setPurchaseUnit('kg');
    setConsumptionUnit('g');
    setConversionFactor('1000');
    setYieldPercent('100');
    setPurchaseCostCents(0);
    setDefaultShelfLifeDays('30');
    setMinStockConsumption('0');
    setStorageLocation('despensa_seca');
    setSupplierName('');
    setBarcode('');
    setAllergenInfo('');
    setNotes('');
    setActiveFlag(true);
    setEditorOpen(true);
  };

  const openEditModal = (item: SupplyRecord) => {
    setEditing(item);
    setCode(item.code);
    setName(item.name);
    setSupplyGroup(item.supplyGroup);
    setCategoryLabel(item.categoryLabel);
    setPurchaseUnit(item.purchaseUnit);
    setConsumptionUnit(item.consumptionUnit);
    setConversionFactor(String(item.conversionFactor));
    setYieldPercent(String(item.yieldPercent));
    setPurchaseCostCents(item.purchaseCostCents);
    setDefaultShelfLifeDays(String(item.defaultShelfLifeDays));
    setMinStockConsumption(String(item.minStockConsumption));
    setStorageLocation(item.storageLocation);
    setSupplierName(item.supplierName);
    setBarcode(item.barcode);
    setAllergenInfo(item.allergenInfo);
    setNotes(item.notes);
    setActiveFlag(item.active);
    setEditorOpen(true);
  };

  const openLabelsModal = (preselectId?: string) => {
    const activeIds = supplies.filter((s) => s.active).map((s) => s.id);
    setSelectedLabelIds(preselectId ? [preselectId] : activeIds.slice(0, 12));
    setLabelCopies('1');
    setLabelLotHint('');
    setLabelsOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        supplyGroup,
        categoryLabel: categoryLabel.trim(),
        purchaseUnit: purchaseUnit.trim(),
        consumptionUnit: consumptionUnit.trim(),
        conversionFactor: Number(conversionFactor.replace(',', '.')) || 1,
        yieldPercent: Number(yieldPercent.replace(',', '.')) || 100,
        purchaseCostCents,
        defaultShelfLifeDays: Math.max(0, Number.parseInt(defaultShelfLifeDays, 10) || 0),
        minStockConsumption: Math.max(0, Number(minStockConsumption.replace(',', '.')) || 0),
        storageLocation,
        supplierName: supplierName.trim(),
        barcode: barcode.trim(),
        allergenInfo: allergenInfo.trim(),
        notes: notes.trim(),
        active: activeFlag,
      };

      if (editing) {
        await apiFetch(`/api/v1/supplies/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({
          title: 'Insumo atualizado e fichas técnicas recalculadas.',
          tone: 'success',
        });
      } else {
        await apiFetch('/api/v1/supplies', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({
          title: 'Insumo cadastrado com sucesso.',
          tone: 'success',
        });
      }
      setEditorOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar insumo.',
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
      const res = await apiFetch<{
        updatedCount: number;
        updatedRecipeCount: number;
        updatedPackageCount: number;
      }>('/api/v1/supplies/bulk-adjust', {
        method: 'POST',
        body: JSON.stringify({
          percent,
          ...(bulkGroup !== 'all' ? { supplyGroup: bulkGroup } : {}),
          reason: bulkReason.trim() || 'Reajuste de insumos',
        }),
      });
      setBulkOpen(false);
      await onRefresh();
      showToast({
        title: `${res.updatedCount} insumo(s) reajustado(s)`,
        description: `${res.updatedRecipeCount} ficha(s) técnica(s) e ${res.updatedPackageCount} pacote(s) recalculados automaticamente.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro no reajuste em massa.',
        tone: 'error',
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/supplies/${deleteTarget.id}`, { method: 'DELETE' });
      showToast({ title: `Insumo "${deleteTarget.name}" inativado.`, tone: 'success' });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Não foi possível inativar o insumo.',
        tone: 'error',
      });
    }
  };

  const columns: DataTableColumn<SupplyRecord>[] = [
    {
      key: 'name',
      header: 'Insumo / Código',
      sortable: true,
      sortValue: (r) => r.name,
      csvValue: (r) => `${r.code} - ${r.name}`,
      render: (r) => (
        <div className="min-w-[200px]">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {r.code} · {SUPPLY_GROUP_LABELS[r.supplyGroup]}
            {r.categoryLabel ? ` · ${r.categoryLabel}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'units',
      header: 'Conversão & Perda',
      sortable: true,
      sortValue: (r) => r.yieldPercent,
      csvValue: (r) =>
        `1 ${r.purchaseUnit} = ${r.conversionFactor} ${r.consumptionUnit} (${r.yieldPercent}% aprov.)`,
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
            1 {r.purchaseUnit} = {r.conversionFactor} {r.consumptionUnit}
          </p>
          <p className="text-slate-500 dark:text-slate-400 tabular-nums">
            Aprov. {r.yieldPercent}% · Perda {r.lossPercent}%
          </p>
        </div>
      ),
    },
    {
      key: 'cost',
      header: 'Custo Compra / Consumo',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.purchaseCostCents,
      csvValue: (r) => formatBRL(r.purchaseCostCents),
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            {formatBRL(r.purchaseCostCents)} / {r.purchaseUnit}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Líq.: {formatBRL(Math.round(r.netConsumptionUnitCostCents))} / {r.consumptionUnit}
          </p>
        </div>
      ),
    },
    {
      key: 'storage',
      header: 'Local & Validade',
      sortable: true,
      sortValue: (r) => r.defaultShelfLifeDays,
      csvValue: (r) => `${STORAGE_LOCATION_LABELS[r.storageLocation]} (${r.defaultShelfLifeDays}d)`,
      render: (r) => (
        <div className="text-xs">
          <p className="text-slate-800 dark:text-slate-200">
            {STORAGE_LOCATION_LABELS[r.storageLocation]}
          </p>
          <p className="text-slate-500 dark:text-slate-400 tabular-nums">
            Validade padrão: {r.defaultShelfLifeDays} dia(s)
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
          <button
            type="button"
            onClick={() => openLabelsModal(r.id)}
            title="Imprimir etiqueta de cozinha"
            className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            Etiqueta
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => openEditModal(r)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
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

  const labelsToPrint = useMemo(() => {
    const copies = Math.max(1, Math.min(20, Number.parseInt(labelCopies, 10) || 1));
    const chosen = supplies.filter((s) => selectedLabelIds.includes(s.id));
    return chosen.flatMap((sup) =>
      Array.from({ length: copies }, (_, idx) => ({
        key: `${sup.id}-${idx}`,
        sup,
      })),
    );
  }, [supplies, selectedLabelIds, labelCopies]);

  return (
    <div className="space-y-4">
      <SectionCard
        title="Insumos, ingredientes e materiais do ZiNC Buffet"
        description="Defina unidade de compra, unidade de consumo, fator de conversão, perda e validade padrão. Ao atualizar o custo de um insumo, todas as fichas técnicas vinculadas são recalculadas."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openLabelsModal()}
              disabled={supplies.length === 0}
              className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Tag className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
              <span>Etiquetas de cozinha</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                disabled={supplies.length === 0}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Percent className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span>Reajustar preços (%)</span>
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                <span>Importar CSV / Excel</span>
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={openNewModal}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Novo insumo</span>
              </button>
            )}
          </div>
        }
      >
        <DataTable
          rows={supplies}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Buscar por nome, código ou fornecedor..."
          searchPredicate={(r, q) =>
            r.name.toLowerCase().includes(q) ||
            r.code.toLowerCase().includes(q) ||
            r.supplierName.toLowerCase().includes(q) ||
            r.categoryLabel.toLowerCase().includes(q)
          }
          filterLabel="Grupo"
          filterOptions={SUPPLY_GROUPS.map((g) => ({
            value: g,
            label: SUPPLY_GROUP_LABELS[g],
          }))}
          filterPredicate={(r, val) => r.supplyGroup === val}
          csvFilename="insumos-zinc-buffet.csv"
          emptyTitle="Nenhum insumo cadastrado"
          emptyDescription="Cadastre alimentos, bebidas, descartáveis, higiene e embalagens ou importe sua planilha CSV/Excel."
          emptyActionLabel={canCreate ? 'Cadastrar primeiro insumo' : undefined}
          onEmptyAction={canCreate ? openNewModal : undefined}
        />
      </SectionCard>

      {/* Modal de Cadastro / Edição */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Editar insumo' : 'Novo insumo'}
        >
          <form
            onSubmit={handleSave}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {editing ? `Editar Insumo (${editing.code})` : 'Novo Insumo ou Ingrediente'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Conversão automática entre unidade de compra e consumo com fator de perda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Fechar"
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
                      placeholder="Auto (INS-...)"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-6">
                  <FormField label="Nome do insumo" required>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: Filé mignon limpo"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="Grupo" required>
                    <select
                      value={supplyGroup}
                      onChange={(e) => setSupplyGroup(e.target.value as SupplyGroup)}
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {SUPPLY_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {SUPPLY_GROUP_LABELS[g]}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
                <FormField label="Unidade de compra" required>
                  <select
                    value={purchaseUnit}
                    onChange={(e) => setPurchaseUnit(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {PURCHASE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Unidade de consumo" required>
                  <select
                    value={consumptionUnit}
                    onChange={(e) => setConsumptionUnit(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {CONSUMPTION_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField
                  label="Fator de conversão"
                  hint={`Qtd em ${consumptionUnit} por 1 ${purchaseUnit}`}
                  required
                >
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={conversionFactor}
                    onChange={(e) => setConversionFactor(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Aproveitamento (%)" hint="100% = sem perda" required>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={yieldPercent}
                    onChange={(e) => setYieldPercent(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <FormField label={`Custo por ${purchaseUnit} (R$)`} required>
                  <MoneyInput
                    valueCents={purchaseCostCents}
                    onChangeCents={setPurchaseCostCents}
                  />
                </FormField>
                <FormField label="Local de armazenamento">
                  <select
                    value={storageLocation}
                    onChange={(e) => setStorageLocation(e.target.value as StorageLocation)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {STORAGE_LOCATIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {STORAGE_LOCATION_LABELS[loc]}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Validade padrão (dias)">
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    value={defaultShelfLifeDays}
                    onChange={(e) => setDefaultShelfLifeDays(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              {/* Prévia do cálculo automático */}
              <div className="grid grid-cols-1 gap-3 rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/6 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-3">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Custo bruto por {consumptionUnit}</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(Math.round(liveUnitCost.grossCostPerConsumptionUnitCents))}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">
                    Custo líquido (com perda de {liveUnitCost.lossPercent}%)
                  </span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0099E5] dark:text-[#00D2FF]">
                    {formatBRL(Math.round(liveUnitCost.netCostPerConsumptionUnitCents))} / {consumptionUnit}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Equivalência</span>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    1 {purchaseUnit} = {conversionFactor || 1} {consumptionUnit}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <FormField label="Subcategoria">
                  <input
                    type="text"
                    value={categoryLabel}
                    onChange={(e) => setCategoryLabel(e.target.value)}
                    placeholder="Ex.: Carnes, Laticínios"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Fornecedor de referência">
                  <input
                    type="text"
                    value={supplierName}
                    onChange={(e) => setSupplierName(e.target.value)}
                    placeholder="Nome do fornecedor"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label={`Estoque mínimo (${consumptionUnit})`}>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={minStockConsumption}
                    onChange={(e) => setMinStockConsumption(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <FormField label="Alérgenos (para etiqueta e ficha técnica)">
                  <input
                    type="text"
                    value={allergenInfo}
                    onChange={(e) => setAllergenInfo(e.target.value)}
                    placeholder="Ex.: Contém lactose, glúten, oleaginosas"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Código de barras (EAN)">
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Opcional"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <FormField label="Observações operacionais">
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
                <span>Insumo ativo para novas fichas técnicas e compras</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
              >
                {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Cadastrar insumo'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal de Reajuste em Massa */}
      {bulkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Reajustar custos de insumos em massa"
        >
          <form
            onSubmit={handleBulkAdjust}
            className="w-full max-w-lg rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl space-y-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                Reajuste em massa nos custos dos insumos
              </h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Todas as fichas técnicas e pacotes ligados aos insumos atualizados serão recalculados automaticamente.
            </p>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormField label="Percentual (%)" hint="Ex.: 8 ou -5" required>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={bulkPercent}
                  onChange={(e) => setBulkPercent(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Filtrar por grupo">
                <select
                  value={bulkGroup}
                  onChange={(e) => setBulkGroup(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="all">Todos os insumos ativos</option>
                  {SUPPLY_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {SUPPLY_GROUP_LABELS[g]}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
            <FormField label="Motivo do reajuste (registrado em auditoria)">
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

      {/* Modal de Etiquetas de Cozinha */}
      {labelsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Etiquetas de identificação para cozinha"
        >
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800 print:hidden">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  Etiquetas para identificação de insumos na cozinha
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Selecione os insumos, ajuste a quantidade de cópias e clique em Imprimir etiquetas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLabelsOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3.5 rounded-[10px] border border-[#E2E8F0] bg-[#F4F7FA] p-4 dark:border-slate-800 dark:bg-slate-950/50 sm:grid-cols-3 print:hidden">
                <FormField label="Cópias por insumo">
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={labelCopies}
                    onChange={(e) => setLabelCopies(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Responsável / Turno (opcional)">
                  <input
                    type="text"
                    value={labelLotHint}
                    onChange={(e) => setLabelLotHint(e.target.value)}
                    placeholder="Ex.: Cozinha Central — Manhã"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </FormField>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedLabelIds(supplies.map((s) => s.id))}
                    className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Marcar todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedLabelIds([])}
                    className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="max-h-36 overflow-y-auto rounded-[10px] border border-[#E2E8F0] p-3 dark:border-slate-800 print:hidden">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {supplies.map((sup) => {
                    const checked = selectedLabelIds.includes(sup.id);
                    return (
                      <label
                        key={sup.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs text-slate-800 hover:bg-[#F4F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedLabelIds((prev) =>
                              prev.includes(sup.id)
                                ? prev.filter((x) => x !== sup.id)
                                : [...prev, sup.id],
                            )
                          }
                          className="rounded accent-[#0099E5]"
                        />
                        <span className="truncate font-medium">
                          {sup.code} · {sup.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {labelsToPrint.map(({ key, sup }) => (
                  <div
                    key={key}
                    className="rounded-[10px] border border-slate-400 bg-white p-3.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-1.5 dark:border-slate-800">
                      <span className="font-bold tracking-wide text-[#0099E5] dark:text-[#00D2FF]">
                        ZiNC BUFFET · COZINHA
                      </span>
                      <span className="font-mono font-semibold tabular-nums">{sup.code}</span>
                    </div>
                    <p className="mt-2 text-sm font-bold leading-snug">{sup.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      Local: {STORAGE_LOCATION_LABELS[sup.storageLocation]} · Validade padrão:{' '}
                      {sup.defaultShelfLifeDays} dia(s)
                    </p>
                    <div className="mt-2.5 space-y-1 text-[11px]">
                      <p>Abertura / Manipulação: _____/_____/________</p>
                      <p>Validade após aberto: _____/_____/________</p>
                      <p>
                        Responsável: {labelLotHint || '____________________________'}
                      </p>
                    </div>
                    {sup.allergenInfo && (
                      <p className="mt-2 rounded bg-[#F59E0B]/15 px-2 py-1 text-[11px] font-semibold text-[#92400E] dark:bg-amber-950/50 dark:text-amber-200">
                        Alérgenos: {sup.allergenInfo}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800 print:hidden">
              <span className="text-xs text-slate-500 tabular-nums">
                {labelsToPrint.length} etiqueta(s) pronta(s) para impressão
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setLabelsOpen(false)}
                  className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Fechar
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={labelsToPrint.length === 0}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0099E5] px-5 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>Imprimir etiquetas</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <SpreadsheetImportModal
        open={importOpen}
        kind="supplies"
        onClose={() => setImportOpen(false)}
        onImported={() => {
          void onRefresh();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Inativar insumo?"
        description={
          deleteTarget
            ? `Tem certeza de que deseja inativar "${deleteTarget.name}" (${deleteTarget.code})? Caso esteja vinculado a alguma ficha técnica ativa, remova-o primeiro.`
            : ''
        }
        confirmLabel="Inativar insumo"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
