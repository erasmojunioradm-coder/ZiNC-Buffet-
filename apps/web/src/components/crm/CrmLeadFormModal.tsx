import { useState, type FormEvent } from 'react';
import {
  CRM_LOSS_REASONS,
  CRM_ORIGINS,
  CRM_STAGES,
  CRM_STAGE_LABELS,
  CRM_TEMPERATURES,
  CRM_TEMPERATURE_LABELS,
  EVENT_TYPES,
  EVENT_VENUE_MODES,
  EVENT_VENUE_MODE_LABELS,
  type CrmStage,
  type CrmTemperature,
  type EventVenueMode,
} from '@zinc/shared';
import { X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { DatePicker, FormField, MoneyInput, useToast } from '../ui';
import type {
  CrmClientOption,
  CrmConsultantOption,
  CrmLeadDetailResponse,
  CrmPackageOption,
  CrmVenueOption,
} from './types';

interface CrmLeadFormModalProps {
  open: boolean;
  editingLead?: CrmLeadDetailResponse['item'] | null;
  clients: CrmClientOption[];
  consultants: CrmConsultantOption[];
  venues: CrmVenueOption[];
  packages: CrmPackageOption[];
  onClose: () => void;
  onSaved: (leadId: string) => void;
}

export function CrmLeadFormModal({
  open,
  editingLead,
  clients,
  consultants,
  venues,
  packages,
  onClose,
  onSaved,
}: CrmLeadFormModalProps) {
  const { showToast } = useToast();

  const [title, setTitle] = useState(editingLead?.title ?? '');
  const [contactName, setContactName] = useState(editingLead?.contactName ?? '');
  const [whatsapp, setWhatsapp] = useState(
    editingLead ? editingLead.whatsapp || editingLead.phone : '',
  );
  const [phone] = useState(editingLead?.phone ?? '');
  const [email, setEmail] = useState(editingLead?.email ?? '');
  const [origin, setOrigin] = useState<string>(editingLead?.origin || 'WhatsApp');
  const [eventType, setEventType] = useState<string>(
    editingLead?.eventType || 'Aniversário Infantil',
  );
  const [preferredDate, setPreferredDate] = useState(editingLead?.preferredDate ?? '');
  const [preferredStartTime, setPreferredStartTime] = useState(
    editingLead?.preferredStartTime || '19:00',
  );
  const [preferredEndTime, setPreferredEndTime] = useState(
    editingLead?.preferredEndTime || '23:30',
  );
  const [adultsCount, setAdultsCount] = useState(editingLead?.adultsCount ?? 80);
  const [childrenCount, setChildrenCount] = useState(editingLead?.childrenCount ?? 20);
  const [estimatedBudgetCents, setEstimatedBudgetCents] = useState(
    editingLead?.estimatedBudgetCents ?? 0,
  );
  const [temperature, setTemperature] = useState<CrmTemperature>(
    editingLead?.temperature ?? 'quente',
  );
  const [stage, setStage] = useState<CrmStage>(editingLead?.stage ?? 'novo_contato');
  const [lossReason, setLossReason] = useState(editingLead?.lossReason ?? '');
  const [venueMode, setVenueMode] = useState<EventVenueMode>(
    editingLead?.venueMode || 'salao_proprio',
  );
  const [venueId, setVenueId] = useState(
    editingLead ? (editingLead.venueId ?? '') : (venues[0]?.id ?? ''),
  );
  const [venueName, setVenueName] = useState(
    editingLead ? editingLead.venueName || '' : (venues[0]?.name ?? 'Salão Principal ZiNC Buffet'),
  );
  const [packageId, setPackageId] = useState(editingLead?.packageId ?? '');
  const [consultantId, setConsultantId] = useState(
    editingLead ? (editingLead.consultantId ?? '') : (consultants[0]?.id ?? ''),
  );
  const [clientId, setClientId] = useState(editingLead?.clientId ?? '');
  const [nextFollowUpDate, setNextFollowUpDate] = useState(editingLead?.nextFollowUpDate ?? '');
  const [nextFollowUpNote, setNextFollowUpNote] = useState(editingLead?.nextFollowUpNote ?? '');
  const [notes, setNotes] = useState(editingLead?.notes ?? '');
  const [internalNotes, setInternalNotes] = useState(editingLead?.internalNotes ?? '');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!open) return null;

  const handlePackageChange = (nextPkgId: string) => {
    setPackageId(nextPkgId);
    const pkg = packages.find((p) => p.id === nextPkgId);
    if (pkg && (!editingLead || estimatedBudgetCents === 0)) {
      setEstimatedBudgetCents(
        adultsCount * pkg.basePricePerGuestCents + childrenCount * pkg.childPriceCents,
      );
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSaving(true);
    try {
      const payload = {
        title,
        contactName,
        phone: phone || whatsapp,
        whatsapp: whatsapp || phone,
        email,
        origin,
        eventType,
        preferredDate,
        preferredStartTime,
        preferredEndTime,
        adultsCount,
        childrenCount,
        estimatedBudgetCents,
        temperature,
        stage,
        lossReason: stage === 'perdido' ? lossReason : '',
        venueMode,
        venueId: venueId || null,
        venueName,
        packageId: packageId || null,
        consultantId: consultantId || null,
        clientId: clientId || null,
        nextFollowUpDate,
        nextFollowUpNote,
        tastingDate: editingLead?.tastingDate ?? '',
        tastingTime: editingLead?.tastingTime ?? '',
        tastingLocation: editingLead?.tastingLocation ?? '',
        tastingStatus: editingLead?.tastingStatus ?? 'nenhuma',
        tastingMenuNotes: editingLead?.tastingMenuNotes ?? '',
        tastingGuestsCount: editingLead?.tastingGuestsCount ?? 2,
        notes,
        internalNotes,
      };

      const res = editingLead
        ? await apiFetch<{ id: string }>(`/api/v1/crm/leads/${editingLead.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiFetch<{ id: string }>('/api/v1/crm/leads', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      showToast({
        title: editingLead ? 'Atendimento atualizado.' : 'Novo atendimento registrado no funil.',
        tone: 'success',
      });
      onSaved(res.id);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Erro ao salvar atendimento CRM.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1E38]/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={editingLead ? 'Editar atendimento CRM' : 'Novo atendimento CRM'}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-[#0B1E38] dark:text-slate-50">
              {editingLead ? `Editar ${editingLead.code}` : 'Novo Atendimento / Lead'}
            </h3>
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              Qualifique interessados em festas do ZiNC Buffet com data pretendida, cardápio e retorno agendado.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F1F5F9] hover:text-[#0B1E38] dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sm:col-span-2">
              <FormField label="Título da festa / oportunidade *" htmlFor="crm-title">
                <input
                  id="crm-title"
                  required
                  type="text"
                  placeholder="Ex.: Casamento Marina e Lucas — Sábado Noite"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] focus:border-[#0099E5] focus:outline-2 focus:outline-[#0099E5]/25 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            </div>

            <FormField label="Origem do contato" htmlFor="crm-origin">
              <select
                id="crm-origin"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CRM_ORIGINS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Nome do interessado *" htmlFor="crm-contact">
              <input
                id="crm-contact"
                required
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="WhatsApp / Celular" htmlFor="crm-whatsapp">
              <input
                id="crm-whatsapp"
                type="text"
                placeholder="(11) 99999-9999"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="E-mail" htmlFor="crm-email">
              <input
                id="crm-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Tipo de evento" htmlFor="crm-event-type">
              <select
                id="crm-event-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Temperatura" htmlFor="crm-temp">
              <select
                id="crm-temp"
                value={temperature}
                onChange={(e) => setTemperature(e.target.value as CrmTemperature)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CRM_TEMPERATURES.map((t) => (
                  <option key={t} value={t}>
                    {CRM_TEMPERATURE_LABELS[t]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Etapa do funil" htmlFor="crm-stage">
              <select
                id="crm-stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as CrmStage)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {CRM_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {CRM_STAGE_LABELS[s]}
                  </option>
                ))}
              </select>
            </FormField>

            {stage === 'perdido' && (
              <div className="sm:col-span-3">
                <FormField label="Motivo da perda *" htmlFor="crm-loss-reason">
                  <select
                    id="crm-loss-reason"
                    value={lossReason}
                    onChange={(e) => setLossReason(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Selecione o motivo...</option>
                    {CRM_LOSS_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            )}

            <FormField label="Data pretendida" htmlFor="crm-pref-date">
              <DatePicker
                value={preferredDate}
                onChange={setPreferredDate}
                ariaLabel="Data pretendida do evento"
              />
            </FormField>

            <FormField label="Início previsto" htmlFor="crm-start-time">
              <input
                id="crm-start-time"
                type="time"
                value={preferredStartTime}
                onChange={(e) => setPreferredStartTime(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Término previsto" htmlFor="crm-end-time">
              <input
                id="crm-end-time"
                type="time"
                value={preferredEndTime}
                onChange={(e) => setPreferredEndTime(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Adultos" htmlFor="crm-adults">
              <input
                id="crm-adults"
                type="number"
                min={0}
                max={5000}
                value={adultsCount}
                onChange={(e) => setAdultsCount(Math.max(0, Number(e.target.value) || 0))}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Crianças" htmlFor="crm-children">
              <input
                id="crm-children"
                type="number"
                min={0}
                max={5000}
                value={childrenCount}
                onChange={(e) => setChildrenCount(Math.max(0, Number(e.target.value) || 0))}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Orçamento estimado" htmlFor="crm-budget">
              <MoneyInput
                valueCents={estimatedBudgetCents}
                onChangeCents={setEstimatedBudgetCents}
              />
            </FormField>

            <FormField label="Pacote de interesse" htmlFor="crm-package">
              <select
                id="crm-package"
                value={packageId}
                onChange={(e) => handlePackageChange(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">A definir</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Formato do espaço" htmlFor="crm-venue-mode">
              <select
                id="crm-venue-mode"
                value={venueMode}
                onChange={(e) => setVenueMode(e.target.value as EventVenueMode)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {EVENT_VENUE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {EVENT_VENUE_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Salão / Local" htmlFor="crm-venue">
              <select
                id="crm-venue"
                value={venueId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setVenueId(nextId);
                  const found = venues.find((v) => v.id === nextId);
                  if (found) setVenueName(found.name);
                }}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Espaço externo / customizado</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.capacityGuests} lug.)
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Consultor responsável" htmlFor="crm-consultant">
              <select
                id="crm-consultant"
                value={consultantId}
                onChange={(e) => setConsultantId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Sem consultor atribuído</option>
                {consultants.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Cliente já cadastrado (opcional)" htmlFor="crm-client">
              <select
                id="crm-client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Novo contato (criar na conversão)</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Próximo retorno" htmlFor="crm-followup-date">
              <DatePicker
                value={nextFollowUpDate}
                onChange={setNextFollowUpDate}
                ariaLabel="Data do próximo retorno"
              />
            </FormField>
          </div>

          <FormField label="Lembrete para o próximo retorno" htmlFor="crm-followup-note">
            <input
              id="crm-followup-note"
              type="text"
              placeholder="Ex.: Enviar cardápio Kids atualizado e confirmar data da degustação"
              value={nextFollowUpNote}
              onChange={(e) => setNextFollowUpNote(e.target.value)}
              className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Preferências do evento / cardápio" htmlFor="crm-notes">
              <textarea
                id="crm-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Observações internas da equipe" htmlFor="crm-internal">
              <textarea
                id="crm-internal"
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8] disabled:opacity-60"
            >
              {saving ? 'Salvando...' : editingLead ? 'Salvar alterações' : 'Registrar atendimento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
