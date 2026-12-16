import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CRM_INTERACTION_TYPES,
  CRM_INTERACTION_TYPE_LABELS,
  CRM_LOSS_REASONS,
  CRM_STAGES,
  CRM_STAGE_LABELS,
  CRM_TASTING_STATUSES,
  CRM_TASTING_STATUS_LABELS,
  CRM_TEMPERATURE_LABELS,
  buildWhatsAppFollowUpLink,
  formatBRL,
  formatDateBR,
  type CrmInteractionType,
  type CrmStage,
  type CrmTastingStatus,
} from '@zinc/shared';
import {
  AlertTriangle,
  CalendarCheck,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  MessageCircle,
  Send,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import { AttachmentManager } from '../attachments/AttachmentManager';
import {
  ConfirmDialog,
  DatePicker,
  FormField,
  Skeleton,
  StatusBadge,
  Tabs,
  useToast,
} from '../ui';
import type { CrmLeadDetailResponse } from './types';

interface CrmLeadDetailModalProps {
  leadId: string | null;
  onClose: () => void;
  onEditRequested: (lead: CrmLeadDetailResponse['item']) => void;
  onChanged: () => void;
}

function temperatureVariant(temp: string) {
  if (temp === 'quente') return 'danger' as const;
  if (temp === 'morno') return 'warning' as const;
  return 'neutral' as const;
}

function stageVariant(stage: CrmStage) {
  if (stage === 'fechado_ganho') return 'success' as const;
  if (stage === 'perdido') return 'danger' as const;
  if (stage === 'degustacao_agendada' || stage === 'negociacao') return 'warning' as const;
  return 'info' as const;
}

export function CrmLeadDetailModal({
  leadId,
  onClose,
  onEditRequested,
  onChanged,
}: CrmLeadDetailModalProps) {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canEdit = hasPermission('crm:edit');
  const canDelete = hasPermission('crm:delete');
  const canCreateProposal = hasPermission('proposals:create');
  const canCreateEvent = hasPermission('events:create');

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<CrmLeadDetailResponse | null>(null);
  const [activeTab, setActiveTab] = useState('historico');
  const [errorMessage, setErrorMessage] = useState('');

  // Nova interação / follow-up
  const [intType, setIntType] = useState<CrmInteractionType>('whatsapp');
  const [intSubject, setIntSubject] = useState('');
  const [intSummary, setIntSummary] = useState('');
  const [intNextDate, setIntNextDate] = useState('');
  const [intNextNote, setIntNextNote] = useState('');
  const [savingInt, setSavingInt] = useState(false);

  // Degustação
  const [tastDate, setTastDate] = useState('');
  const [tastTime, setTastTime] = useState('18:30');
  const [tastLocation, setTastLocation] = useState('Salão Principal ZiNC Buffet');
  const [tastGuests, setTastGuests] = useState(2);
  const [tastMenuNotes, setTastMenuNotes] = useState('');
  const [tastStatus, setTastStatus] = useState<CrmTastingStatus>('agendada');
  const [savingTast, setSavingTast] = useState(false);

  // Conversão
  const [convMode, setConvMode] = useState<
    'client_and_proposal' | 'client_and_event' | 'client_only'
  >('client_and_proposal');
  const [convCreateAgenda, setConvCreateAgenda] = useState(true);
  const [convEventDate, setConvEventDate] = useState('');
  const [convStartTime, setConvStartTime] = useState('19:00');
  const [convEndTime, setConvEndTime] = useState('23:30');
  const [convEventStatus, setConvEventStatus] = useState<'pre_reserva' | 'confirmado'>(
    'pre_reserva',
  );
  const [convProposalTitle, setConvProposalTitle] = useState('');
  const [converting, setConverting] = useState(false);

  // Perda / Exclusão
  const [lossDialogOpen, setLossDialogOpen] = useState(false);
  const [lossReasonPick, setLossReasonPick] = useState<string>(CRM_LOSS_REASONS[0]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const applyDetailPayload = useCallback((res: CrmLeadDetailResponse) => {
    setDetail(res);
    const l = res.item;
    setIntNextDate(l.nextFollowUpDate);
    setIntNextNote(l.nextFollowUpNote);
    setTastDate(l.tastingDate);
    setTastTime(l.tastingTime || '18:30');
    setTastLocation(l.tastingLocation || l.venueName || 'Salão Principal ZiNC Buffet');
    setTastGuests(l.tastingGuestsCount || 2);
    setTastMenuNotes(l.tastingMenuNotes);
    setTastStatus(l.tastingStatus === 'nenhuma' ? 'agendada' : l.tastingStatus);
    setConvEventDate(l.preferredDate);
    setConvStartTime(l.preferredStartTime || '19:00');
    setConvEndTime(l.preferredEndTime || '23:30');
    setConvProposalTitle(`Orçamento — ${l.title}`);
    setConvCreateAgenda(Boolean(l.preferredDate) && !l.convertedEventId);
  }, []);

  const loadDetail = useCallback(async () => {
    if (!leadId) return;
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await apiFetch<CrmLeadDetailResponse>(`/api/v1/crm/leads/${leadId}`);
      applyDetailPayload(res);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Erro ao carregar detalhes do atendimento.',
      );
    } finally {
      setLoading(false);
    }
  }, [leadId, applyDetailPayload]);

  useEffect(() => {
    if (!leadId) return;
    let active = true;
    apiFetch<CrmLeadDetailResponse>(`/api/v1/crm/leads/${leadId}`)
      .then((res) => {
        if (!active) return;
        applyDetailPayload(res);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof ApiClientError ? err.message : 'Erro ao carregar detalhes do atendimento.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [leadId, applyDetailPayload]);

  if (!leadId) return null;

  const lead = detail?.item ?? null;
  const dateCheck = detail?.dateAvailability;

  const whatsAppSuggestedMessage = lead
    ? `Olá, ${lead.contactName}! Aqui é da equipe do ZiNC Buffet sobre "${lead.title}" (${
        lead.preferredDate ? formatDateBR(lead.preferredDate) : 'data a confirmar'
      }, ${lead.guestCount} convidados). Podemos avançar com os detalhes do seu orçamento?`
    : '';
  const whatsAppUrl = lead
    ? buildWhatsAppFollowUpLink(lead.whatsapp || lead.phone, whatsAppSuggestedMessage)
    : '';

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(whatsAppSuggestedMessage);
      showToast({ title: 'Mensagem de retorno copiada.', tone: 'success' });
    } catch {
      showToast({ title: 'Não foi possível copiar automaticamente.', tone: 'warning' });
    }
  };

  const handleMoveStage = async (nextStage: CrmStage) => {
    if (!lead) return;
    if (nextStage === 'perdido') {
      setLossDialogOpen(true);
      return;
    }
    try {
      await apiFetch(`/api/v1/crm/leads/${lead.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      showToast({
        title: `Etapa alterada para "${CRM_STAGE_LABELS[nextStage]}".`,
        tone: 'success',
      });
      await loadDetail();
      onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao atualizar etapa.',
        tone: 'error',
      });
    }
  };

  const handleConfirmLoss = async () => {
    if (!lead) return;
    try {
      await apiFetch(`/api/v1/crm/leads/${lead.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: 'perdido', lossReason: lossReasonPick }),
      });
      setLossDialogOpen(false);
      showToast({ title: 'Atendimento marcado como perdido.', tone: 'info' });
      await loadDetail();
      onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao marcar perda.',
        tone: 'error',
      });
    }
  };

  const handleAddInteraction = async (e: FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setSavingInt(true);
    try {
      await apiFetch(`/api/v1/crm/leads/${lead.id}/interactions`, {
        method: 'POST',
        body: JSON.stringify({
          interactionType: intType,
          subject: intSubject,
          summary: intSummary,
          nextFollowUpDate: intNextDate,
          nextFollowUpNote: intNextNote,
        }),
      });
      setIntSubject('');
      setIntSummary('');
      showToast({ title: 'Atendimento registrado no histórico.', tone: 'success' });
      await loadDetail();
      onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao registrar interação.',
        tone: 'error',
      });
    } finally {
      setSavingInt(false);
    }
  };

  const handleSaveTasting = async (e: FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setSavingTast(true);
    try {
      await apiFetch(`/api/v1/crm/leads/${lead.id}/tasting`, {
        method: 'POST',
        body: JSON.stringify({
          tastingDate: tastDate,
          tastingTime: tastTime,
          tastingLocation: tastLocation,
          tastingGuestsCount: tastGuests,
          tastingMenuNotes: tastMenuNotes,
          tastingStatus: tastStatus,
        }),
      });
      showToast({ title: 'Degustação salva com sucesso.', tone: 'success' });
      await loadDetail();
      onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao salvar degustação.',
        tone: 'error',
      });
    } finally {
      setSavingTast(false);
    }
  };

  const handleConvert = async (e: FormEvent) => {
    e.preventDefault();
    if (!lead) return;
    setConverting(true);
    try {
      const res = await apiFetch<{
        convertedEventCode: string;
        convertedProposalCode: string;
        clientCreated: boolean;
      }>(`/api/v1/crm/leads/${lead.id}/convert`, {
        method: 'POST',
        body: JSON.stringify({
          mode: convMode,
          createAgendaEvent: convMode === 'client_and_event' || convCreateAgenda,
          eventDate: convEventDate,
          startTime: convStartTime,
          endTime: convEndTime,
          eventStatus: convEventStatus,
          proposalTitle: convProposalTitle,
        }),
      });
      const summaryParts = [
        res.clientCreated ? 'Cliente criado' : 'Cliente vinculado',
        res.convertedProposalCode ? `Proposta ${res.convertedProposalCode}` : '',
        res.convertedEventCode ? `Agenda ${res.convertedEventCode}` : '',
      ].filter(Boolean);
      showToast({
        title: summaryParts.join(' · '),
        tone: 'success',
      });
      await loadDetail();
      onChanged();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao converter atendimento.',
        tone: 'error',
      });
    } finally {
      setConverting(false);
    }
  };

  const handleDeleteLead = async () => {
    if (!lead) return;
    try {
      await apiFetch(`/api/v1/crm/leads/${lead.id}`, { method: 'DELETE' });
      showToast({ title: 'Atendimento removido.', tone: 'success' });
      setDeleteConfirmOpen(false);
      onChanged();
      onClose();
    } catch (err) {
      showToast({
        title: err instanceof ApiClientError ? err.message : 'Erro ao remover atendimento.',
        tone: 'error',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={lead ? `${lead.code} — ${lead.title}` : 'Detalhes do atendimento'}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0 space-y-1">
            {lead ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#64748B] dark:text-slate-400">
                    {lead.code}
                  </span>
                  <StatusBadge
                    label={CRM_STAGE_LABELS[lead.stage]}
                    variant={stageVariant(lead.stage)}
                  />
                  <StatusBadge
                    label={CRM_TEMPERATURE_LABELS[lead.temperature]}
                    variant={temperatureVariant(lead.temperature)}
                  />
                </div>
                <h3 className="truncate text-base font-bold text-[#0B1E38] dark:text-slate-50">
                  {lead.title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  {lead.contactName}
                  {lead.whatsapp || lead.phone ? ` · ${lead.whatsapp || lead.phone}` : ''}
                  {lead.preferredDate ? ` · ${formatDateBR(lead.preferredDate)}` : ''}
                  {` · ${lead.guestCount} convidados`}
                  {lead.estimatedBudgetCents > 0
                    ? ` · Estimativa ${formatBRL(lead.estimatedBudgetCents)}`
                    : ''}
                </p>
              </>
            ) : (
              <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
                Carregando atendimento...
              </h3>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {lead && canEdit && (
              <button
                type="button"
                onClick={() => onEditRequested(lead)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Editar</span>
              </button>
            )}
            {lead && canDelete && (
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 whitespace-nowrap dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Excluir</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] hover:text-[#0B1E38] dark:hover:bg-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-5">
          {errorMessage && (
            <div
              role="alert"
              className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {errorMessage}
            </div>
          )}

          {loading || !lead ? (
            <div className="space-y-3">
              <Skeleton className="h-12 w-full rounded-lg" />
              <Skeleton className="h-48 w-full rounded-lg" />
            </div>
          ) : (
            <Tabs
              activeId={activeTab}
              onChange={setActiveTab}
              items={[
                {
                  id: 'historico',
                  label: `Atendimento e Histórico (${lead.interactions.length})`,
                  content: (
                    <div className="space-y-5">
                      {/* Barra de movimentação rápida + WhatsApp */}
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#0B1E38] dark:text-slate-200">
                            Etapa do funil:
                          </span>
                          <select
                            aria-label="Mover etapa do funil"
                            disabled={!canEdit}
                            value={lead.stage}
                            onChange={(e) => handleMoveStage(e.target.value as CrmStage)}
                            className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                          >
                            {CRM_STAGES.map((st) => (
                              <option key={st} value={st}>
                                {CRM_STAGE_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleCopyWhatsApp}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copiar msg WhatsApp</span>
                          </button>
                          {whatsAppUrl && (
                            <a
                              href={whatsAppUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1 text-xs font-semibold text-white hover:bg-[#15803D] whitespace-nowrap"
                            >
                              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Abrir WhatsApp</span>
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Checagem ao vivo de disponibilidade na Agenda */}
                      {dateCheck?.checked && (
                        <div
                          className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                            dateCheck.hasBlockingConflict
                              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300'
                              : dateCheck.hasWarnings
                                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {dateCheck.hasBlockingConflict ? (
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            )}
                            <div className="space-y-1">
                              <p className="font-semibold">
                                {dateCheck.hasBlockingConflict
                                  ? `Conflito de espaço/horário detectado na Agenda em ${formatDateBR(
                                      dateCheck.eventDate,
                                    )}:`
                                  : dateCheck.hasWarnings
                                    ? `Data com outro evento simultâneo no ZiNC Buffet (${formatDateBR(
                                        dateCheck.eventDate,
                                      )}):`
                                    : `Data ${formatDateBR(
                                        dateCheck.eventDate,
                                      )} (${lead.preferredStartTime}–${
                                        lead.preferredEndTime
                                      }) livre na Agenda do ZiNC Buffet.`}
                              </p>
                              {dateCheck.conflicts.map((c, idx) => (
                                <p key={`${c.otherEventCode}-${idx}`}>{c.message}</p>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Registro de nova interação */}
                      {canEdit && (
                        <form
                          onSubmit={handleAddInteraction}
                          className="space-y-3 rounded-lg border border-[#E2E8F0] p-4 dark:border-slate-800"
                        >
                          <h4 className="text-xs font-bold uppercase tracking-wide text-[#0B1E38] dark:text-slate-200">
                            Registrar novo atendimento / retorno
                          </h4>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <FormField label="Canal" htmlFor="crm-int-type">
                              <select
                                id="crm-int-type"
                                value={intType}
                                onChange={(e) => setIntType(e.target.value as CrmInteractionType)}
                                className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              >
                                {CRM_INTERACTION_TYPES.map((t) => (
                                  <option key={t} value={t}>
                                    {CRM_INTERACTION_TYPE_LABELS[t]}
                                  </option>
                                ))}
                              </select>
                            </FormField>

                            <div className="sm:col-span-2">
                              <FormField label="Assunto *" htmlFor="crm-int-subject">
                                <input
                                  id="crm-int-subject"
                                  required
                                  type="text"
                                  placeholder="Ex.: Cliente pediu ajustes no cardápio e confirmou visita"
                                  value={intSubject}
                                  onChange={(e) => setIntSubject(e.target.value)}
                                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                              </FormField>
                            </div>
                          </div>

                          <FormField label="Resumo da conversa *" htmlFor="crm-int-summary">
                            <textarea
                              id="crm-int-summary"
                              required
                              rows={2}
                              value={intSummary}
                              onChange={(e) => setIntSummary(e.target.value)}
                              className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <FormField label="Agendar próximo retorno" htmlFor="crm-int-next-date">
                              <DatePicker
                                value={intNextDate}
                                onChange={setIntNextDate}
                                ariaLabel="Próximo retorno"
                              />
                            </FormField>
                            <div className="sm:col-span-2">
                              <FormField label="Ação combinada para o retorno" htmlFor="crm-int-next-note">
                                <input
                                  id="crm-int-next-note"
                                  type="text"
                                  value={intNextNote}
                                  onChange={(e) => setIntNextNote(e.target.value)}
                                  className="min-h-[36px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                              </FormField>
                            </div>
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={savingInt}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60 whitespace-nowrap"
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{savingInt ? 'Registrando...' : 'Registrar atendimento'}</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Linha do tempo */}
                      <div className="space-y-2.5">
                        <h4 className="text-xs font-bold uppercase tracking-wide text-[#0B1E38] dark:text-slate-200">
                          Histórico de contatos
                        </h4>
                        {lead.interactions.length === 0 ? (
                          <p className="text-xs text-[#64748B] dark:text-slate-400">
                            Nenhuma interação registrada ainda.
                          </p>
                        ) : (
                          <div className="divide-y divide-[#E2E8F0] rounded-lg border border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
                            {lead.interactions.map((item) => (
                              <div key={item.id} className="space-y-1 p-3.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-[#0B1E38] dark:text-slate-100">
                                    {item.subject}
                                  </p>
                                  <span className="text-[11px] text-[#64748B] tabular-nums dark:text-slate-400">
                                    {CRM_INTERACTION_TYPE_LABELS[item.interactionType]} ·{' '}
                                    {item.occurredDate ? formatDateBR(item.occurredDate) : ''}{' '}
                                    {item.occurredTime} · {item.createdByName || 'Equipe'}
                                  </span>
                                </div>
                                <p className="text-xs text-[#475569] dark:text-slate-300">
                                  {item.summary}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ),
                },
                {
                  id: 'degustacao',
                  label: 'Degustação',
                  content: (
                    <form onSubmit={handleSaveTasting} className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                        <div className="flex items-center gap-2 text-xs text-[#0B1E38] dark:text-slate-200">
                          <Utensils className="h-4 w-4 text-[#0099E5]" aria-hidden="true" />
                          <span>
                            Situação atual:{' '}
                            <strong>{CRM_TASTING_STATUS_LABELS[lead.tastingStatus]}</strong>
                            {lead.tastingDate
                              ? ` · ${formatDateBR(lead.tastingDate)} às ${lead.tastingTime}`
                              : ''}
                          </span>
                        </div>
                        {canEdit && lead.tastingDate && lead.tastingStatus === 'agendada' && (
                          <button
                            type="button"
                            onClick={() => setTastStatus('realizada')}
                            className="min-h-[32px] rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                          >
                            Marcar como realizada
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <FormField label="Data da degustação *" htmlFor="crm-tast-date">
                          <DatePicker
                            value={tastDate}
                            onChange={setTastDate}
                            ariaLabel="Data da degustação"
                          />
                        </FormField>

                        <FormField label="Horário *" htmlFor="crm-tast-time">
                          <input
                            id="crm-tast-time"
                            required
                            type="time"
                            value={tastTime}
                            onChange={(e) => setTastTime(e.target.value)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <FormField label="Pessoas confirmadas" htmlFor="crm-tast-guests">
                          <input
                            id="crm-tast-guests"
                            type="number"
                            min={1}
                            max={30}
                            value={tastGuests}
                            onChange={(e) =>
                              setTastGuests(Math.max(1, Number(e.target.value) || 2))
                            }
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                        </FormField>

                        <div className="sm:col-span-2">
                          <FormField label="Local / Salão" htmlFor="crm-tast-loc">
                            <input
                              id="crm-tast-loc"
                              type="text"
                              value={tastLocation}
                              onChange={(e) => setTastLocation(e.target.value)}
                              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                            />
                          </FormField>
                        </div>

                        <FormField label="Situação" htmlFor="crm-tast-status">
                          <select
                            id="crm-tast-status"
                            value={tastStatus}
                            onChange={(e) => setTastStatus(e.target.value as CrmTastingStatus)}
                            className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          >
                            {CRM_TASTING_STATUSES.filter((s) => s !== 'nenhuma').map((s) => (
                              <option key={s} value={s}>
                                {CRM_TASTING_STATUS_LABELS[s]}
                              </option>
                            ))}
                          </select>
                        </FormField>
                      </div>

                      <FormField
                        label="Pratos selecionados / restrições para degustação"
                        htmlFor="crm-tast-menu"
                      >
                        <textarea
                          id="crm-tast-menu"
                          rows={3}
                          placeholder="Ex.: Risoto de funghi, filé ao molho madeira, coxinha gourmet e opção sem lactose para a noiva."
                          value={tastMenuNotes}
                          onChange={(e) => setTastMenuNotes(e.target.value)}
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </FormField>

                      {canEdit && (
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={savingTast}
                            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                          >
                            <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                            <span>{savingTast ? 'Salvando...' : 'Salvar degustação'}</span>
                          </button>
                        </div>
                      )}
                    </form>
                  ),
                },
                {
                  id: 'converter',
                  label: 'Converter em Proposta / Agenda',
                  content: (
                    <div className="space-y-4">
                      {/* Vínculos já existentes */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-lg border border-[#E2E8F0] p-3 dark:border-slate-800">
                          <p className="text-[11px] font-medium text-[#64748B]">Cliente vinculado</p>
                          <p className="mt-1 text-xs font-bold text-[#0B1E38] dark:text-slate-100">
                            {lead.client ? lead.client.fullName : 'Ainda não criado'}
                          </p>
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] p-3 dark:border-slate-800">
                          <p className="text-[11px] font-medium text-[#64748B]">
                            Proposta comercial
                          </p>
                          {lead.convertedProposal ? (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                navigate('/clientes?aba=propostas');
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#0099E5] hover:underline"
                            >
                              <span>{lead.convertedProposal.code}</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : (
                            <p className="mt-1 text-xs font-semibold text-[#64748B]">Pendente</p>
                          )}
                        </div>
                        <div className="rounded-lg border border-[#E2E8F0] p-3 dark:border-slate-800">
                          <p className="text-[11px] font-medium text-[#64748B]">Agenda de Festas</p>
                          {lead.convertedEvent ? (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                navigate('/eventos?aba=agenda');
                              }}
                              className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#0099E5] hover:underline"
                            >
                              <span>
                                {lead.convertedEvent.code} ({formatDateBR(lead.convertedEvent.eventDate)})
                              </span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : (
                            <p className="mt-1 text-xs font-semibold text-[#64748B]">Pendente</p>
                          )}
                        </div>
                      </div>

                      {canEdit && (
                        <form
                          onSubmit={handleConvert}
                          className="space-y-4 rounded-lg border border-[#E2E8F0] p-4 dark:border-slate-800"
                        >
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <FormField label="Destino da conversão" htmlFor="crm-conv-mode">
                              <select
                                id="crm-conv-mode"
                                value={convMode}
                                onChange={(e) =>
                                  setConvMode(
                                    e.target.value as
                                      | 'client_and_proposal'
                                      | 'client_and_event'
                                      | 'client_only',
                                  )
                                }
                                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                              >
                                {canCreateProposal && !lead.convertedProposalId && (
                                  <option value="client_and_proposal">
                                    Criar Cliente + Gerar Proposta Comercial (PROP)
                                  </option>
                                )}
                                {canCreateEvent && !lead.convertedEventId && (
                                  <option value="client_and_event">
                                    Criar Cliente + Reservar na Agenda de Festas (EVT)
                                  </option>
                                )}
                                <option value="client_only">Somente cadastrar/vincular Cliente</option>
                              </select>
                            </FormField>

                            {convMode === 'client_and_proposal' && (
                              <FormField label="Título da proposta gerada" htmlFor="crm-conv-prop-title">
                                <input
                                  id="crm-conv-prop-title"
                                  type="text"
                                  value={convProposalTitle}
                                  onChange={(e) => setConvProposalTitle(e.target.value)}
                                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                              </FormField>
                            )}
                          </div>

                          {convMode === 'client_and_proposal' &&
                            canCreateEvent &&
                            !lead.convertedEventId && (
                              <label className="flex items-center gap-2 text-xs font-medium text-[#0B1E38] dark:text-slate-200">
                                <input
                                  type="checkbox"
                                  checked={convCreateAgenda}
                                  onChange={(e) => setConvCreateAgenda(e.target.checked)}
                                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#0099E5]"
                                />
                                <span>
                                  Também criar pré-reserva simultânea na Agenda de Festas
                                </span>
                              </label>
                            )}

                          {(convMode === 'client_and_event' ||
                            (convMode === 'client_and_proposal' && convCreateAgenda)) && (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                              <FormField label="Data da festa *" htmlFor="crm-conv-date">
                                <DatePicker
                                  value={convEventDate}
                                  onChange={setConvEventDate}
                                  ariaLabel="Data do evento para conversão"
                                />
                              </FormField>
                              <FormField label="Início" htmlFor="crm-conv-start">
                                <input
                                  id="crm-conv-start"
                                  type="time"
                                  value={convStartTime}
                                  onChange={(e) => setConvStartTime(e.target.value)}
                                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                              </FormField>
                              <FormField label="Término" htmlFor="crm-conv-end">
                                <input
                                  id="crm-conv-end"
                                  type="time"
                                  value={convEndTime}
                                  onChange={(e) => setConvEndTime(e.target.value)}
                                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                />
                              </FormField>
                              <FormField label="Situação na Agenda" htmlFor="crm-conv-ev-status">
                                <select
                                  id="crm-conv-ev-status"
                                  value={convEventStatus}
                                  onChange={(e) =>
                                    setConvEventStatus(
                                      e.target.value as 'pre_reserva' | 'confirmado',
                                    )
                                  }
                                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                                >
                                  <option value="pre_reserva">Pré-reserva (5 dias)</option>
                                  <option value="confirmado">Confirmado</option>
                                </select>
                              </FormField>
                            </div>
                          )}

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={converting}
                              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
                            >
                              {converting ? 'Convertendo...' : 'Executar conversão'}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  ),
                },
                {
                  id: 'anexos',
                  label: 'Anexos e Referências',
                  content: (
                    <AttachmentManager
                      entityType="CrmLead"
                      entityId={lead.id}
                      canCreate={canEdit}
                      canDelete={canDelete}
                    />
                  ),
                },
              ]}
            />
          )}
        </div>
      </div>

      {/* Modal motivo da perda */}
      {lossDialogOpen && lead && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar motivo da perda"
        >
          <div className="w-full max-w-md space-y-4 rounded-[12px] border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h4 className="text-sm font-bold text-[#0B1E38] dark:text-slate-50">
              Encerrar atendimento como Perdido
            </h4>
            <FormField label="Motivo principal *" htmlFor="crm-loss-pick">
              <select
                id="crm-loss-pick"
                value={lossReasonPick}
                onChange={(e) => setLossReasonPick(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CRM_LOSS_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </FormField>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLossDialogOpen(false)}
                className="min-h-[36px] rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-semibold text-[#0B1E38] dark:border-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmLoss}
                className="min-h-[36px] rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                Confirmar perda
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Excluir atendimento?"
        description={
          lead
            ? `O atendimento "${lead.code} — ${lead.title}" será removido do funil comercial do ZiNC Buffet.`
            : ''
        }
        confirmLabel="Excluir atendimento"
        danger
        onConfirm={handleDeleteLead}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
