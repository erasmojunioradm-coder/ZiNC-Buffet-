import { useMemo, useState, type FormEvent } from 'react';
import {
  MENU_CATEGORIES,
  MENU_CATEGORY_LABELS,
  PACKAGE_EVENT_PROFILES,
  SERVICE_FORMATS,
  calculatePackageEconomics,
  formatBRL,
  type MenuCategory,
} from '@zinc/shared';
import { Copy, Percent, Plus, Trash2, X } from 'lucide-react';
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
import type { BuffetPackageRecord, RecipeRecord } from './types';

export interface PackagesPanelProps {
  packages: BuffetPackageRecord[];
  recipes: RecipeRecord[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onRefresh: () => Promise<void>;
}

interface PackageItemFormRow {
  recipeId: string;
  category: MenuCategory;
  servingsMultiplier: string;
  notes: string;
}

export function PackagesPanel({
  packages,
  recipes,
  canCreate,
  canEdit,
  canDelete,
  onRefresh,
}: PackagesPanelProps) {
  const { showToast } = useToast();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<BuffetPackageRecord | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BuffetPackageRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [eventProfile, setEventProfile] = useState<string>('Almoço/Jantar Completo');
  const [serviceFormat, setServiceFormat] = useState<string>('Almoço ou Jantar');
  const [description, setDescription] = useState('');
  const [customizable, setCustomizable] = useState(true);
  const [basePricePerGuestCents, setBasePricePerGuestCents] = useState(0);
  const [childPriceCents, setChildPriceCents] = useState(0);
  const [minGuests, setMinGuests] = useState('50');
  const [notes, setNotes] = useState('');
  const [activeFlag, setActiveFlag] = useState(true);
  const [items, setItems] = useState<PackageItemFormRow[]>([]);

  const [bulkPercent, setBulkPercent] = useState('5');
  const [bulkReason, setBulkReason] = useState('Reajuste sazonal de tabela de pacotes');
  const [bulkSaving, setBulkSaving] = useState(false);

  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const activeRecipes = useMemo(() => recipes.filter((r) => r.active), [recipes]);

  const liveEconomics = useMemo(() => {
    return calculatePackageEconomics({
      basePricePerGuestCents,
      minGuests: Math.max(1, Number.parseInt(minGuests, 10) || 1),
      items: items.map((it) => {
        const rec = recipeMap.get(it.recipeId);
        return {
          costPerAdultCents: rec?.costPerAdultCents ?? 0,
          costPerChildCents: rec?.costPerChildCents ?? 0,
          servingsMultiplier: Number(it.servingsMultiplier.replace(',', '.')) || 1,
        };
      }),
    });
  }, [basePricePerGuestCents, minGuests, items, recipeMap]);

  const openNewModal = () => {
    const firstRec = activeRecipes[0];
    setEditing(null);
    setCode('');
    setName('');
    setEventProfile('Almoço/Jantar Completo');
    setServiceFormat('Almoço ou Jantar');
    setDescription('');
    setCustomizable(true);
    setBasePricePerGuestCents(0);
    setChildPriceCents(0);
    setMinGuests('50');
    setNotes('');
    setActiveFlag(true);
    setItems(
      firstRec
        ? [
            {
              recipeId: firstRec.id,
              category: firstRec.category,
              servingsMultiplier: '1',
              notes: '',
            },
          ]
        : [],
    );
    setEditorOpen(true);
  };

  const openEditModal = (pkg: BuffetPackageRecord) => {
    setEditing(pkg);
    setCode(pkg.code);
    setName(pkg.name);
    setEventProfile(pkg.eventProfile);
    setServiceFormat(pkg.serviceFormat);
    setDescription(pkg.description);
    setCustomizable(pkg.customizable);
    setBasePricePerGuestCents(pkg.basePricePerGuestCents);
    setChildPriceCents(pkg.childPriceCents);
    setMinGuests(String(pkg.minGuests));
    setNotes(pkg.notes);
    setActiveFlag(pkg.active);
    setItems(
      pkg.items.map((it) => ({
        recipeId: it.recipeId,
        category: it.category,
        servingsMultiplier: String(it.servingsMultiplier),
        notes: it.notes,
      })),
    );
    setEditorOpen(true);
  };

  const handleAddItem = () => {
    const firstRec = activeRecipes[0];
    if (!firstRec) {
      showToast({
        title: 'Cadastre pelo menos 1 ficha técnica ativa antes de montar o pacote.',
        tone: 'warning',
      });
      return;
    }
    setItems((prev) => [
      ...prev,
      {
        recipeId: firstRec.id,
        category: firstRec.category,
        servingsMultiplier: '1',
        notes: '',
      },
    ]);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast({ title: 'Inclua ao menos 1 prato ou bebida no pacote.', tone: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        eventProfile: eventProfile.trim(),
        serviceFormat: serviceFormat.trim(),
        description: description.trim(),
        customizable,
        basePricePerGuestCents,
        childPriceCents,
        minGuests: Math.max(1, Number.parseInt(minGuests, 10) || 1),
        notes: notes.trim(),
        active: activeFlag,
        items: items.map((it) => ({
          recipeId: it.recipeId,
          category: it.category,
          servingsMultiplier: Number(it.servingsMultiplier.replace(',', '.')) || 1,
          notes: it.notes.trim(),
        })),
      };

      if (editing) {
        await apiFetch(`/api/v1/packages/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Pacote de Buffet atualizado.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/packages', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Pacote de Buffet criado com sucesso.', tone: 'success' });
      }
      setEditorOpen(false);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar pacote.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (pkg: BuffetPackageRecord) => {
    try {
      await apiFetch(`/api/v1/packages/${pkg.id}/duplicate`, { method: 'POST' });
      showToast({ title: `Pacote "${pkg.name}" duplicado.`, tone: 'success' });
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao duplicar pacote.',
        tone: 'error',
      });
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
      const res = await apiFetch<{ updatedCount: number }>('/api/v1/packages/bulk-adjust', {
        method: 'POST',
        body: JSON.stringify({
          percent,
          reason: bulkReason.trim() || 'Reajuste de pacotes',
        }),
      });
      setBulkOpen(false);
      await onRefresh();
      showToast({
        title: `${res.updatedCount} pacote(s) reajustado(s) em ${percent}%.`,
        tone: 'success',
      });
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao reajustar pacotes.',
        tone: 'error',
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/v1/packages/${deleteTarget.id}`, { method: 'DELETE' });
      showToast({ title: `Pacote "${deleteTarget.name}" inativado.`, tone: 'success' });
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao inativar pacote.',
        tone: 'error',
      });
    }
  };

