import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  PRODUCTION_DISH_STATUSES,
  PRODUCTION_DISH_STATUS_LABELS,
  PRODUCTION_ORDER_STATUS_LABELS,
  PRODUCTION_STATIONS,
  PRODUCTION_STATION_LABELS,
  PRODUCTION_TASK_PHASES,
  PRODUCTION_TASK_PHASE_LABELS,
  STORAGE_LOCATION_LABELS,
  formatDateBR,
  type ProductionDishStatus,
  type ProductionOrderStatus,
  type ProductionStation,
  type ProductionTaskPhase,
  type StorageLocation,
} from '@zinc/shared';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChefHat,
  Clock,
  Download,
  Edit3,
  PackageCheck,
  Plus,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { resolveApiBaseUrl } from '../../lib/desktop-bridge';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  EmptyState,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
  type StatusVariant,
  type TabItem,
} from '../ui';
import type { ProductionOrderDetailResponse } from './types';

export function productionOrderStatusToVariant(status: ProductionOrderStatus): StatusVariant {
  switch (status) {
    case 'planejada':
      return 'neutral';
    case 'em_preparo':
      return 'amber';
    case 'pronta_dia_d':
      return 'info';
    case 'concluida':
      return 'success';
    case 'cancelada':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function dishStatusToVariant(status: ProductionDishStatus): StatusVariant {
  switch (status) {
    case 'pendente':
      return 'neutral';
    case 'pre_preparo':
      return 'amber';
    case 'pronto':
      return 'info';
    case 'servido':
      return 'success';
    default:
      return 'neutral';
  }
}

interface ProductionDetailModalProps {
  orderId: string;
  canEdit: boolean;
  canExport: boolean;
  onClose: () => void;
  onEdit: (detail: ProductionOrderDetailResponse['item']) => void;
  onChanged: () => Promise<void>;
}

export function ProductionDetailModal({
  orderId,
  canEdit,
  canExport,
  onClose,
  onEdit,
  onChanged,
}: ProductionDetailModalProps) {
  const { showToast } = useToast();
  const [detail, setDetail] = useState<ProductionOrderDetailResponse['item'] | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [subTab, setSubTab] = useState('pratos');
  const [stationFilter, setStationFilter] = useState<'all' | ProductionStation>('all');
  const [phaseFilter, setPhaseFilter] = useState<'all' | ProductionTaskPhase>('all');
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [newTaskPhase, setNewTaskPhase] = useState<ProductionTaskPhase>('D-1');
  const [newTaskStation, setNewTaskStation] = useState<ProductionStation>('cozinha_quente');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskTime, setNewTaskTime] = useState('09:00');
  const [newTaskResp, setNewTaskResp] = useState('');

  const apiBase = resolveApiBaseUrl('');
  const currentKey = `${orderId}:${reloadToken}`;
  const loading = loadedKey !== currentKey;

  const reloadDetail = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<ProductionOrderDetailResponse>(`/api/v1/production/orders/${orderId}`)
      .then((res) => {
        if (active) setDetail(res.item);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar a ficha operacional.',
          tone: 'error',
        });
        onClose();
      })
      .finally(() => {
        if (active) setLoadedKey(currentKey);
      });
    return () => {
      active = false;
    };
  }, [currentKey, onClose, orderId, showToast]);

  const handleOrderStatus = async (status: ProductionOrderStatus) => {
    try {
      await apiFetch(`/api/v1/production/orders/${orderId}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      showToast({
        title: `Status atualizado para "${PRODUCTION_ORDER_STATUS_LABELS[status]}".`,
        tone: 'success',
      });
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao alterar status.',
        tone: 'error',
      });
    }
  };

  const handleDishStatus = async (dishId: string, status: ProductionDishStatus) => {
    try {
      await apiFetch(`/api/v1/production/orders/${orderId}/dishes/${dishId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao atualizar prato.',
        tone: 'error',
      });
    }
  };

  const handleGenerateRequisition = async (reserveImmediately: boolean) => {
    try {
      const res = await apiFetch<{ requisition: { code: string; status: string } }>(
        `/api/v1/production/orders/${orderId}/requisition`,
        {
          method: 'POST',
          body: JSON.stringify({ reserveImmediately }),
        },
      );
      showToast({
        title: reserveImmediately
          ? `Requisição ${res.requisition.code} criada e lotes FEFO reservados no estoque!`
          : `Requisição ${res.requisition.code} enviada ao estoque (aguardando reserva/compra).`,
        tone: 'success',
      });
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível gerar requisição de estoque.',
        tone: 'error',
      });
    }
  };

  const handleToggleTask = async (taskId: string, completed: boolean) => {
    try {
      await apiFetch(`/api/v1/production/orders/${orderId}/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed }),
      });
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao atualizar tarefa.',
        tone: 'error',
      });
    }
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      await apiFetch(`/api/v1/production/orders/${orderId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          phase: newTaskPhase,
          station: newTaskStation,
          title: newTaskTitle.trim(),
          scheduledTime: newTaskTime.trim(),
          responsibleName: newTaskResp.trim(),
        }),
      });
      setNewTaskTitle('');
      showToast({ title: 'Tarefa adicionada ao cronograma da cozinha.', tone: 'success' });
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao adicionar tarefa.',
        tone: 'error',
      });
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    try {
      await apiFetch(`/api/v1/production/orders/${orderId}/tasks/${taskId}`, {
        method: 'DELETE',
      });
      reloadDetail();
      await onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao excluir tarefa.',
        tone: 'error',
      });
    }
  };

  const handleArchivePdf = async () => {
    try {
      await apiFetch(`/api/v1/production/orders/${orderId}/archive-pdf`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast({
        title: 'Ficha operacional PDF arquivada na aba Anexos!',
        tone: 'success',
      });
      setSubTab('anexos');
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao arquivar PDF.',
        tone: 'error',
      });
    }
  };

  const handleDeleteOrder = async () => {
    try {
      await apiFetch(`/api/v1/production/orders/${orderId}`, { method: 'DELETE' });
      showToast({ title: 'Ordem de produção removida.', tone: 'success' });
      setDeleteConfirmOpen(false);
      await onChanged();
      onClose();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Falha ao excluir ordem.',
        tone: 'error',
      });
    }
  };

  const filteredDishes =
    detail?.dishes.filter((d) => stationFilter === 'all' || d.station === stationFilter) ?? [];
  const filteredTasks =
    detail?.tasks.filter((t) => phaseFilter === 'all' || t.phase === phaseFilter) ?? [];
  const hasShortage = Boolean(detail?.ingredients.some((i) => i.shortageQty > 0.0001));

  const tabItems: TabItem[] = detail
    ? [
        {
          id: 'pratos',
          label: `Praças & Preparos (${detail.dishes.length})`,
          content: (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-950">
                <div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Evento / Data</span>
                  <p className="text-sm font-bold text-[#0B1E38] dark:text-white">
                    {formatDateBR(detail.eventDate)} · {detail.startTime}–{detail.endTime}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {detail.eventTitle} ({detail.venueName})
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Público</span>
                  <p className="text-sm font-bold text-[#0B1E38] tabular-nums dark:text-white">
                    {detail.guestCount} convidados
                  </p>
                  <p className="text-xs text-[#64748B] tabular-nums">
                    {detail.adultsCount} adultos · {detail.childrenCount} crianças
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Cardápio & Vínculos</span>
                  <p className="text-sm font-semibold text-[#0B1E38] dark:text-white">
                    {detail.buffetPackage?.name ?? 'Pratos selecionados'}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {detail.contract ? `Contrato ${detail.contract.code}` : 'Agenda'}
                    {detail.requisition ? ` · Req. ${detail.requisition.code}` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-[#64748B]">Progresso do Checklist</span>
                  <p className="text-sm font-bold text-[#0099E5] tabular-nums">
                    {detail.progress.completedTasks}/{detail.progress.totalTasks} tarefas ({detail.progress.progressPercent}%)
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Chef: {detail.responsibleName || 'A definir'}
                  </p>
                </div>
              </div>

              {detail.dietarySummary && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Alerta de Restrições Alimentares e Alergias</p>
                    <p className="mt-1 whitespace-pre-wrap">{detail.dietarySummary}</p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStationFilter('all')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    stationFilter === 'all'
                      ? 'bg-[#0B1E38] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0B1E38]'
                  }`}
                >
                  Todas as praças ({detail.dishes.length})
                </button>
                {PRODUCTION_STATIONS.map((st) => {
                  const count = detail.dishes.filter((d) => d.station === st).length;
                  if (count === 0) return null;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStationFilter(st)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        stationFilter === st
                          ? 'bg-[#0099E5] text-white'
                          : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0B1E38]'
                      }`}
                    >
                      {PRODUCTION_STATION_LABELS[st]} ({count})
                    </button>
                  );
                })}
              </div>

              {filteredDishes.length === 0 ? (
                <EmptyState
                  illustration="document"
                  title="Nenhum prato nesta praça"
                  description="Vincule um pacote de cardápio ou receitas na edição da ficha operacional."
                />
              ) : (
                <div className="space-y-2.5">
                  {filteredDishes.map((dish) => (
                    <div
                      key={dish.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-950"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-[#0099E5]">{dish.recipeCode}</span>
                          <span className="text-sm font-bold text-[#0B1E38] dark:text-white">
                            {dish.recipeName}
                          </span>
                          <StatusBadge
                            label={PRODUCTION_DISH_STATUS_LABELS[dish.status]}
                            variant={dishStatusToVariant(dish.status)}
                          />
                        </div>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {PRODUCTION_STATION_LABELS[dish.station]} · Escala:{' '}
                          <strong className="text-[#0B1E38] dark:text-slate-200">
                            {dish.scaleFactor}x
                          </strong>{' '}
                          ({dish.plannedPortions} {dish.yieldUnit} planejadas)
                          {dish.cakeDetails ? ` · Bolo: ${dish.cakeDetails}` : ''}
                        </p>
                        {dish.prepSummary && (
                          <p className="text-xs text-[#475569] dark:text-slate-400">
                            {dish.prepSummary}
                          </p>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {PRODUCTION_DISH_STATUSES.map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleDishStatus(dish.id, st)}
                              disabled={dish.status === st}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                dish.status === st
                                  ? 'bg-[#0B1E38] text-white'
                                  : 'border border-[#CBD5E1] bg-white text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                              }`}
                            >
                              {PRODUCTION_DISH_STATUS_LABELS[st]}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ),
        },
        {
          id: 'insumos',
          label: `Insumos & Estoque (${detail.ingredients.length})`,
          content: (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-950">
                <div>
                  <p className="text-sm font-bold text-[#0B1E38] dark:text-white">
                    Separação de Insumos (Peso Bruto Escalado)
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {detail.requisition
                      ? `Integrado à Requisição ${detail.requisition.code} (status: ${detail.requisition.status}).`
                      : hasShortage
                        ? 'Há itens com saldo livre insuficiente para reserva imediata; você pode gerar a requisição aberta ou comprar o saldo faltante.'
                        : 'Todos os insumos calculados possuem estoque livre disponível para reserva FEFO.'}
                  </p>
                </div>

                {canEdit && !detail.requisition && detail.ingredients.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleGenerateRequisition(false)}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      Gerar Requisição Aberta
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGenerateRequisition(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                    >
                      <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reservar Estoque FEFO</span>
                    </button>
                  </div>
                )}
              </div>

              {detail.ingredients.length === 0 ? (
                <EmptyState
                  illustration="document"
                  title="Sem insumos calculados"
                  description="Associe receitas com ingredientes para calcular a separação de estoque automaticamente."
                />
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] dark:border-slate-800 dark:bg-slate-900">
                        <th className="px-3 py-2 font-semibold">Insumo</th>
                        <th className="px-3 py-2 font-semibold">Armazenagem</th>
                        <th className="px-3 py-2 text-right font-semibold">Necessário</th>
                        <th className="px-3 py-2 text-right font-semibold">Livre FEFO</th>
                        <th className="px-3 py-2 text-right font-semibold">Falta</th>
                        <th className="px-3 py-2 font-semibold">Situação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                      {detail.ingredients.map((ing) => (
                        <tr key={ing.id}>
                          <td className="px-3 py-2">
                            <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                              <span className="mr-1 font-mono text-[11px] text-[#0099E5]">
                                {ing.supplyCode}
                              </span>
                              {ing.supplyName}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              Pratos: {ing.sourceRecipes.join(', ') || '-'}
                            </p>
                          </td>
                          <td className="px-3 py-2 text-[#475569] dark:text-slate-300">
                            {STORAGE_LOCATION_LABELS[ing.storageLocation as StorageLocation] ??
                              ing.storageLocation}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {ing.grossRequiredQty} {ing.consumptionUnit}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {ing.freeAvailableQty} {ing.consumptionUnit}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums text-[#EF4444]">
                            {ing.shortageQty > 0
                              ? `${ing.shortageQty} ${ing.consumptionUnit} (~${ing.purchaseUnitsToBuy} ${ing.purchaseUnit})`
                              : '—'}
                          </td>
                          <td className="px-3 py-2">
                            <StatusBadge
                              label={
                                ing.stockStatus === 'disponivel'
                                  ? 'Disponível'
                                  : ing.stockStatus === 'parcial'
                                    ? 'Parcial'
                                    : 'Em falta'
                              }
                              variant={
                                ing.stockStatus === 'disponivel'
                                  ? 'success'
                                  : ing.stockStatus === 'parcial'
                                    ? 'amber'
                                    : 'danger'
                              }
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ),
        },
        {
          id: 'cronograma',
          label: `Checklist Cozinha (${detail.progress.completedTasks}/${detail.progress.totalTasks})`,
          content: (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPhaseFilter('all')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      phaseFilter === 'all'
                        ? 'bg-[#0B1E38] text-white'
                        : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                    }`}
                  >
                    Todas as fases
                  </button>
                  {PRODUCTION_TASK_PHASES.map((ph) => {
                    const st = detail.progress.byPhase[ph];
                    return (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => setPhaseFilter(ph)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                          phaseFilter === ph
                            ? 'bg-[#0099E5] text-white'
                            : 'border border-[#E2E8F0] bg-white text-[#64748B]'
                        }`}
                      >
                        {ph} ({st.completed}/{st.total})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                {filteredTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <label className="flex flex-1 cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={task.completed}
                        disabled={!canEdit}
                        onChange={(e) => handleToggleTask(task.id, e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#10B981]"
                      />
                      <div className="space-y-0.5">
                        <p
                          className={`text-sm font-medium ${
                            task.completed
                              ? 'text-[#64748B] line-through'
                              : 'text-[#0B1E38] dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </p>
                        <p className="text-xs text-[#64748B] tabular-nums">
                          {PRODUCTION_TASK_PHASE_LABELS[task.phase].split('·')[0]?.trim()} ·{' '}
                          {PRODUCTION_STATION_LABELS[task.station]}
                          {task.dueDate ? ` · ${formatDateBR(task.dueDate)}` : ''}
                          {task.scheduledTime ? ` ${task.scheduledTime}` : ''}
                          {task.responsibleName ? ` · Resp.: ${task.responsibleName}` : ''}
                          {task.completed && task.completedByName
                            ? ` · Concluída por ${task.completedByName}`
                            : ''}
                        </p>
                      </div>
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task.id)}
                        title="Remover tarefa"
                        className="rounded p-1 text-[#64748B] hover:bg-red-50 hover:text-[#EF4444]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {canEdit && (
                <form
                  onSubmit={handleAddTask}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950"
                >
                  <select
                    value={newTaskPhase}
                    onChange={(e) => setNewTaskPhase(e.target.value as ProductionTaskPhase)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs sm:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {PRODUCTION_TASK_PHASES.map((ph) => (
                      <option key={ph} value={ph}>
                        {ph}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newTaskStation}
                    onChange={(e) => setNewTaskStation(e.target.value as ProductionStation)}
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900"
                  >
                    {PRODUCTION_STATIONS.map((st) => (
                      <option key={st} value={st}>
                        {PRODUCTION_STATION_LABELS[st]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="Nova tarefa (ex.: Preparar prato especial celíaco)"
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs sm:col-span-4 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={newTaskTime}
                    onChange={(e) => setNewTaskTime(e.target.value)}
                    placeholder="16:00"
                    className="rounded-lg border border-[#CBD5E1] bg-white px-2 py-1.5 text-xs tabular-nums sm:col-span-1 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    type="text"
                    value={newTaskResp}
                    onChange={(e) => setNewTaskResp(e.target.value)}
                    placeholder="Responsável"
                    className="hidden"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Adicionar</span>
                  </button>
                </form>
              )}
            </div>
          ),
        },
        {
          id: 'roteiro',
          label: 'Roteiro Dia D & Notas',
          content: (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
                <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-[#0B1E38] dark:text-white">
                  <Clock className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                  <span>Roteiro do Dia D (sincronizado da Agenda de Festas)</span>
                </h4>
                {detail.timelineSummary.length === 0 ? (
                  <p className="text-xs text-[#64748B]">
                    Sem horários lançados no roteiro deste evento.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detail.timelineSummary.map((tl, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between border-b border-[#F1F5F9] pb-1.5 text-xs last:border-b-0 dark:border-slate-800"
                      >
                        <div>
                          <span className="mr-2 font-mono font-semibold text-[#0099E5] tabular-nums">
                            {tl.time}
                          </span>
                          <span className="font-medium text-[#0B1E38] dark:text-slate-100">
                            {tl.title}
                          </span>
                        </div>
                        <span className="text-[#64748B]">{tl.responsibleName}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detail.kitchenNotes && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs font-bold text-[#0B1E38] dark:text-white">
                    Observações Gerais da Cozinha
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-[#475569] dark:text-slate-300">
                    {detail.kitchenNotes}
                  </p>
                </div>
              )}
            </div>
          ),
        },
        {
          id: 'anexos',
          label: 'Anexos & PDFs',
          content: (
            <AttachmentManager
              entityType="ProductionOrder"
              entityId={detail.id}
              canCreate={canEdit}
              canDelete={canEdit}
            />
          ),
        },
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <ChefHat className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#0B1E38] dark:text-white">
                {detail ? `${detail.code} · ${detail.title}` : 'Carregando ficha operacional...'}
              </h2>
              {detail && (
                <StatusBadge
                  label={PRODUCTION_ORDER_STATUS_LABELS[detail.status]}
                  variant={productionOrderStatusToVariant(detail.status)}
                />
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ficha operacional"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading || !detail ? (
            <div className="space-y-3">
              <Skeleton className="h-24" />
              <Skeleton className="h-64" />
            </div>
          ) : (
            <Tabs items={tabItems} activeId={subTab} onChange={setSubTab} />
          )}
        </div>

        {detail && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center gap-2">
              {canExport && (
                <a
                  href={`${apiBase}/api/v1/production/orders/${detail.id}/pdf?download=1`}
                  download={`${detail.code}-ficha-operacional.pdf`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Download className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                  <span>Baixar Ficha PDF</span>
                </a>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={handleArchivePdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Archive className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                  <span>Arquivar PDF</span>
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#EF4444] hover:bg-red-50 dark:border-red-900/60 dark:bg-slate-900"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Excluir</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canEdit && detail.status !== 'concluida' && detail.status !== 'cancelada' && (
                <button
                  type="button"
                  onClick={() => onEdit(detail)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F1F5F9] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Editar / Recalcular</span>
                </button>
              )}
              {canEdit && detail.status === 'planejada' && (
                <button
                  type="button"
                  onClick={() => handleOrderStatus('em_preparo')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#D97706]"
                >
                  <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Iniciar Preparo</span>
                </button>
              )}
              {canEdit && (detail.status === 'planejada' || detail.status === 'em_preparo') && (
                <button
                  type="button"
                  onClick={() => handleOrderStatus('pronta_dia_d')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0099E5] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pronta p/ Dia D</span>
                </button>
              )}
              {canEdit && detail.status !== 'concluida' && detail.status !== 'cancelada' && (
                <button
                  type="button"
                  onClick={() => handleOrderStatus('concluida')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#059669]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Concluir Produção</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        danger
        title="Excluir ficha operacional da cozinha?"
        description="A ordem de produção será arquivada logicamente e deixará de aparecer no painel ativo."
        confirmLabel="Excluir Ficha"
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={handleDeleteOrder}
      />
    </div>
  );
}
