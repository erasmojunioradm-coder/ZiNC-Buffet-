import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EVENT_CHECKLIST_PHASES,
  EVENT_GUEST_RSVP_LABELS,
  EVENT_GUEST_RSVP_STATUSES,
  EVENT_STATUS_LABELS,
  EVENT_VENUE_MODE_LABELS,
  formatBRL,
  formatDateBR,
  type BuffetEventStatus,
  type EventChecklistPhase,
  type EventGuestAgeGroup,
  type EventGuestRsvpStatus,
} from '@zinc/shared';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Edit3,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  DatePicker,
  EmptyState,
  FormField,
  Skeleton,
  StatusBadge,
  Tabs,
  Timeline,
  useToast,
  type StatusVariant,
  type TabItem,
  type TimelineEvent,
} from '../ui';
import type { BuffetEventDetailResponse, BuffetEventRow } from './types';

export function statusToBadgeVariant(status: BuffetEventStatus): StatusVariant {
  switch (status) {
    case 'confirmado':
      return 'success';
    case 'em_execucao':
      return 'info';
    case 'pre_reserva':
      return 'amber';
    case 'realizado':
      return 'neutral';
    case 'adiado':
      return 'warning';
    case 'cancelado':
      return 'danger';
  }
}

export interface EventDetailModalProps {
  eventId: string;
  canEdit: boolean;
  canDelete: boolean;
  canApproveConflicts: boolean;
  onClose: () => void;
  onEdit: (eventRow: BuffetEventRow) => void;
  onChanged: () => Promise<void>;
  sourceRow: BuffetEventRow | null;
}