  const columns: DataTableColumn<BuffetPackageRecord>[] = [
    {
      key: 'name',
      header: 'Pacote de Buffet',
      sortable: true,
      sortValue: (r) => r.name,
      csvValue: (r) => `${r.code} - ${r.name}`,
      render: (r) => (
        <div className="min-w-[220px]">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">{r.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {r.code} · {r.eventProfile} · {r.items.length} item(ns) ·{' '}
            {r.customizable ? 'Personalizável' : 'Fechado'}
          </p>
        </div>
      ),
    },
    {
      key: 'prices',
      header: 'Valor por Convidado',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.basePricePerGuestCents,
      csvValue: (r) => formatBRL(r.basePricePerGuestCents),
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            Adulto: {formatBRL(r.basePricePerGuestCents)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Infantil: {r.childPriceCents > 0 ? formatBRL(r.childPriceCents) : 'Mesmo valor'} · Mín.{' '}
            {r.minGuests} conv.
          </p>
        </div>
      ),
    },
    {
      key: 'margin',
      header: 'Custo & Margem Estimada',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.estimatedMarginPercent,
      csvValue: (r) => `${r.estimatedMarginPercent}%`,
      render: (r) => (
        <div className="text-right text-xs tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            Margem: {formatBRL(r.estimatedMarginPerGuestCents)} ({r.estimatedMarginPercent}%)
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Custo ficha: {formatBRL(r.estimatedCostPerGuestCents)} / conv.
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
          {canCreate && (
            <button
              type="button"
              onClick={() => void handleDuplicate(r)}
              title="Duplicar pacote"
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
        title="Pacotes de Buffet prontos ou personalizáveis"
        description="Monte cardápios completos (Coquetel Infantil, Almoço/Jantar, 15 Anos, Casamento, Coffee Break) com faixa mínima e margem automática pelas fichas técnicas."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                disabled={packages.length === 0}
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
                <span>Novo pacote de Buffet</span>
              </button>
            )}
          </div>
        }
      >
        <DataTable
          rows={packages}
          columns={columns}
          rowKey={(r) => r.id}
          searchPlaceholder="Buscar por nome, código ou perfil de festa..."
          searchPredicate={(r, q) =>
            r.name.toLowerCase().includes(q) ||
            r.code.toLowerCase().includes(q) ||
            r.eventProfile.toLowerCase().includes(q) ||
            r.serviceFormat.toLowerCase().includes(q)
          }
          csvFilename="pacotes-buffet-zinc.csv"
          emptyTitle="Nenhum pacote de Buffet cadastrado"
          emptyDescription="Crie pacotes com pratos, bebidas e bolos a partir das fichas técnicas."
          emptyActionLabel={canCreate ? 'Criar primeiro pacote' : undefined}
          onEmptyAction={canCreate ? openNewModal : undefined}
        />
      </SectionCard>

      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? 'Editar pacote de Buffet' : 'Novo pacote de Buffet'}
        >
          <form
            onSubmit={handleSave}
            className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                {editing ? `Editar Pacote (${editing.code})` : 'Novo Pacote de Buffet'}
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
                  <FormField label="Nome do pacote" required>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: Casamento Clássico Ouro"
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField label="Perfil do evento">
                    <select
                      value={eventProfile}
                      onChange={(e) => setEventProfile(e.target.value)}
                      className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {PACKAGE_EVENT_PROFILES.map((p) => (
                        <option key={p} value={p}>
                          {p}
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
                      {SERVICE_FORMATS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <FormField label="Valor base / convidado adulto (R$)" required>
                  <MoneyInput
                    valueCents={basePricePerGuestCents}
                    onChangeCents={setBasePricePerGuestCents}
                  />
                </FormField>
                <FormField label="Valor infantil opcional (R$)" hint="0 = usa regra da proposta">
                  <MoneyInput valueCents={childPriceCents} onChangeCents={setChildPriceCents} />
                </FormField>
                <FormField label="Faixa mínima de convidados" required>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={minGuests}
                    onChange={(e) => setMinGuests(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              {/* Composição do Pacote */}
              <div className="space-y-3 rounded-[10px] border border-[#E2E8F0] p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                      Composição de pratos, bolos e bebidas do pacote
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Cada ficha adicionada soma seu custo por adulto multiplicado pelo fator abaixo.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                    <span>Adicionar prato / bebida</span>
                  </button>
                </div>

                {items.map((row, idx) => {
                  const rec = recipeMap.get(row.recipeId);
                  const mult = Number(row.servingsMultiplier.replace(',', '.')) || 1;
                  const itemAdultCost = Math.round((rec?.costPerAdultCents ?? 0) * mult);
                  return (
                    <div
                      key={`${idx}-${row.recipeId}`}
                      className="grid grid-cols-1 items-end gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] p-3 dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-5">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          Ficha técnica
                        </label>
                        <select
                          value={row.recipeId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            const nextRec = recipeMap.get(nextId);
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? {
                                      ...it,
                                      recipeId: nextId,
                                      category: nextRec?.category ?? it.category,
                                    }
                                  : it,
                              ),
                            );
                          }}
                          className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {recipes.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.code} · {r.name} ({formatBRL(r.costPerAdultCents)}/ad)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          Seção do pacote
                        </label>
                        <select
                          value={row.category}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, category: e.target.value as MenuCategory } : it,
                              ),
                            )
                          }
                          className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {MENU_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {MENU_CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          Multiplicador
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.servingsMultiplier}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it, i) =>
                                i === idx ? { ...it, servingsMultiplier: e.target.value } : it,
                              ),
                            )
                          }
                          className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="sm:col-span-1 text-right text-xs font-semibold tabular-nums text-[#0B1E38] dark:text-slate-100">
                        {formatBRL(itemAdultCost)}
                      </div>
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remover item do pacote"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-[#EF4444] dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Resumo Econômico do Pacote */}
              <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-[#0099E5]/25 bg-[#0099E5]/6 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/60 sm:grid-cols-4">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Custo insumos / adulto</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(liveEconomics.estimatedCostPerGuestCents)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Margem bruta / adulto</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0099E5] dark:text-[#00D2FF]">
                    {formatBRL(liveEconomics.estimatedMarginPerGuestCents)} (
                    {liveEconomics.estimatedMarginPercent}%)
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">
                    Receita mínima ({minGuests || 1} conv.)
                  </span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(liveEconomics.estimatedMinRevenueCents)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Custo insumos mínimo</span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatBRL(liveEconomics.estimatedMinCostCents)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <FormField label="Descrição comercial do cardápio">
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
                <FormField label="Observações operacionais">
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white p-2.5 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </FormField>
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={customizable}
                    onChange={(e) => setCustomizable(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0099E5]"
                  />
                  <span>Permite personalização de pratos na proposta comercial</span>
                </label>
                <label className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={activeFlag}
                    onChange={(e) => setActiveFlag(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#0099E5]"
                  />
                  <span>Pacote ativo</span>
                </label>
              </div>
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
                {saving ? 'Salvando...' : editing ? 'Salvar pacote' : 'Cadastrar pacote'}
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
          aria-label="Reajustar preços dos pacotes"
        >
          <form
            onSubmit={handleBulkAdjust}
            className="w-full max-w-md rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-2xl space-y-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                Reajuste em massa nos pacotes de Buffet
              </h3>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <FormField label="Percentual (%)" hint="Ex.: 7 ou -5" required>
              <input
                type="text"
                inputMode="decimal"
                required
                value={bulkPercent}
                onChange={(e) => setBulkPercent(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Motivo do reajuste">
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
        title="Inativar pacote de Buffet?"
        description={
          deleteTarget
            ? `Tem certeza de que deseja inativar o pacote "${deleteTarget.name}" (${deleteTarget.code})?`
            : ''
        }
        confirmLabel="Inativar pacote"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
