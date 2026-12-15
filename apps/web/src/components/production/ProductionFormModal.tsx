import { useState, type FormEvent } from 'react';
import { formatDateBR } from '@zinc/shared';
import { ChefHat, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { FormField, useToast } from '../ui';
import type {
  ProductionEventOption,
  ProductionOrderDetailResponse,
  ProductionPackageOption,
  ProductionRecipeOption,
} from './types';

interface ProductionFormModalProps {
  events: ProductionEventOption[];
  packages: ProductionPackageOption[];
  recipes: ProductionRecipeOption[];
  initialEventId?: string;
  editingOrder?: ProductionOrderDetailResponse['item'] | null;
  onClose: () => void;
  onSaved: (orderId: string) => Promise<void>;
}

export function ProductionFormModal({
  events,
  packages,
  recipes,
  initialEventId,
  editingOrder,
  onClose,
  onSaved,
}: ProductionFormModalProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(editingOrder);

  const defaultEvent =
    events.find((e) => e.id === (editingOrder?.buffetEventId ?? initialEventId)) ??
    events.find((e) => !e.hasProductionOrder) ??
    events[0];

  const [buffetEventId, setBuffetEventId] = useState(
    editingOrder?.buffetEventId ?? defaultEvent?.id ?? '',
  );
  const [packageId, setPackageId] = useState(
    editingOrder?.packageId ?? defaultEvent?.packageId ?? '',
  );
  const [title, setTitle] = useState(
    editingOrder?.title ?? (defaultEvent ? `Produção ${defaultEvent.title}` : ''),
  );
  const [adultsCount, setAdultsCount] = useState(
    editingOrder?.adultsCount ?? defaultEvent?.adultsCount ?? 80,
  );
  const [childrenCount, setChildrenCount] = useState(
    editingOrder?.childrenCount ?? defaultEvent?.childrenCount ?? 20,
  );
  const [responsibleName, setResponsibleName] = useState(editingOrder?.responsibleName ?? '');
  const [dietarySummary, setDietarySummary] = useState(editingOrder?.dietarySummary ?? '');
  const [kitchenNotes, setKitchenNotes] = useState(editingOrder?.kitchenNotes ?? '');
  const [selectedRecipeIds, setSelectedRecipeIds] = useState<string[]>([]);
  const [reserveStockImmediately, setReserveStockImmediately] = useState(false);
  const [recalculateFromMenu, setRecalculateFromMenu] = useState(false);
  const [saving, setSaving] = useState(false);

  const selectedEvent = events.find((e) => e.id === buffetEventId);

  const handleEventChange = (nextId: string) => {
    setBuffetEventId(nextId);
    const ev = events.find((e) => e.id === nextId);
    if (ev && !isEditing) {
      setTitle(`Produção ${ev.title}`);
      setPackageId(ev.packageId ?? '');
      setAdultsCount(ev.adultsCount);
      setChildrenCount(ev.childrenCount);
    }
  };

  const toggleExtraRecipe = (recipeId: string) => {
    setSelectedRecipeIds((prev) =>
      prev.includes(recipeId) ? prev.filter((id) => id !== recipeId) : [...prev, recipeId],
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!buffetEventId) {
      showToast({ title: 'Selecione um evento da Agenda de Festas.', tone: 'error' });
      return;
    }

    setSaving(true);
    try {
      if (isEditing && editingOrder) {
        const res = await apiFetch<{ item: { id: string; code: string } }>(
          `/api/v1/production/orders/${editingOrder.id}`,
          {
            method: 'PUT',
            body: JSON.stringify({
              title: title.trim() || `Produção ${editingOrder.eventTitle}`,
              packageId: packageId || null,
              adultsCount: Math.max(0, Number(adultsCount) || 0),
              childrenCount: Math.max(0, Number(childrenCount) || 0),
              responsibleName: responsibleName.trim(),
              dietarySummary: dietarySummary.trim(),
              kitchenNotes: kitchenNotes.trim(),
              recalculateFromMenu,
            }),
          },
        );
        showToast({
          title: `Ficha operacional ${res.item.code} atualizada.`,
          tone: 'success',
        });
        await onSaved(res.item.id);
      } else {
        const res = await apiFetch<{ item: { id: string; code: string } }>(
          '/api/v1/production/orders',
          {
            method: 'POST',
            body: JSON.stringify({
              buffetEventId,
              contractId: selectedEvent?.contractId ?? null,
              packageId: packageId || null,
              title: title.trim(),
              adultsCount: Math.max(0, Number(adultsCount) || 0),
              childrenCount: Math.max(0, Number(childrenCount) || 0),
              responsibleName: responsibleName.trim(),
              dietarySummary: dietarySummary.trim(),
              kitchenNotes: kitchenNotes.trim(),
              customRecipeIds: selectedRecipeIds,
              reserveStockImmediately,
            }),
          },
        );
        showToast({
          title: `Ficha operacional ${res.item.code} gerada para a cozinha!`,
          tone: 'success',
        });
        await onSaved(res.item.id);
      }
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Erro ao salvar ficha operacional da cozinha.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ChefHat className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0B1E38] dark:text-white">
              {isEditing
                ? `Editar Ficha Operacional ${editingOrder?.code}`
                : 'Gerar Ficha Operacional da Cozinha'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!isEditing && (
            <FormField label="Evento da Agenda / Contrato" required>
              <select
                value={buffetEventId}
                onChange={(e) => handleEventChange(e.target.value)}
                required
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Selecione um evento agendado...</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {formatDateBR(ev.eventDate)} · {ev.code} · {ev.title} ({ev.clientName})
                    {ev.contractCode ? ` [${ev.contractCode}]` : ''}
                    {ev.hasProductionOrder ? ' — já possui ordem' : ''}
                  </option>
                ))}
              </select>
            </FormField>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Título da Ordem de Produção" required>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Produção Festa 15 Anos"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Pacote / Cardápio Base">
              <select
                value={packageId}
                onChange={(e) => setPackageId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Sem pacote base (usar pratos selecionados)</option>
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.code} · {pkg.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Adultos" required>
              <input
                type="number"
                min={0}
                required
                value={adultsCount}
                onChange={(e) => setAdultsCount(Number(e.target.value))}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </FormField>
            <FormField label="Crianças" required>
              <input
                type="number"
                min={0}
                required
                value={childrenCount}
                onChange={(e) => setChildrenCount(Number(e.target.value))}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </FormField>
            <FormField label="Chef / Responsável na Cozinha">
              <input
                type="text"
                value={responsibleName}
                onChange={(e) => setResponsibleName(e.target.value)}
                placeholder="Ex.: Chef Carlos"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </FormField>
          </div>

          {!isEditing && recipes.length > 0 && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-slate-800 dark:bg-slate-950">
              <p className="mb-2 text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                Pratos / Fichas técnicas adicionais (opcional além do pacote)
              </p>
              <div className="grid max-h-32 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {recipes.map((r) => (
                  <label
                    key={r.id}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-white dark:hover:bg-slate-900"
                  >
                    <input
                      type="checkbox"
                      checked={selectedRecipeIds.includes(r.id)}
                      onChange={() => toggleExtraRecipe(r.id)}
                      className="h-3.5 w-3.5 accent-[#0099E5]"
                    />
                    <span className="truncate">
                      <span className="font-mono text-[11px] text-[#0099E5]">{r.code}</span>{' '}
                      {r.name}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <FormField label="Restrições alimentares e alergias (somado automaticamente com a lista de convidados)">
            <textarea
              rows={2}
              value={dietarySummary}
              onChange={(e) => setDietarySummary(e.target.value)}
              placeholder="Ex.: 2 pratos veganos, 1 convidado celíaco (sem glúten), mesa kids sem amendoim..."
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </FormField>

          <FormField label="Observações operacionais da cozinha">
            <textarea
              rows={2}
              value={kitchenNotes}
              onChange={(e) => setKitchenNotes(e.target.value)}
              placeholder="Observações de empratamento, horários de saída quente, reposição..."
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </FormField>

          {!isEditing ? (
            <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] px-3 py-2 text-xs text-[#0B1E38] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              <input
                type="checkbox"
                checked={reserveStockImmediately}
                onChange={(e) => setReserveStockImmediately(e.target.checked)}
                className="h-4 w-4 accent-[#0099E5]"
              />
              <span>
                Já gerar e tentar <strong>reservar lotes FEFO no estoque</strong> agora (caso falte algum insumo, você pode gerar depois na ficha)
              </span>
            </label>
          ) : (
            <label className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] px-3 py-2 text-xs text-[#0B1E38] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
              <input
                type="checkbox"
                checked={recalculateFromMenu}
                onChange={(e) => setRecalculateFromMenu(e.target.checked)}
                className="h-4 w-4 accent-[#0099E5]"
              />
              <span>
                Recalcular porções planejadas e pesos de insumos para o novo número de convidados / pacote
              </span>
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[36px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
          >
            {saving
              ? 'Gerando ficha...'
              : isEditing
                ? 'Salvar Alterações'
                : 'Gerar Ficha Operacional'}
          </button>
        </div>
      </form>
    </div>
  );
}
