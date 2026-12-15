import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  EVENT_STATUS_LABELS,
  formatBRL,
  formatDateBR,
  getSaoPauloDateKey,
  shiftIsoDate,
} from '@zinc/shared';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
} from 'lucide-react';
import { usePermissions } from '../../context/PermissionsContext';
import { apiFetch, ApiClientError } from '../../lib/api';
import {
  DataTable,
  SectionCard,
  Skeleton,
  StatCard,
  StatusBadge,
  Tabs,
  useToast,
  type DataTableColumn,
  type TabItem,
} from '../ui';
import { EventCalendarPanel } from './EventCalendarPanel';
import { EventDetailModal, statusToBadgeVariant } from './EventDetailModal';
import { EventFormModal } from './EventFormModal';
import type { BuffetEventRow, EventsOverviewResponse } from './types';
import { VenuesPanel } from './VenuesPanel';

export function EventsAgendaHub() {
  const { hasPermission } = usePermissions();
  const { showToast } = useToast();

  const canCreate = hasPermission('events:create');
  const canEdit = hasPermission('events:edit');
  const canDelete = hasPermission('events:delete');
  const canApprove = hasPermission('events:approve');

  const today = getSaoPauloDateKey();
  const [monthKey, setMonthKey] = useState(today.slice(0, 7));
  const [venueFilter, setVenueFilter] = useState('todos');
  const [statusFilter, setStatusFilter] = useState('todos');
  const [subTab, setSubTab] = useState('calendario');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<EventsOverviewResponse | null>(null);

  // Modais
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<BuffetEventRow | null>(null);
  const [presetDate, setPresetDate] = useState<string | undefined>(undefined);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const res = await apiFetch<EventsOverviewResponse>('/api/v1/events/overview');
      setOverview(res);
    } catch (err) {
      showToast({
        title:
          err instanceof ApiClientError
            ? err.message
            : 'Não foi possível carregar a agenda de festas do ZiNC Buffet.',
        tone: 'error',
      });
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    apiFetch<EventsOverviewResponse>('/api/v1/events/overview')
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err) => {
        if (!active) return;
        showToast({
          title:
            err instanceof ApiClientError
              ? err.message
              : 'Não foi possível carregar a agenda de festas do ZiNC Buffet.',
          tone: 'error',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const openNewEvent = (date?: string) => {
    setEditingEvent(null);
    setPresetDate(date);
    setFormOpen(true);
  };

  const openEditEvent = (ev: BuffetEventRow) => {
    setSelectedEventId(null);
    setEditingEvent(ev);
    setPresetDate(undefined);
    setFormOpen(true);
  };

  const upcomingFreeWeekends = useMemo(() => {
    if (!overview) return [];
    const bookedDates = new Set(
      overview.allEventsCalendar
        .filter((e) => e.status !== 'cancelado' && e.status !== 'adiado')
        .map((e) => e.eventDate),
    );
    const list: Array<{ isoDate: string; weekday: string; statusLabel: string; count: number }> = [];
    for (let offset = 0; offset < 45; offset++) {
      const d = shiftIsoDate(overview.referenceDate, offset);
      const [y, m, day] = d.split('-').map(Number);
      const wd = new Date(Date.UTC(y!, m! - 1, day!)).getUTCDay();
      if (wd === 5 || wd === 6 || wd === 0) {
        const count = overview.allEventsCalendar.filter(
          (e) => e.eventDate === d && e.status !== 'cancelado' && e.status !== 'adiado',
        ).length;
        list.push({
          isoDate: d,
          weekday: wd === 5 ? 'Sexta-feira' : wd === 6 ? 'Sábado' : 'Domingo',
          statusLabel: bookedDates.has(d) ? `${count} evento(s) agendado(s)` : 'Livre para agendamento',
          count,
        });
      }
    }
    return list;
  }, [overview]);

  const columns: DataTableColumn<BuffetEventRow>[] = [
    {
      key: 'code',
      header: 'Código / Festa',
      sortable: true,
      sortValue: (r) => r.code,
      csvValue: (r) => `${r.code} - ${r.title}`,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            <span className="mr-1.5 font-mono text-xs text-[#0099E5]">{r.code}</span>
            {r.title}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {r.eventType} · Cliente: {r.clientName}
          </p>
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Data e Horário',
      sortable: true,
      sortValue: (r) => `${r.eventDate} ${r.startTime}`,
      csvValue: (r) => `${r.eventDate} ${r.startTime}-${r.endTime}`,
      render: (r) => (
        <div className="tabular-nums">
          <p className="font-semibold text-[#0B1E38] dark:text-slate-100">
            {formatDateBR(r.eventDate)}
          </p>
          <p className="text-xs text-[#64748B] dark:text-slate-400">
            {r.startTime} às {r.endTime}
          </p>
        </div>
      ),
    },
    {
      key: 'venue',
      header: 'Salão / Local',
      sortable: true,
      sortValue: (r) => r.venueName,
      render: (r) => (
        <div>
          <p className="text-xs font-medium text-[#0B1E38] dark:text-slate-200">{r.venueName}</p>
          {r.hasSameDaySimultaneous && (
            <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
              Data com evento simultâneo
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'guests',
      header: 'Convidados',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.guestCount,
      render: (r) => (
        <div className="tabular-nums">
          <p className="font-semibold">{r.guestCount}</p>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
            {r.adultsCount} ad. / {r.childrenCount} cr.
          </p>
        </div>
      ),
    },
    {
      key: 'checklist',
      header: 'Checklist',
      align: 'center',
      sortable: true,
      sortValue: (r) => r.checklistDone,
      render: (r) => (
        <span className="font-mono text-xs font-semibold tabular-nums text-[#0B1E38] dark:text-slate-200">
          {r.checklistDone}/{r.checklistTotal}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Valor',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.contractedAmountCents,
      render: (r) => (
        <span className="font-semibold tabular-nums">{formatBRL(r.contractedAmountCents)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Situação',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => (
        <div>
          <StatusBadge
            label={EVENT_STATUS_LABELS[r.status]}
            variant={statusToBadgeVariant(r.status)}
          />
          {r.expiredPreReservation && (
            <p className="mt-0.5 text-[10px] font-semibold text-red-600">
              Pré-reserva vencida
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Ficha',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={() => setSelectedEventId(r.id)}
          className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          Abrir Ficha
        </button>
      ),
    },
  ];

  if (loading || !overview) {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  const selectedRow =
    overview.allEventsCalendar.find((e) => e.id === selectedEventId) ?? null;

  const tabs: TabItem[] = [
    {
      id: 'calendario',
      label: 'Calendário Mensal',
      content: (
        <EventCalendarPanel
          monthKey={monthKey}
          referenceDate={overview.referenceDate}
          events={overview.allEventsCalendar}
          venues={overview.venues}
          venueFilter={venueFilter}
          statusFilter={statusFilter}
          canCreate={canCreate}
          onChangeMonth={setMonthKey}
          onChangeVenueFilter={setVenueFilter}
          onChangeStatusFilter={setStatusFilter}
          onSelectEvent={(ev) => setSelectedEventId(ev.id)}
          onCreateOnDate={(iso) => openNewEvent(iso)}
        />
      ),
    },
    {
      id: 'lista',
      label: `Lista de Eventos (${overview.allEventsCalendar.length})`,
      content: (
        <SectionCard
          title="Todos os Eventos e Pré-reservas"
          description="Busca rápida por festa, cliente, salão ou situação com exportação CSV."
          actions={
            canCreate ? (
              <button
                type="button"
                onClick={() => openNewEvent()}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0099E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#007AB8]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Novo Evento</span>
              </button>
            ) : undefined
          }
        >
          <DataTable
            rows={overview.allEventsCalendar}
            columns={columns}
            rowKey={(r) => r.id}
            searchPlaceholder="Buscar por código, festa, cliente ou local..."
            searchPredicate={(r, q) =>
              `${r.code} ${r.title} ${r.clientName} ${r.venueName} ${r.eventType}`
                .toLowerCase()
                .includes(q)
            }
            filterLabel="Situação"
            filterOptions={Object.entries(EVENT_STATUS_LABELS).map(([value, label]) => ({
              value,
              label,
            }))}
            filterPredicate={(r, filterValue) => r.status === filterValue}
            csvFilename="agenda-eventos-zinc-buffet.csv"
            emptyTitle="Nenhum evento cadastrado ainda"
            emptyDescription="Agende o primeiro evento ou pré-reserva para visualizar o calendário, checklist e roteiro do Dia D."
            emptyActionLabel={canCreate ? 'Agendar Primeiro Evento' : undefined}
            onEmptyAction={canCreate ? () => openNewEvent() : undefined}
          />
        </SectionCard>
      ),
    },
    {
      id: 'disponibilidade',
      label: 'Finais de Semana & Conflitos',
      content: (
        <SectionCard
          title="Disponibilidade dos Próximos Finais de Semana (45 dias)"
          description="Visão rápida de sextas, sábados e domingos livres ou com festas simultâneas para atendimento comercial."
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingFreeWeekends.map((slot) => (
              <div
                key={slot.isoDate}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] p-3 dark:border-slate-800"
              >
                <div>
                  <p className="text-xs font-bold tabular-nums text-[#0B1E38] dark:text-slate-100">
                    {formatDateBR(slot.isoDate)} · {slot.weekday}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                    {slot.statusLabel}
                  </p>
                </div>
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => openNewEvent(slot.isoDate)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                      slot.count === 0
                        ? 'bg-[#0099E5] text-white hover:bg-[#007AB8]'
                        : 'border border-[#CBD5E1] bg-white text-[#0B1E38] hover:bg-[#F4F7FA] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {slot.count === 0 ? 'Reservar' : 'Encaixar'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </SectionCard>
      ),
    },
    {
      id: 'espacos',
      label: `Salões e Espaços (${overview.venues.length})`,
      content: (
        <VenuesPanel
          venues={overview.venues}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          onReload={loadAll}
        />
      ),
    },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Próximos 30 dias"
            value={overview.kpis.upcoming30DaysCount}
            helper="Festas confirmadas ou pré-reservadas"
            icon={CalendarDays}
            tone="primary"
          />
          <StatCard
            label="Confirmados / Dia D"
            value={overview.kpis.confirmedCount}
            helper={`${overview.kpis.realizedCount} já realizados no histórico`}
            icon={CheckCircle2}
            tone="success"
          />
          <StatCard
            label="Pré-reservas"
            value={overview.kpis.preReservationCount}
            helper={
              overview.kpis.expiredPreReservationCount > 0
                ? `${overview.kpis.expiredPreReservationCount} vencida(s) aguardando decisão`
                : 'Nenhuma pré-reserva vencida'
            }
            icon={Clock}
            tone={overview.kpis.expiredPreReservationCount > 0 ? 'warning' : 'amber'}
          />
          <StatCard
            label="Datas simultâneas"
            value={overview.kpis.simultaneousDatesCount}
            helper="Datas com mais de 1 festa ativa"
            icon={overview.kpis.simultaneousDatesCount > 0 ? AlertTriangle : Layers}
            tone={overview.kpis.simultaneousDatesCount > 0 ? 'warning' : 'default'}
          />
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => openNewEvent()}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg bg-[#0099E5] px-4 py-2 text-sm font-semibold text-white hover:bg-[#007AB8]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Novo Evento / Pré-reserva</span>
          </button>
        )}
      </div>

      <Tabs items={tabs} activeId={subTab} onChange={setSubTab} fillViewport />

      {formOpen && (
        <EventFormModal
          key={`${editingEvent?.id ?? 'new'}-${presetDate ?? ''}`}
          initialEvent={editingEvent}
          initialDate={presetDate}
          venues={overview.venues.filter((v) => v.active)}
          clients={overview.clients}
          packages={overview.packages}
          consultants={overview.consultants}
          canApproveConflicts={canApprove}
          onClose={() => setFormOpen(false)}
          onSaved={async () => {
            setFormOpen(false);
            await loadAll();
          }}
        />
      )}

      {selectedEventId && (
        <EventDetailModal
          key={selectedEventId}
          eventId={selectedEventId}
          sourceRow={selectedRow}
          canEdit={canEdit}
          canDelete={canDelete}
          canApproveConflicts={canApprove}
          onClose={() => setSelectedEventId(null)}
          onEdit={openEditEvent}
          onChanged={loadAll}
        />
      )}
    </div>
  );
}
