import { useMemo } from 'react';
import { EVENT_STATUS_LABELS, type BuffetEventStatus } from '@zinc/shared';
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { SectionCard } from '../ui';
import type { BuffetEventRow, EventVenueRow } from './types';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function cardStyleForStatus(status: BuffetEventStatus): string {
  switch (status) {
    case 'confirmado':
      return 'border-emerald-200 bg-emerald-50/90 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200';
    case 'em_execucao':
      return 'border-sky-200 bg-sky-50/90 text-sky-950 hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200';
    case 'pre_reserva':
      return 'border-amber-200 bg-amber-50/90 text-amber-950 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200';
    case 'realizado':
      return 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
    case 'adiado':
      return 'border-orange-200 bg-orange-50 text-orange-900 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-200';
    case 'cancelado':
      return 'border-red-200 bg-red-50/70 text-red-700 line-through dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300';
  }
}

export interface EventCalendarPanelProps {
  monthKey: string; // YYYY-MM
  referenceDate: string; // YYYY-MM-DD
  events: BuffetEventRow[];
  venues: EventVenueRow[];
  venueFilter: string;
  statusFilter: string;
  canCreate: boolean;
  onChangeMonth: (nextMonthKey: string) => void;
  onChangeVenueFilter: (venueId: string) => void;
  onChangeStatusFilter: (status: string) => void;
  onSelectEvent: (eventRow: BuffetEventRow) => void;
  onCreateOnDate: (isoDate: string) => void;
}

export function EventCalendarPanel({
  monthKey,
  referenceDate,
  events,
  venues,
  venueFilter,
  statusFilter,
  canCreate,
  onChangeMonth,
  onChangeVenueFilter,
  onChangeStatusFilter,
  onSelectEvent,
  onCreateOnDate,
}: EventCalendarPanelProps) {
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const safeYear = yearNum || 2026;
  const safeMonth = monthNum || 1;

  const shiftMonth = (delta: number) => {
    const dt = new Date(Date.UTC(safeYear, safeMonth - 1 + delta, 1));
    onChangeMonth(dt.toISOString().slice(0, 7));
  };

  const cells = useMemo(() => {
    const firstDayWeekday = new Date(Date.UTC(safeYear, safeMonth - 1, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
    const list: Array<{ day: number | null; isoDate: string | null }> = [];
    for (let i = 0; i < firstDayWeekday; i++) {
      list.push({ day: null, isoDate: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const isoDate = `${String(safeYear).padStart(4, '0')}-${String(safeMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({ day: d, isoDate });
    }
    while (list.length % 7 !== 0) {
      list.push({ day: null, isoDate: null });
    }
    return list;
  }, [safeYear, safeMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, BuffetEventRow[]>();
    for (const ev of events) {
      if (venueFilter !== 'todos' && ev.venueId !== venueFilter) continue;
      if (statusFilter !== 'todos' && ev.status !== statusFilter) continue;
      const arr = map.get(ev.eventDate) ?? [];
      arr.push(ev);
      map.set(ev.eventDate, arr);
    }
    return map;
  }, [events, venueFilter, statusFilter]);

  return (
    <SectionCard
      title={`Calendário de Eventos — ${MONTH_NAMES[safeMonth - 1] ?? ''} ${safeYear}`}
      description="Clique em uma data livre para agendar festa ou pré-reserva; clique em um evento para abrir checklist, roteiro e convidados."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar por espaço"
            value={venueFilter}
            onChange={(e) => onChangeVenueFilter(e.target.value)}
            className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="todos">Todos os espaços</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por situação"
            value={statusFilter}
            onChange={(e) => onChangeStatusFilter(e.target.value)}
            className="min-h-[34px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#0B1E38] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="todos">Todas as situações</option>
            {Object.entries(EVENT_STATUS_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mês anterior"
              className="rounded-md p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeMonth(referenceDate.slice(0, 7))}
              className="rounded-md px-2.5 py-1 text-xs font-semibold text-[#0B1E38] hover:bg-[#F4F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Próximo mês"
              className="rounded-md p-1.5 text-[#0B1E38] hover:bg-[#F4F7FA] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-7 border-b border-[#E2E8F0] bg-[#F4F7FA] text-center text-xs font-semibold text-[#64748B] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {WEEKDAYS.map((dayLabel) => (
              <div key={dayLabel} className="py-2">
                {dayLabel}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#E2E8F0] border-x border-b border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.isoDate) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[96px] bg-slate-50/50 dark:bg-slate-950/30"
                  />
                );
              }
              const dayEvents = eventsByDate.get(cell.isoDate) ?? [];
              const isToday = cell.isoDate === referenceDate;
              const activeDayEvents = dayEvents.filter(
                (e) => e.status !== 'cancelado' && e.status !== 'adiado',
              );
              const isSimultaneous = activeDayEvents.length > 1;

              return (
                <div
                  key={cell.isoDate}
                  className={`flex min-h-[100px] flex-col gap-1 p-1.5 transition-colors ${
                    isToday
                      ? 'bg-[#0099E5]/[0.05] dark:bg-[#0099E5]/10'
                      : 'bg-white dark:bg-slate-950'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-md px-1 text-xs font-bold tabular-nums ${
                        isToday
                          ? 'bg-[#0099E5] text-white'
                          : 'text-[#0B1E38] dark:text-slate-200'
                      }`}
                    >
                      {cell.day}
                    </span>

                    <div className="flex items-center gap-1">
                      {isSimultaneous && (
                        <span
                          title={`${activeDayEvents.length} eventos simultâneos nesta data`}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400"
                        >
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          <span className="tabular-nums">{activeDayEvents.length}</span>
                        </span>
                      )}
                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => onCreateOnDate(cell.isoDate!)}
                          title={`Agendar festa em ${cell.day}/${safeMonth}`}
                          className="rounded p-0.5 text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#0099E5] dark:hover:bg-slate-800"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {dayEvents.length === 0 ? (
                    <button
                      type="button"
                      disabled={!canCreate}
                      onClick={() => canCreate && onCreateOnDate(cell.isoDate!)}
                      className="mt-auto rounded px-1 py-0.5 text-left text-[11px] text-[#94A3B8] hover:text-[#0099E5] disabled:cursor-default"
                    >
                      Data livre
                    </button>
                  ) : (
                    <div className="space-y-1">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => onSelectEvent(ev)}
                          className={`block w-full rounded-md border px-1.5 py-1 text-left text-[11px] transition-colors ${cardStyleForStatus(
                            ev.status,
                          )}`}
                        >
                          <p className="truncate font-semibold leading-tight">
                            {ev.startTime} · {ev.title}
                          </p>
                          <p className="truncate text-[10px] opacity-80">
                            {ev.venueName} · {ev.guestCount} conv.
                          </p>
                        </button>
                      ))}
                      {dayEvents.length > 3 && (
                        <p className="px-1 text-[10px] font-semibold text-[#64748B]">
                          +{dayEvents.length - 3} evento(s)
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
