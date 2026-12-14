import { useMemo, useState, type FormEvent } from 'react';
import {
  MENU_CATEGORIES,
  MENU_CATEGORY_LABELS,
  SERVICE_FORMATS,
  calculateLossPercent,
  calculateRecipeTotals,
  formatBRL,
  type MenuCategory,
} from '@zinc/shared';
import {
  Copy,
  FileSpreadsheet,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { SpreadsheetImportModal } from '../import/SpreadsheetImportModal';
import {
  ConfirmDialog,
  DataTable,
  FormField,
  SectionCard,
  StatusBadge,
  useToast,
  type DataTableColumn,
} from '../ui';
import type { RecipeRecord, SupplyRecord } from './types';

export interface RecipesPanelProps {
  recipes: RecipeRecord[];
  supplies: SupplyRecord[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void>;
}

interface IngredientFormRow {
  supplyItemId: string;
  grossQuantity: string;
  netQuantity: string;
  unit: string;
  notes: string;
}

export function RecipesPanel({
  recipes,
  supplies,
  canCreate,
  canEdit,
  canDelete,
  onRefresh,
}: RecipesPanelProps) {
  const { showToast } = useToast();

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<RecipeRecord | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RecipeRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MenuCategory>('pratos_principais');
  const [serviceFormat, setServiceFormat] = useState<string>('Almoço ou Jantar');
  const [prepSummary, setPrepSummary] = useState('');
  const [yieldPortions, setYieldPortions] = useState('20');
  const [yieldUnit, setYieldUnit] = useState('porções');
  const [adultAvgConsumption, setAdultAvgConsumption] = useState('1');
  const [childAvgConsumption, setChildAvgConsumption] = useState('0.5');
  const [cakeMass, setCakeMass] = useState('');
  const [cakeFilling, setCakeFilling] = useState('');
  const [notes, setNotes] = useState('');
  const [activeFlag, setActiveFlag] = useState(true);
  const [ingredients, setIngredients] = useState<IngredientFormRow[]>([]);

  const supplyMap = useMemo(() => new Map(supplies.map((s) => [s.id, s])), [supplies]);

  const activeSupplies = useMemo(() => supplies.filter((s) => s.active), [supplies]);

  const visibleRecipes = useMemo(
    () =>
      categoryFilter === 'all'
        ? recipes
        : recipes.filter((r) => r.category === categoryFilter),
    [recipes, categoryFilter],
  );

  const liveTotals = useMemo(() => {
    const parsedYield = Number(yieldPortions.replace(',', '.')) || 1;
    const parsedAdult = Number(adultAvgConsumption.replace(',', '.')) || 0;
    const parsedChild = Number(childAvgConsumption.replace(',', '.')) || 0;
    return calculateRecipeTotals({
      yieldPortions: parsedYield,
      adultAvgConsumption: parsedAdult,
      childAvgConsumption: parsedChild,
      ingredients: ingredients.map((row) => {
        const sup = supplyMap.get(row.supplyItemId);
        return {
          grossQuantity: Number(row.grossQuantity.replace(',', '.')) || 0,
          netQuantity: Number(row.netQuantity.replace(',', '.')) || 0,
          purchaseCostCents: sup?.purchaseCostCents ?? 0,
          conversionFactor: sup?.conversionFactor ?? 1,
        };
      }),
    });
  }, [ingredients, supplyMap, yieldPortions, adultAvgConsumption, childAvgConsumption]);

  const openNewModal = () => {
    const defaultSup = activeSupplies[0];
    setEditing(null);
    setCode('');
    setName('');
    setCategory('pratos_principais');
    setServiceFormat('Almoço ou Jantar');
    setPrepSummary('');
    setYieldPortions('20');
    setYieldUnit('porções');
    setAdultAvgConsumption('1');
    setChildAvgConsumption('0.5');
    setCakeMass('');
    setCakeFilling('');
    setNotes('');
    setActiveFlag(true);
    setIngredients(
      defaultSup
        ? [
            {
              supplyItemId: defaultSup.id,
              grossQuantity: '1',
              netQuantity: String(Math.round(defaultSup.yieldPercent) / 100),
              unit: defaultSup.consumptionUnit,
              notes: '',
            },
          ]
        : [],
    );
    setEditorOpen(true);
  };

  const openEditModal = (rec: RecipeRecord) => {
    setEditing(rec);
    setCode(rec.code);
    setName(rec.name);
    setCategory(rec.category);
    setServiceFormat(rec.serviceFormat || 'Almoço ou Jantar');
    setPrepSummary(rec.prepSummary);
    setYieldPortions(String(rec.yieldPortions));
    setYieldUnit(rec.yieldUnit || 'porções');
    setAdultAvgConsumption(String(rec.adultAvgConsumption));
    setChildAvgConsumption(String(rec.childAvgConsumption));
    setCakeMass(rec.cakeMass);
    setCakeFilling(rec.cakeFilling);
    setNotes(rec.notes);
    setActiveFlag(rec.active);
    setIngredients(
      rec.ingredients.map((ing) => ({
        supplyItemId: ing.supplyItemId,
        grossQuantity: String(ing.grossQuantity),
        netQuantity: String(ing.netQuantity),
        unit: ing.unit,
        notes: ing.notes,
      })),
    );
    setEditorOpen(true);
  };

  const handleAddIngredient = () => {
    const sup = activeSupplies[0];
    if (!sup) {
      showToast({
        title: 'Cadastre pelo menos 1 insumo ativo antes de montar a ficha técnica.',
        tone: 'warning',
      });
      return;
    }
    setIngredients((prev) => [
      ...prev,
      {
        supplyItemId: sup.id,
        grossQuantity: '1',
        netQuantity: String(Math.round(sup.yieldPercent) / 100),
        unit: sup.consumptionUnit,
        notes: '',
      },
    ]);
  };

  const handleChangeSupply = (idx: number, nextSupplyId: string) => {
    const sup = supplyMap.get(nextSupplyId);
    setIngredients((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const gross = Number(row.grossQuantity.replace(',', '.')) || 0;
        const autoNet = sup
          ? Math.round(gross * (sup.yieldPercent / 100) * 1000) / 1000
          : gross;
        return {
          ...row,
          supplyItemId: nextSupplyId,
          unit: sup?.consumptionUnit ?? row.unit,
          netQuantity: String(autoNet),
        };
      }),
    );
  };

  const handleChangeGross = (idx: number, rawGross: string) => {
    setIngredients((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const sup = supplyMap.get(row.supplyItemId);
        const gross = Number(rawGross.replace(',', '.'));
        if (!Number.isFinite(gross) || gross < 0) {
          return { ...row, grossQuantity: rawGross };
        }
        const autoNet = sup
          ? Math.round(gross * (sup.yieldPercent / 100) * 1000) / 1000
          : gross;
        return {
          ...row,
          grossQuantity: rawGross,
          netQuantity: String(autoNet),
        };
      }),
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (ingredients.length === 0) {
      showToast({
        title: 'Adicione ao menos 1 insumo na ficha técnica.',
        tone: 'warning',
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        category,
        serviceFormat: serviceFormat.trim(),
        prepSummary: prepSummary.trim(),
        yieldPortions: Number(yieldPortions.replace(',', '.')) || 1,
        yieldUnit: yieldUnit.trim() || 'porções',
        adultAvgConsumption: Number(adultAvgConsumption.replace(',', '.')) || 0,
        childAvgConsumption: Number(childAvgConsumption.replace(',', '.')) || 0,
        cakeMass: cakeMass.trim(),
        cakeFilling: cakeFilling.trim(),
        notes: notes.trim(),
        active: activeFlag,
        ingredients: ingredients.map((row) => ({
          supplyItemId: row.supplyItemId,
          grossQuantity: Number(row.grossQuantity.replace(',', '.')) || 0,
          netQuantity: Number(row.netQuantity.replace(',', '.')) || 0,
          unit: row.unit.trim() || 'g',
          notes: row.notes.trim(),
        })),
      };

      if (editing) {
        await apiFetch(`/api/v1/recipes/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Ficha técnica atualizada com recálculo de pacotes.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/recipes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Ficha técnica criada com sucesso.', tone: 'success' });
      }
      setEditorOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar ficha técnica.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (rec: RecipeRecord) => {
    try {
      await apiFetch(`/api/v1/recipes/${rec.id}/duplicate`, { method: 'POST' });
      showToast({ title: `Ficha "${rec.name}" duplicada com sucesso.`, tone: 'success' });
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Não foi possível duplicar a ficha.',
        tone: 'error',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/recipes/${deleteTarget.id}`, { method: 'DELETE' });
      showToast({ title: `Ficha "${deleteTarget.name}" inativada.`, tone: 'success' });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao inativar ficha técnica.',
        tone: 'error',
      });
    }
  };

  const columns: DataTableColumn<RecipeRecord>[] = [
    {
      key: 'name',
      header: 'Prato / Bebida / Bolo',
      sortable: true,
      sortValue: (r) => r.name,
      csvValue: (r) => `${r.code} - ${r.name}`,
      render: (r) => (
        <div className="min-w-[220px]">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {r.code} · {MENU_CATEGORY_LABELS[r.category]} · {r.serviceFormat}
          </p>
          {(r.cakeMass || r.cakeFilling) && (
            <p className="mt-0.5 text-xs text-[#0099E5] dark:text-[#00D2FF]">
              Massa: {r.cakeMass || '-'} · Recheio: {r.cakeFilling || '-'}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'yield',
      header: 'Rendimento & Consumo Médio',
      sortable: true,
      sortValue: (r) => r.yieldPortions,
      csvValue: (r) =>
        `${r.yieldPortions} ${r.yieldUnit} (Ad: ${r.adultAvgConsumption} / Cr: ${r.childAvgConsumption})`,
      render: (r) => (
        <div className="text-xs tabular-nums">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            Rende {r.yieldPortions} {r.yieldUnit} ({r.ingredients.length} insumo(s))
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Adulto: {r.adultAvgConsumption} · Criança: {r.childAvgConsumption} · Perda:{' '}
            {r.avgLossPercent}%
          </p>
        </div>
      ),
    },
    {
      key: 'costs',
      header: 'Custos Calculados',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.costPerAdultCents,
      csvValue: (r) => formatBRL(r.totalCostCents),
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            Total: {formatBRL(r.totalCostCents)} · Porção: {formatBRL(r.costPerPortionCents)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Adulto: {formatBRL(r.costPerAdultCents)} · Criança: {formatBRL(r.costPerChildCents)}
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
      csvValue: (r) => (r.active ? 'Ativa' : 'Inativa'),
      render: (r) => (
        <StatusBadge
          label={r.active ? 'Ativa' : 'Inativa'}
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
          {canCreate && (
            <button
              type="button"
              onClick={() => void handleDuplicate(r)}
              title="Duplicar ficha técnica"
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-medium text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Duplicar</span>
            </button>
          )}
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

  return (
    <div className="space-y-4">
      <SectionCard
        title="Fichas técnicas de pratos, bebidas, bolos e doces"
        description="Vincule insumos com quantidade bruta e líquida, rendimento por porção e consumo médio de adulto e criança. Os custos são recalculados automaticamente."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar fichas por categoria de cardápio"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-medium text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="all">Todas as categorias ({recipes.length})</option>
              {MENU_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {MENU_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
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
                <span>Nova ficha técnica</span>
              </button>
            )}
          </div>
        }
      >
        <DataTable
          rows={visibleRecipes}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Buscar por prato, código, massa, recheio ou ingrediente..."
          searchPredicate={(r, q) =>
            r.name.toLowerCase().includes(q) ||
            r.code.toLowerCase().includes(q) ||
            r.cakeMass.toLowerCase().includes(q) ||
            r.cakeFilling.toLowerCase().includes(q) ||
            r.ingredients.some((i) => i.supplyName.toLowerCase().includes(q))
          }
          csvFilename="fichas-tecnicas-zinc-buffet.csv"
          emptyTitle="Nenhuma ficha técnica cadastrada"
          emptyDescription="Crie as fichas técnicas de entradas, salgados, pratos principais, bolos, doces e bebidas para formar os pacotes do ZiNC Buffet."
          emptyActionLabel={canCreate ? 'Criar primeira ficha técnica' : undefined}
          onEmptyAction={canCreate ? openNewModal : undefined}
        />
      </SectionCard>

      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Editar ficha técnica' : 'Nova ficha técnica'}
        >
          <form
            onSubmit={handleSave}
            className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {editing ? `Editar Ficha Técnica (${editing.code})` : 'Nova Ficha Técnica de Cardápio'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cálculo automático de custo total, por porção, por adulto e por criança com perda real.
                </p>
              </div>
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
                <div className="sm:col-span-2">
                  <FormField label="Código">
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Auto"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-4">
                  <FormField label="Nome do prato / receita" required>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: Risoto de Parmesão com Filé"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="Categoria do cardápio" required>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as MenuCategory)}
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {MENU_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {MENU_CATEGORY_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="Formato de serviço">
                    <select
                      value={serviceFormat}
                      onChange={(e) => setServiceFormat(e.target.value)}
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {SERVICE_FORMATS.map((fmt) => (
                        <option key={fmt} value={fmt}>
                          {fmt}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
              </div>

              {(category === 'bolos' || cakeMass || cakeFilling) && (
                <div className="grid grid-cols-1 gap-3.5 rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/6 p-4 dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-2">
                  <FormField label="Massa do bolo">
                    <input
                      type="text"
                      value={cakeMass}
                      onChange={(e) => setCakeMass(e.target.value)}
                      placeholder="Ex.: Pão de ló tradicional / Chocolate 50%"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </FormField>
                  <FormField label="Recheio e cobertura">
                    <input
                      type="text"
                      value={cakeFilling}
                      onChange={(e) => setCakeFilling(e.target.value)}
                      placeholder="Ex.: Ninho trufado com morangos"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </FormField>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-4">
                <FormField label="Rendimento" required>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={yieldPortions}
                    onChange={(e) => setYieldPortions(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Unidade do rendimento" required>
                  <input
                    type="text"
                    required
                    value={yieldUnit}
                    onChange={(e) => setYieldUnit(e.target.value)}
                    placeholder="porções, unid, kg, L"
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Consumo médio / adulto" hint="Em porções da ficha">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={adultAvgConsumption}
                    onChange={(e) => setAdultAvgConsumption(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Consumo médio / criança" hint="Em porções da ficha">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={childAvgConsumption}
                    onChange={(e) => setChildAvgConsumption(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              {/* Ingredientes da Ficha Técnica */}
              <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                      Ingredientes vinculados aos insumos
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Informe a quantidade bruta (com casca/apara) e a quantidade líquida aproveitada.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddIngredient}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                    <span>Adicionar insumo</span>
                  </button>
                </div>

                {ingredients.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Nenhum ingrediente adicionado ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {ingredients.map((row, idx) => {
                      const sup = supplyMap.get(row.supplyItemId);
                      const grossNum = Number(row.grossQuantity.replace(',', '.')) || 0;
                      const netNum = Number(row.netQuantity.replace(',', '.')) || 0;
                      const loss = calculateLossPercent(grossNum, netNum);
                      const ingCost = liveTotals.ingredientCostsCents[idx] ?? 0;

                      return (
                        <div
                          key={`${idx}-${row.supplyItemId}`}
                          className="grid grid-cols-1 items-end gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-12"
                        >
                          <div className="sm:col-span-5">
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Insumo
                            </label>
                            <select
                              value={row.supplyItemId}
                              onChange={(e) => handleChangeSupply(idx, e.target.value)}
                              className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            >
                              {supplies.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.code} · {s.name} ({s.consumptionUnit})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Qtd bruta ({sup?.consumptionUnit ?? row.unit})
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.grossQuantity}
                              onChange={(e) => handleChangeGross(idx, e.target.value)}
                              className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                              Qtd líquida ({sup?.consumptionUnit ?? row.unit})
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.netQuantity}
                              onChange={(e) =>
                                setIngredients((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, netQuantity: e.target.value } : item,
                                  ),
                                )
                              }
                              className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            />
                          </div>
                          <div className="sm:col-span-2 text-right text-xs tabular-nums">
                            <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                              {formatBRL(ingCost)}
                            </p>
                            <p className="text-[11px] text-slate-500">Perda: {loss}%</p>
                          </div>
                          <div className="flex justify-end sm:col-span-1">
                            <button
                              type="button"
                              onClick={() =>
                                setIngredients((prev) => prev.filter((_, i) => i !== idx))
                              }
                              aria-label="Remover ingrediente"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Resumo Automático de Custos */}
              <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/6 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-5">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Custo total da receita</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(liveTotals.totalCostCents)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Custo por porção</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(liveTotals.costPerPortionCents)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Custo por adulto</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0099E5] dark:text-[#00D2FF]">
                    {formatBRL(liveTotals.costPerAdultCents)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Custo por criança</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(liveTotals.costPerChildCents)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Perda média</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {liveTotals.avgLossPercent}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <FormField label="Modo de preparo resumido">
                  <textarea
                    rows={3}
                    value={prepSummary}
                    onChange={(e) => setPrepSummary(e.target.value)}
                    placeholder="Etapas principais de pré-preparo, cocção e finalização..."
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Observações de cozinha / serviço">
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Temperatura de serviço, utensílios ou alérgenos..."
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={activeFlag}
                  onChange={(e) => setActiveFlag(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0099E5]"
                />
                <span>Ficha técnica ativa para composição de pacotes</span>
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
                {saving ? 'Salvando...' : editing ? 'Salvar ficha técnica' : 'Cadastrar ficha'}
              </button>
            </div>
          </form>
        </div>
      )}

      <SpreadsheetImportModal
        open={importOpen}
        kind="recipes"
        onClose={() => setImportOpen(false)}
        onImported={() => {
          void onRefresh();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Inativar ficha técnica?"
        description={
          deleteTarget
            ? `Tem certeza de que deseja inativar "${deleteTarget.name}" (${deleteTarget.code})?`
            : ''
        }
        confirmLabel="Inativar ficha"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