export function EventDetailModal({
  eventId,
  canEdit,
  canDelete,
  canApproveConflicts,
  onClose,
  onEdit,
  onChanged,
  sourceRow,
}: EventDetailModalProps) {
  const { showToast } = useToast();
  const [detail, setDetail] = useState<BuffetEventDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState('resumo');

  // Novo item de checklist
  const [ckPhase, setCkPhase] = useState<EventChecklistPhase>('D-7');
  const [ckTitle, setCkTitle] = useState('');
  const [ckResp, setCkResp] = useState('');

  // Novo momento de cronograma
  const [tlTime, setTlTime] = useState('19:30');
  const [tlTitle, setTlTitle] = useState('');
  const [tlResp, setTlResp] = useState('');
  const [tlDuration, setTlDuration] = useState(30);

  // Novo convidado
  const [gName, setGName] = useState('');
  const [gAge, setGAge] = useState<EventGuestAgeGroup>('adulto');
  const [gTable, setGTable] = useState('');
  const [gDietary, setGDietary] = useState('');
  const [onlyDietary, setOnlyDietary] = useState(false);

  // Adiar / Cancelar / Excluir
  const [postponeOpen, setPostponeOpen] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [statusReason, setStatusReason] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      const res = await apiFetch<BuffetEventDetailResponse>(`/api/v1/events/${eventId}`);
      setDetail(res);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError ? err.message : 'Não foi possível carregar o evento.',
        tone: 'error',
      });
    }
  }, [eventId, showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<BuffetEventDetailResponse>(`/api/v1/events/${eventId}`)
      .then((res) => {
        if (!active) return;
        setDetail(res);
        setNewDate(res.item.eventDate);
        setNewStart(res.item.startTime);
        setNewEnd(res.item.endTime);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError ? err.message : 'Não foi possível carregar o evento.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId, showToast]);

  const changeStatus = async (
    nextStatus: BuffetEventStatus,
    extra?: { newEventDate?: string; newStartTime?: string; newEndTime?: string; reason?: string },
  ) => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/events/${eventId}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status: nextStatus,
          newEventDate: extra?.newEventDate,
          newStartTime: extra?.newStartTime,
          newEndTime: extra?.newEndTime,
          reason: extra?.reason ?? '',
          allowConflictOverride: false,
        }),
      });
      showToast({
        title: `Status atualizado para ${EVENT_STATUS_LABELS[nextStatus]}.`,
        tone: 'success',
      });
      setPostponeOpen(false);
      setCancelOpen(false);
      setStatusReason('');
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível atualizar a situação do evento.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleChecklist = async (itemId: string, nextCompleted: boolean) => {
    try {
      await apiFetch(`/api/v1/events/${eventId}/checklist/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: nextCompleted }),
      });
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao atualizar tarefa.',
        tone: 'error',
      });
    }
  };

  const handleAddChecklist = async (e: FormEvent) => {
    e.preventDefault();
    if (!ckTitle.trim()) return;
    try {
      await apiFetch(`/api/v1/events/${eventId}/checklist`, {
        method: 'POST',
        body: JSON.stringify({
          phase: ckPhase,
          title: ckTitle.trim(),
          responsibleName: ckResp.trim(),
        }),
      });
      setCkTitle('');
      setCkResp('');
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao adicionar tarefa.',
        tone: 'error',
      });
    }
  };

  const handleAddTimeline = async (e: FormEvent) => {
    e.preventDefault();
    if (!tlTitle.trim()) return;
    try {
      await apiFetch(`/api/v1/events/${eventId}/timeline`, {
        method: 'POST',
        body: JSON.stringify({
          time: tlTime,
          title: tlTitle.trim(),
          responsibleName: tlResp.trim(),
          durationMinutes: tlDuration,
        }),
      });
      setTlTitle('');
      setTlResp('');
      await loadDetail();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao adicionar etapa no roteiro.',
        tone: 'error',
      });
    }
  };

  const handleToggleTimeline = async (itemId: string, done: boolean) => {
    try {
      await apiFetch(`/api/v1/events/${eventId}/timeline/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ done }),
      });
      await loadDetail();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao atualizar cronograma.',
        tone: 'error',
      });
    }
  };

  const handleAddGuest = async (e: FormEvent) => {
    e.preventDefault();
    if (!gName.trim()) return;
    try {
      await apiFetch(`/api/v1/events/${eventId}/guests`, {
        method: 'POST',
        body: JSON.stringify({
          name: gName.trim(),
          ageGroup: gAge,
          tableLabel: gTable.trim(),
          dietaryNotes: gDietary.trim(),
          rsvpStatus: 'confirmado',
        }),
      });
      setGName('');
      setGTable('');
      setGDietary('');
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao incluir convidado.',
        tone: 'error',
      });
    }
  };

  const handleUpdateGuest = async (
    guestId: string,
    patch: { checkedIn?: boolean; rsvpStatus?: EventGuestRsvpStatus },
  ) => {
    try {
      await apiFetch(`/api/v1/events/${eventId}/guests/${guestId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao atualizar convidado.',
        tone: 'error',
      });
    }
  };

  const handleRemoveGuest = async (guestId: string) => {
    try {
      await apiFetch(`/api/v1/events/${eventId}/guests/${guestId}`, { method: 'DELETE' });
      await Promise.all([loadDetail(), onChanged()]);
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao remover convidado.',
        tone: 'error',
      });
    }
  };

  const handleDeleteEvent = async () => {
    setBusy(true);
    try {
      await apiFetch(`/api/v1/events/${eventId}`, { method: 'DELETE' });
      showToast({ title: 'Evento removido da agenda.', tone: 'success' });
      await onChanged();
      onClose();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao excluir evento.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !detail) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
        <div className="w-full max-w-4xl space-y-3 rounded-[12px] border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  const ev = detail.item;
  const doneCount = ev.checklistItems.filter((c) => c.completed).length;
  const totalChecklist = ev.checklistItems.length;
  const dietaryGuests = ev.guests.filter((g) => g.dietaryNotes.trim().length > 0);
  const displayedGuests = onlyDietary ? dietaryGuests : ev.guests;

  const timelineItems: TimelineEvent[] = ev.timelineItems.map((t) => ({
    id: t.id,
    time: `${t.time} (${t.durationMinutes} min)`,
    title: t.title,
    description: [t.responsibleName, t.notes].filter(Boolean).join(' · ') || undefined,
    state: t.done ? 'done' : ev.status === 'em_execucao' ? 'active' : 'upcoming',
  }));

  const tabs: TabItem[] = [
    {
      id: 'resumo',
      label: 'Resumo & Ações',
      content: (
        <div className="space-y-4">
          {detail.conflicts.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Alertas na agenda para esta data</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {detail.conflicts.map((c) => (
                      <li key={c.otherEventId}>{c.message}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {ev.conflictOverrideByName && (
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Sobreposição excepcional autorizada por <strong>{ev.conflictOverrideByName}</strong>.
            </p>
          )}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[#E2E8F0] p-3.5 dark:border-slate-800">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Cliente e Contato</p>
              <p className="mt-1 text-sm font-bold text-[#0B1E38] dark:text-slate-100">
                {ev.client.fullName}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                {ev.client.phones[0]?.number || ev.client.email || 'Sem contato principal'}
              </p>
              {ev.honoreeName && (
                <p className="mt-1.5 text-xs text-[#0B1E38] dark:text-slate-200">
                  Homenageado: <strong>{ev.honoreeName}</strong>
                </p>
              )}
              {ev.themeOrColors && (
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Tema: {ev.themeOrColors}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-3.5 dark:border-slate-800">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Data, Horário e Local</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                {formatDateBR(ev.eventDate)} · {ev.startTime} às {ev.endTime}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Montagem: {ev.setupMinutes} min antes · {EVENT_VENUE_MODE_LABELS[ev.venueMode]}
              </p>
              <p className="mt-1 text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                {ev.venueName || ev.venue?.name || 'Local não informado'}
              </p>
              {ev.venueAddress && (
                <p className="text-xs text-[#64748B] dark:text-slate-400">{ev.venueAddress}</p>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-3.5 dark:border-slate-800">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Público, Pacote e Valor</p>
              <p className="mt-1 text-sm font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                {ev.guestCount} convidados ({ev.adultsCount} ad. + {ev.childrenCount} cr.)
              </p>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Equipe prevista: {ev.staffPlannedCount} pessoas
              </p>
              <p className="mt-1 text-xs text-[#0B1E38] dark:text-slate-200">
                Pacote: <strong>{ev.buffetPackage?.name || 'Sob medida'}</strong>
              </p>
              <p className="text-xs font-bold tabular-nums text-[#059669]">
                Valor estimado: {formatBRL(ev.contractedAmountCents)}
              </p>
            </div>
          </div>

          {(ev.menuNotes || ev.logisticsNotes || ev.internalNotes || ev.cancelReason) && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {ev.menuNotes && (
                <div className="rounded-xl border border-[#E2E8F0] p-3 text-xs dark:border-slate-800">
                  <p className="font-semibold text-[#0B1E38] dark:text-slate-100">Cardápio / Restrições</p>
                  <p className="mt-1 whitespace-pre-line text-[#64748B] dark:text-slate-400">{ev.menuNotes}</p>
                </div>
              )}
              {ev.logisticsNotes && (
                <div className="rounded-xl border border-[#E2E8F0] p-3 text-xs dark:border-slate-800">
                  <p className="font-semibold text-[#0B1E38] dark:text-slate-100">Logística / Montagem</p>
                  <p className="mt-1 whitespace-pre-line text-[#64748B] dark:text-slate-400">{ev.logisticsNotes}</p>
                </div>
              )}
              {(ev.internalNotes || ev.cancelReason) && (
                <div className="rounded-xl border border-[#E2E8F0] p-3 text-xs dark:border-slate-800">
                  <p className="font-semibold text-[#0B1E38] dark:text-slate-100">Observações internas</p>
                  {ev.cancelReason && (
                    <p className="mt-1 font-semibold text-red-600">Motivo cancelamento: {ev.cancelReason}</p>
                  )}
                  <p className="mt-1 whitespace-pre-line text-[#64748B] dark:text-slate-400">{ev.internalNotes}</p>
                </div>
              )}
            </div>
          )}

          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
              {ev.status === 'pre_reserva' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeStatus('confirmado')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 text-xs font-semibold text-white hover:bg-[#059669]"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Confirmar Pré-reserva</span>
                </button>
              )}
              {ev.status === 'confirmado' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeStatus('em_execucao')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Clock className="h-4 w-4" aria-hidden="true" />
                  <span>Iniciar Execução (Dia D)</span>
                </button>
              )}
              {(ev.status === 'confirmado' || ev.status === 'em_execucao') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeStatus('realizado')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <span>Marcar como Realizado</span>
                </button>
              )}
              {ev.status !== 'cancelado' && ev.status !== 'realizado' && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPostponeOpen((prev) => !prev)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <CalendarClock className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>Adiar / Remarcar Data</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setCancelOpen(true)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900 dark:bg-slate-900"
                  >
                    <span>Cancelar Evento</span>
                  </button>
                </>
              )}
            </div>
          )}

          {postponeOpen && (
            <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
              <p className="text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                Remarcar / Adiar Evento {ev.code}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <FormField label="Nova data" htmlFor="postpone-date">
                  <DatePicker id="postpone-date" value={newDate} onChange={setNewDate} />
                </FormField>
                <FormField label="Início" htmlFor="postpone-start">
                  <input
                    id="postpone-start"
                    type="time"
                    value={newStart}
                    onChange={(e) => setNewStart(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </FormField>
                <FormField label="Término" htmlFor="postpone-end">
                  <input
                    id="postpone-end"
                    type="time"
                    value={newEnd}
                    onChange={(e) => setNewEnd(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </FormField>
                <FormField label="Motivo" htmlFor="postpone-reason">
                  <input
                    id="postpone-reason"
                    type="text"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="Solicitação do cliente..."
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </FormField>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPostponeOpen(false)}
                  className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38]"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    changeStatus('confirmado', {
                      newEventDate: newDate,
                      newStartTime: newStart,
                      newEndTime: newEnd,
                      reason: statusReason || 'Evento remarcado para nova data',
                    })
                  }
                  className="min-h-[34px] rounded-lg bg-[#0099E5] px-3 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  Confirmar Nova Data
                </button>
                <button
                  type="button"
                  onClick={() =>
                    changeStatus('adiado', {
                      newEventDate: newDate,
                      newStartTime: newStart,
                      newEndTime: newEnd,
                      reason: statusReason || 'Evento marcado como adiado',
                    })
                  }
                  className="min-h-[34px] rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700"
                >
                  Deixar como Adiado
                </button>
              </div>
            </div>
          )}

          {cancelOpen && (
            <div className="space-y-2.5 rounded-xl border border-red-200 bg-red-50/70 p-3.5 dark:border-red-900/50 dark:bg-red-950/20">
              <p className="text-xs font-bold text-red-800 dark:text-red-200">
                Cancelar Evento {ev.code}? Isso libera o salão e horário na agenda.
              </p>
              <input
                type="text"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Informe o motivo do cancelamento..."
                className="min-h-[38px] w-full rounded-lg border border-red-300 bg-white px-3 text-sm dark:border-red-800 dark:bg-slate-950"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelOpen(false)}
                  className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38]"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => changeStatus('cancelado', { reason: statusReason || 'Cancelado pelo operador' })}
                  className="min-h-[34px] rounded-lg bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confirmar Cancelamento
                </button>
              </div>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'checklist',
      label: `Checklist (${doneCount}/${totalChecklist})`,
      content: (
        <div className="space-y-3">
          {canEdit && (
            <form onSubmit={handleAddChecklist} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] p-3 dark:border-slate-800 sm:grid-cols-12">
              <div className="sm:col-span-2">
                <select
                  value={ckPhase}
                  onChange={(e) => setCkPhase(e.target.value as EventChecklistPhase)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {EVENT_CHECKLIST_PHASES.map((ph) => (
                    <option key={ph} value={ph}>
                      {ph}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={ckTitle}
                  onChange={(e) => setCkTitle(e.target.value)}
                  placeholder="Adicionar tarefa pré-evento..."
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={ckResp}
                  onChange={(e) => setCkResp(e.target.value)}
                  placeholder="Responsável"
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-lg bg-[#0099E5] px-3 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Adicionar</span>
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
            {ev.checklistItems.map((item) => (
              <label
                key={item.id}
                className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-[#F4F7FA] dark:hover:bg-slate-800/50"
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={item.completed}
                    onChange={(e) => handleToggleChecklist(item.id, e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#0099E5]"
                  />
                  <div>
                    <p
                      className={`text-xs font-medium ${
                        item.completed
                          ? 'text-[#64748B] line-through dark:text-slate-500'
                          : 'text-[#0B1E38] dark:text-slate-100'
                      }`}
                    >
                      <span className="mr-1.5 font-mono font-bold text-[#0099E5]">{item.phase}</span>
                      {item.title}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      {item.dueDate ? `Prazo: ${formatDateBR(item.dueDate)}` : 'Sem prazo'}
                      {item.responsibleName ? ` · ${item.responsibleName}` : ''}
                      {item.completed && item.completedByName ? ` · Concluído por ${item.completedByName}` : ''}
                    </p>
                  </div>
                </div>
                <StatusBadge
                  label={item.completed ? 'Concluída' : 'Pendente'}
                  variant={item.completed ? 'success' : 'neutral'}
                />
              </label>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: 'cronograma',
      label: `Cronograma Dia D (${ev.timelineItems.length})`,
      content: (
        <div className="space-y-4">
          {canEdit && (
            <form onSubmit={handleAddTimeline} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] p-3 dark:border-slate-800 sm:grid-cols-12">
              <div className="sm:col-span-2">
                <input
                  type="time"
                  value={tlTime}
                  onChange={(e) => setTlTime(e.target.value)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={tlTitle}
                  onChange={(e) => setTlTitle(e.target.value)}
                  placeholder="Momento / serviço do roteiro..."
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={tlResp}
                  onChange={(e) => setTlResp(e.target.value)}
                  placeholder="Responsável"
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="number"
                  min={5}
                  max={720}
                  value={tlDuration}
                  onChange={(e) => setTlDuration(Number(e.target.value) || 30)}
                  placeholder="Min"
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-lg bg-[#0099E5] px-3 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Inserir</span>
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-[#E2E8F0] p-4 dark:border-slate-800">
              <Timeline events={timelineItems} />
            </div>
            <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
              {ev.timelineItems.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#F4F7FA] dark:hover:bg-slate-800/50"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={item.done}
                      onChange={(e) => handleToggleTimeline(item.id, e.target.checked)}
                      className="accent-[#10B981]"
                    />
                    <span className="font-mono font-bold tabular-nums text-[#0099E5]">{item.time}</span>
                    <span className={item.done ? 'line-through text-[#64748B]' : 'font-medium text-[#0B1E38] dark:text-slate-100'}>
                      {item.title}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#64748B]">{item.durationMinutes} min</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'convidados',
      label: `Convidados & Restrições (${ev.guests.length})`,
      content: (
        <div className="space-y-3">
          {canEdit && (
            <form onSubmit={handleAddGuest} className="grid grid-cols-1 gap-2 rounded-xl border border-[#E2E8F0] p-3 dark:border-slate-800 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="Nome completo do convidado..."
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <select
                  value={gAge}
                  onChange={(e) => setGAge(e.target.value as EventGuestAgeGroup)}
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="adulto">Adulto</option>
                  <option value="crianca">Criança</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={gTable}
                  onChange={(e) => setGTable(e.target.value)}
                  placeholder="Mesa / Grupo"
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={gDietary}
                  onChange={(e) => setGDietary(e.target.value)}
                  placeholder="Restrição alimentar"
                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="inline-flex min-h-[36px] w-full items-center justify-center gap-1 rounded-lg bg-[#0099E5] px-3 text-xs font-semibold text-white hover:bg-[#007AB8]"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Incluir</span>
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#64748B] dark:text-slate-400">
              {ev.guests.length} cadastrados · {dietaryGuests.length} com alerta alimentar para a cozinha
            </span>
            <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#0B1E38] dark:text-slate-200">
              <input
                type="checkbox"
                checked={onlyDietary}
                onChange={(e) => setOnlyDietary(e.target.checked)}
                className="accent-[#0099E5]"
              />
              <span>Mostrar apenas restrições alimentares</span>
            </label>
          </div>

          {displayedGuests.length === 0 ? (
            <EmptyState
              illustration="calendar"
              title="Nenhum convidado listado"
              description="Cadastre convidados para acompanhar confirmações (RSVP), recepção e restrições alimentares para a cozinha."
            />
          ) : (
            <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
              {displayedGuests.map((guest) => (
                <div
                  key={guest.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
                      {guest.name}{' '}
                      <span className="font-normal text-[#64748B]">
                        · {guest.ageGroup === 'crianca' ? 'Criança' : 'Adulto'}
                        {guest.tableLabel ? ` · Mesa ${guest.tableLabel}` : ''}
                      </span>
                    </p>
                    {guest.dietaryNotes && (
                      <p className="mt-0.5 font-semibold text-amber-700 dark:text-amber-400">
                        Alerta cozinha: {guest.dietaryNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      disabled={!canEdit}
                      value={guest.rsvpStatus}
                      onChange={(e) =>
                        handleUpdateGuest(guest.id, {
                          rsvpStatus: e.target.value as EventGuestRsvpStatus,
                        })
                      }
                      className="rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-950"
                    >
                      {EVENT_GUEST_RSVP_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {EVENT_GUEST_RSVP_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#E2E8F0] px-2 py-1 text-[11px] dark:border-slate-800">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={guest.checkedIn}
                        onChange={(e) =>
                          handleUpdateGuest(guest.id, { checkedIn: e.target.checked })
                        }
                        className="accent-[#10B981]"
                      />
                      <span>Check-in</span>
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleRemoveGuest(guest.id)}
                        title="Remover convidado"
                        className="rounded p-1 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'vinculos',
      label: 'Vínculos & Anexos',
      content: (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-[#E2E8F0] p-3.5 text-xs dark:border-slate-800">
              <p className="font-bold text-[#0B1E38] dark:text-slate-100">
                Contratos do Evento ({detail.linkedContracts?.length ?? 0})
              </p>
              {!detail.linkedContracts || detail.linkedContracts.length === 0 ? (
                <p className="mt-1.5 text-[#64748B] dark:text-slate-400">
                  Nenhum contrato emitido ainda para esta festa (emita em Clientes e Contratos → Contratos de Eventos).
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {detail.linkedContracts.map((ctr) => (
                    <li key={ctr.id} className="flex justify-between gap-2">
                      <span className="truncate">{ctr.code} (v{ctr.version}) · {ctr.title}</span>
                      <span className="shrink-0 font-semibold tabular-nums">
                        {formatBRL(ctr.finalAmountCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-3.5 text-xs dark:border-slate-800">
              <p className="font-bold text-[#0B1E38] dark:text-slate-100">
                Requisições de Estoque ({detail.linkedRequisitions.length})
              </p>
              {detail.linkedRequisitions.length === 0 ? (
                <p className="mt-1.5 text-[#64748B] dark:text-slate-400">
                  Nenhuma requisição de insumos vinculada a este evento ainda (crie em Cardápios e Estoque → Insumos e Estoque).
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {detail.linkedRequisitions.map((req) => (
                    <li key={req.id} className="flex justify-between">
                      <span>{req.code} · {req.eventTitle}</span>
                      <span className="font-semibold">{req.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-[#E2E8F0] p-3.5 text-xs dark:border-slate-800">
              <p className="font-bold text-[#0B1E38] dark:text-slate-100">
                Lançamentos Financeiros ({detail.linkedFinanceEntries.length})
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                Centro de custo: {ev.costCenter ? `${ev.costCenter.code} · ${ev.costCenter.name}` : 'Não vinculado'}
              </p>
              {detail.linkedFinanceEntries.length === 0 ? (
                <p className="mt-1.5 text-[#64748B] dark:text-slate-400">
                  Nenhum título financeiro vinculado ainda a este centro de custo.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {detail.linkedFinanceEntries.map((fin) => (
                    <li key={fin.id} className="flex justify-between">
                      <span>{fin.code} · {fin.title}</span>
                      <span className="font-semibold tabular-nums">{formatBRL(fin.totalAmountCents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <AttachmentManager
            entityType="BuffetEvent"
            entityId={ev.id}
            canCreate={canEdit}
            canDelete={canDelete || canEdit}
          />
        </div>
      ),
    },
  ];

  // Mantém referência para futura checagem de override caso haja aprovação de conflito em status
  void canApproveConflicts;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <ClipboardCheck className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                  {ev.code} · {ev.title}
                </h2>
                <StatusBadge
                  label={EVENT_STATUS_LABELS[ev.status]}
                  variant={statusToBadgeVariant(ev.status)}
                />
              </div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {ev.eventType} · {formatDateBR(ev.eventDate)} ({ev.startTime}–{ev.endTime}) · {ev.client.fullName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canEdit && sourceRow && (
              <button
                type="button"
                onClick={() => onEdit(sourceRow)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5 text-[#0099E5]" aria-hidden="true" />
                <span>Editar</span>
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Excluir</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes do evento"
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-5">
          <Tabs items={tabs} activeId={subTab} onChange={setSubTab} fillViewport />
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        title="Excluir evento da agenda?"
        description={`O evento ${ev.code} ("${ev.title}") será removido logicamente e liberará a data na agenda.`}
        confirmLabel="Confirmar exclusão"
        danger
        onCancel={() => setDeleteOpen(false)}
        onConfirm={handleDeleteEvent}
      />
    </div>
  );
}
