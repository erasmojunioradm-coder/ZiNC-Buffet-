import { useEffect, useState, type FormEvent } from 'react';
import {
  EVENT_STATUSES,
  EVENT_STATUS_LABELS,
  EVENT_TYPES,
  EVENT_VENUE_MODES,
  EVENT_VENUE_MODE_LABELS,
  formatBRL,
  getSaoPauloDateKey,
  shiftIsoDate,
  type BuffetEventStatus,
  type EventConflictItem,
  type EventVenueMode,
} from '@zinc/shared';
import { AlertTriangle, CalendarCheck2, X } from 'lucide-react';
import { apiFetch, ApiClientError } from '../../lib/api';
import { DatePicker, FormField, MoneyInput, useToast } from '../ui';
import type {
  BuffetEventRow,
  EventVenueRow,
  SimpleClientOption,
  SimpleConsultantOption,
  SimplePackageOption,
} from './types';

export interface EventFormModalProps {
  initialEvent: BuffetEventRow | null;
  initialDate?: string;
  venues: EventVenueRow[];
  clients: SimpleClientOption[];
  packages: SimplePackageOption[];
  consultants: SimpleConsultantOption[];
  canApproveConflicts: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function EventFormModal({
  initialEvent,
  initialDate,
  venues,
  clients,
  packages,
  consultants,
  canApproveConflicts,
  onClose,
  onSaved,
}: EventFormModalProps) {
  const { showToast } = useToast();
  const isEditing = Boolean(initialEvent);
  const today = getSaoPauloDateKey();

  const defaultVenue = venues.find((v) => v.isOwnSpace && v.active) ?? venues[0] ?? null;

  const [title, setTitle] = useState(initialEvent?.title ?? '');
  const [eventType, setEventType] = useState<string>(initialEvent?.eventType ?? EVENT_TYPES[0]);
  const [status, setStatus] = useState<BuffetEventStatus>(initialEvent?.status ?? 'confirmado');
  const [clientId, setClientId] = useState(initialEvent?.clientId ?? clients[0]?.id ?? '');
  const [consultantId, setConsultantId] = useState(initialEvent?.consultantId ?? '');
  const [packageId, setPackageId] = useState(initialEvent?.packageId ?? '');
  const [venueMode, setVenueMode] = useState<EventVenueMode>(
    initialEvent?.venueMode ?? 'salao_proprio',
  );
  const [venueId, setVenueId] = useState(initialEvent?.venueId ?? defaultVenue?.id ?? '');
  const [venueName, setVenueName] = useState(
    initialEvent?.venueName ?? defaultVenue?.name ?? 'Salão Principal ZiNC Buffet',
  );
  const [venueAddress, setVenueAddress] = useState(
    initialEvent?.venueAddress ?? defaultVenue?.address ?? '',
  );
  const [eventDate, setEventDate] = useState(
    initialEvent?.eventDate ?? initialDate ?? shiftIsoDate(today, 14),
  );
  const [startTime, setStartTime] = useState(initialEvent?.startTime ?? '19:00');
  const [endTime, setEndTime] = useState(initialEvent?.endTime ?? '23:30');
  const [setupMinutes, setSetupMinutes] = useState(initialEvent?.setupMinutes ?? 120);
  const [preReservationExpiresAt, setPreReservationExpiresAt] = useState(
    initialEvent?.preReservationExpiresAt ?? shiftIsoDate(today, 7),
  );
  const [adultsCount, setAdultsCount] = useState(initialEvent?.adultsCount ?? 80);
  const [childrenCount, setChildrenCount] = useState(initialEvent?.childrenCount ?? 20);
  const [staffPlannedCount, setStaffPlannedCount] = useState(
    initialEvent?.staffPlannedCount ?? 6,
  );
  const [honoreeName, setHonoreeName] = useState(initialEvent?.honoreeName ?? '');
  const [themeOrColors, setThemeOrColors] = useState(initialEvent?.themeOrColors ?? '');
  const [contractedAmountCents, setContractedAmountCents] = useState(
    initialEvent?.contractedAmountCents ?? 0,
  );
  const [menuNotes, setMenuNotes] = useState(initialEvent?.menuNotes ?? '');
  const [logisticsNotes, setLogisticsNotes] = useState(initialEvent?.logisticsNotes ?? '');
  const [internalNotes, setInternalNotes] = useState(initialEvent?.internalNotes ?? '');
  const [allowConflictOverride, setAllowConflictOverride] = useState(false);

  const [conflicts, setConflicts] = useState<EventConflictItem[]>([]);
  const [hasBlockingConflict, setHasBlockingConflict] = useState(false);
  const [saving, setSaving] = useState(false);

  // Checa conflitos automaticamente ao mudar data/horário/salão/status
  useEffect(() => {
    if (!eventDate || !startTime || !endTime) return;
    let active = true;
    const timer = window.setTimeout(() => {
      apiFetch<{ hasBlockingConflict: boolean; conflicts: EventConflictItem[] }>(
        '/api/v1/events/check-conflicts',
        {
          method: 'POST',
          body: JSON.stringify({
            id: initialEvent?.id ?? null,
            eventDate,
            startTime,
            endTime,
            venueId: venueMode === 'externo_cliente' ? null : venueId || null,
            venueMode,
            venueName,
            status,
          }),
        },
      )
        .then((res) => {
          if (!active) return;
          setConflicts(res.conflicts);
          setHasBlockingConflict(res.hasBlockingConflict);
        })
        .catch(() => {
          // Silencioso durante digitação
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [initialEvent?.id, eventDate, startTime, endTime, venueId, venueMode, venueName, status]);

  const handleVenueChange = (nextVenueId: string) => {
    setVenueId(nextVenueId);
    const found = venues.find((v) => v.id === nextVenueId);
    if (found) {
      setVenueName(found.name);
      setVenueAddress(found.address);
      setVenueMode(found.isOwnSpace ? 'salao_proprio' : 'salao_parceiro');
    }
  };

  const handlePackageChange = (nextPkgId: string) => {
    setPackageId(nextPkgId);
    const pkg = packages.find((p) => p.id === nextPkgId);
    if (pkg && contractedAmountCents === 0) {
      const childUnit = pkg.childPriceCents > 0 ? pkg.childPriceCents : Math.round(pkg.basePricePerGuestCents * 0.5);
      const estimated =
        adultsCount * pkg.basePricePerGuestCents + childrenCount * childUnit;
      if (estimated > 0) {
        setContractedAmountCents(estimated);
      }
    }
  };

  const recalculateFromPackage = () => {
    const pkg = packages.find((p) => p.id === packageId);
    if (!pkg) return;
    const childUnit = pkg.childPriceCents > 0 ? pkg.childPriceCents : Math.round(pkg.basePricePerGuestCents * 0.5);
    setContractedAmountCents(
      adultsCount * pkg.basePricePerGuestCents + childrenCount * childUnit,
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      showToast({
        title: 'Cadastre ou selecione um cliente para agendar o evento.',
        tone: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title,
        eventType,
        status,
        clientId,
        consultantId: consultantId || null,
        packageId: packageId || null,
        venueId: venueMode === 'externo_cliente' || venueMode === 'corporativo_in_company' ? null : venueId || null,
        venueMode,
        venueName,
        venueAddress,
        eventDate,
        startTime,
        endTime,
        setupMinutes,
        preReservationExpiresAt: status === 'pre_reserva' ? preReservationExpiresAt : '',
        adultsCount,
        childrenCount,
        staffPlannedCount,
        honoreeName,
        themeOrColors,
        contractedAmountCents,
        menuNotes,
        logisticsNotes,
        internalNotes,
        allowConflictOverride,
      };

      if (isEditing && initialEvent) {
        await apiFetch(`/api/v1/events/${initialEvent.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast({ title: 'Evento atualizado na agenda.', tone: 'success' });
      } else {
        await apiFetch('/api/v1/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast({
          title:
            status === 'pre_reserva'
              ? 'Pré-reserva registrada com checklist e roteiro iniciais.'
              : 'Evento confirmado na agenda do ZiNC Buffet.',
          tone: 'success',
        });
      }
      onSaved();
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível salvar o evento na agenda.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const selectedVenue = venues.find((v) => v.id === venueId);
  const totalGuests = adultsCount + childrenCount;
  const capacityExceeded =
    selectedVenue && venueMode !== 'externo_cliente' && totalGuests > selectedVenue.capacityGuests;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[12px] border border-[#E2E8F0] bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <CalendarCheck2 className="h-5 w-5 text-[#0099E5]" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold text-[#0B1E38] dark:text-slate-100">
                {isEditing ? `Editar Evento ${initialEvent?.code}` : 'Novo Evento / Pré-reserva'}
              </h2>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Validação automática de conflito de espaço, horário e intervalo de limpeza.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário de evento"
            className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F4F7FA] dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          {conflicts.length > 0 && (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                hasBlockingConflict
                  ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200'
                  : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-1.5">
                  <p className="font-bold">
                    {hasBlockingConflict
                      ? 'Conflito bloqueante de salão e horário detectado'
                      : 'Atenção: evento simultâneo na mesma data'}
                  </p>
                  <ul className="list-disc space-y-0.5 pl-4">
                    {conflicts.map((c) => (
                      <li key={c.otherEventId}>{c.message}</li>
                    ))}
                  </ul>
                  {hasBlockingConflict && canApproveConflicts && (
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={allowConflictOverride}
                        onChange={(e) => setAllowConflictOverride(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span>Autorizar sobreposição excepcional (permissão Aprovar Agenda)</span>
                    </label>
                  )}
                </div>
              </div>
            </div>
          )}

          {capacityExceeded && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
              Atenção: total de <strong>{totalGuests} convidados</strong> ultrapassa a capacidade sugerida de{' '}
              <strong>{selectedVenue.capacityGuests} pessoas</strong> para {selectedVenue.name}.
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <FormField label="Título do evento / festa" required htmlFor="evt-title">
                <input
                  id="evt-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Aniversário 5 anos Sofia · Casamento Marina & Lucas"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            </div>

            <FormField label="Tipo de festa" required htmlFor="evt-type">
              <select
                id="evt-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {EVENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Situação na agenda" required htmlFor="evt-status">
              <select
                id="evt-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as BuffetEventStatus)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {EVENT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {EVENT_STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <FormField label="Cliente contratante" required htmlFor="evt-client">
                <select
                  id="evt-client"
                  required
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {clients.length === 0 ? (
                    <option value="">Nenhum cliente cadastrado</option>
                  ) : (
                    clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.personType})
                      </option>
                    ))
                  )}
                </select>
              </FormField>
            </div>

            <FormField label="Data da festa" required htmlFor="evt-date">
              <DatePicker id="evt-date" value={eventDate} onChange={setEventDate} />
            </FormField>

            <div className="grid grid-cols-2 gap-2">
              <FormField label="Início" required htmlFor="evt-start">
                <input
                  id="evt-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
              <FormField label="Término" required htmlFor="evt-end">
                <input
                  id="evt-end"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            </div>
          </div>

          {status === 'pre_reserva' && (
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900/50 dark:bg-amber-950/20 sm:grid-cols-3">
              <FormField label="Validade da pré-reserva" htmlFor="evt-preres-exp">
                <DatePicker
                  id="evt-preres-exp"
                  value={preReservationExpiresAt}
                  onChange={setPreReservationExpiresAt}
                />
              </FormField>
              <div className="flex items-center text-xs text-amber-900 dark:text-amber-200 sm:col-span-2">
                Pré-reservas bloqueiam o salão até a data limite escolhida e exibem alerta automático se vencerem sem confirmação.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Modalidade de espaço" htmlFor="evt-vmode">
              <select
                id="evt-vmode"
                value={venueMode}
                onChange={(e) => setVenueMode(e.target.value as EventVenueMode)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {EVENT_VENUE_MODES.map((m) => (
                  <option key={m} value={m}>
                    {EVENT_VENUE_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </FormField>

            {venueMode === 'salao_proprio' || venueMode === 'salao_parceiro' ? (
              <FormField label="Salão cadastrado" htmlFor="evt-venue-id">
                <select
                  id="evt-venue-id"
                  value={venueId}
                  onChange={(e) => handleVenueChange(e.target.value)}
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="">Outro espaço / manual</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} (cap. {v.capacityGuests})
                    </option>
                  ))}
                </select>
              </FormField>
            ) : (
              <FormField label="Nome do espaço / chácara / endereço" htmlFor="evt-vname">
                <input
                  id="evt-vname"
                  type="text"
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="Ex.: Chácara Santa Helena"
                  className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </FormField>
            )}

            <FormField label="Local (exibição na agenda)" htmlFor="evt-vlabel">
              <input
                id="evt-vlabel"
                type="text"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>

            <FormField label="Tempo de montagem (min)" htmlFor="evt-setup">
              <input
                id="evt-setup"
                type="number"
                min={0}
                max={480}
                value={setupMinutes}
                onChange={(e) => setSetupMinutes(Number(e.target.value) || 0)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Adultos previstos" htmlFor="evt-adults">
              <input
                id="evt-adults"
                type="number"
                min={0}
                value={adultsCount}
                onChange={(e) => setAdultsCount(Number(e.target.value) || 0)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Crianças previstas" htmlFor="evt-children">
              <input
                id="evt-children"
                type="number"
                min={0}
                value={childrenCount}
                onChange={(e) => setChildrenCount(Number(e.target.value) || 0)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Equipe prevista (pessoas)" htmlFor="evt-staff">
              <input
                id="evt-staff"
                type="number"
                min={0}
                value={staffPlannedCount}
                onChange={(e) => setStaffPlannedCount(Number(e.target.value) || 0)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm tabular-nums text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Consultor comercial" htmlFor="evt-consultant">
              <select
                id="evt-consultant"
                value={consultantId}
                onChange={(e) => setConsultantId(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="">Sem consultor</option>
                {consultants.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <FormField label="Pacote de Buffet" htmlFor="evt-package">
                <div className="flex gap-2">
                  <select
                    id="evt-package"
                    value={packageId}
                    onChange={(e) => handlePackageChange(e.target.value)}
                    className="min-h-[38px] flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">Definir cardápio sob medida</option>
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatBRL(p.basePricePerGuestCents)}/adulto)
                      </option>
                    ))}
                  </select>
                  {packageId && (
                    <button
                      type="button"
                      onClick={recalculateFromPackage}
                      className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
                    >
                      Calcular valor
                    </button>
                  )}
                </div>
              </FormField>
            </div>

            <FormField label="Valor estimado / contratado" htmlFor="evt-amount">
              <MoneyInput
                id="evt-amount"
                valueCents={contractedAmountCents}
                onChangeCents={setContractedAmountCents}
              />
            </FormField>

            <FormField label="Homenageado / Aniversariante" htmlFor="evt-honoree">
              <input
                id="evt-honoree"
                type="text"
                value={honoreeName}
                onChange={(e) => setHonoreeName(e.target.value)}
                placeholder="Ex.: Sofia (5 anos)"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Tema / Cores / Endereço do evento" htmlFor="evt-theme">
              <input
                id="evt-theme"
                type="text"
                value={themeOrColors}
                onChange={(e) => setThemeOrColors(e.target.value)}
                placeholder="Ex.: Jardim Encantado (rosa e dourado)"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Endereço completo (para eventos externos)" htmlFor="evt-addr">
              <input
                id="evt-addr"
                type="text"
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Rua, número, bairro, ponto de referência"
                className="min-h-[38px] w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="Observações de cardápio" htmlFor="evt-menu-notes">
              <textarea
                id="evt-menu-notes"
                rows={2}
                value={menuNotes}
                onChange={(e) => setMenuNotes(e.target.value)}
                placeholder="Substituições, restrições, bebidas extras..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Logística / Montagem" htmlFor="evt-log-notes">
              <textarea
                id="evt-log-notes"
                rows={2}
                value={logisticsNotes}
                onChange={(e) => setLogisticsNotes(e.target.value)}
                placeholder="Acesso de carga, horário do DJ/decoração..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
            <FormField label="Notas internas" htmlFor="evt-int-notes">
              <textarea
                id="evt-int-notes"
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                placeholder="Observações comerciais e operacionais..."
                className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-sm text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </FormField>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-lg border border-[#CBD5E1] bg-white px-4 py-1.5 text-sm font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || !clientId || (hasBlockingConflict && !allowConflictOverride)}
              className="min-h-[38px] rounded-lg bg-[#0099E5] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#007AB8] disabled:opacity-50"
            >
              {saving ? 'Salvando...' : isEditing ? 'Salvar Alterações' : 'Agendar Evento'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
