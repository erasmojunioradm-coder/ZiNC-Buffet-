import { describe, expect, it } from 'vitest';
import {
  detectEventConflicts,
  doTimeWindowsOverlap,
  isPreReservationExpired,
  shiftIsoDate,
  type ConflictCheckExistingEvent,
} from '../events.js';

describe('Regras compartilhadas da Etapa 9 — Agenda de Festas e Conflitos', () => {
  it('verifica sobreposição de janelas horárias considerando intervalo e eventos após meia-noite', () => {
    // 14:00-18:00 + 60min buffer ocupa até 19:00 -> 18:30 conflita
    expect(doTimeWindowsOverlap('14:00', '18:00', '18:30', '23:00', 60)).toBe(true);
    // 14:00-18:00 + 60min buffer libera exatamente 19:00 -> 19:00 não conflita
    expect(doTimeWindowsOverlap('14:00', '18:00', '19:00', '23:00', 60)).toBe(false);
    // Evento noturno virando meia-noite (20:00 -> 02:00) conflita com 23:00 -> 03:00
    expect(doTimeWindowsOverlap('20:00', '02:00', '23:00', '03:00', 30)).toBe(true);
  });

  it('detecta conflito bloqueante no mesmo salão/horário e alerta apenas aviso em local diferente', () => {
    const existing: ConflictCheckExistingEvent[] = [
      {
        id: 'evt-1',
        code: 'EVT-0001',
        title: 'Casamento Ana & Pedro',
        eventDate: '2026-12-20',
        startTime: '19:00',
        endTime: '23:30',
        venueId: 'venue-salao-1',
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        status: 'confirmado',
        turnaroundMinutes: 60,
      },
    ];

    const sameSpace = detectEventConflicts(
      {
        eventDate: '2026-12-20',
        startTime: '20:00',
        endTime: '23:00',
        venueId: 'venue-salao-1',
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        status: 'confirmado',
      },
      existing,
    );
    expect(sameSpace.hasBlockingConflict).toBe(true);
    expect(sameSpace.conflicts[0]?.kind).toBe('espaco_horario');

    const externalSpace = detectEventConflicts(
      {
        eventDate: '2026-12-20',
        startTime: '20:00',
        endTime: '23:00',
        venueId: null,
        venueMode: 'externo_cliente',
        venueName: 'Chácara Bela Vista',
        status: 'confirmado',
      },
      existing,
    );
    expect(externalSpace.hasBlockingConflict).toBe(false);
    expect(externalSpace.hasWarnings).toBe(true);
    expect(externalSpace.conflicts[0]?.kind).toBe('simultaneo');
  });

  it('ignora eventos cancelados/adiados na checagem e identifica pré-reserva expirada e datas deslocadas', () => {
    const cancelledOnly: ConflictCheckExistingEvent[] = [
      {
        id: 'evt-cancel',
        code: 'EVT-0002',
        title: 'Festa Cancelada',
        eventDate: '2026-12-21',
        startTime: '19:00',
        endTime: '23:00',
        venueId: 'venue-salao-1',
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        status: 'cancelado',
      },
    ];

    const res = detectEventConflicts(
      {
        eventDate: '2026-12-21',
        startTime: '19:00',
        endTime: '23:00',
        venueId: 'venue-salao-1',
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        status: 'confirmado',
      },
      cancelledOnly,
    );
    expect(res.hasBlockingConflict).toBe(false);
    expect(res.conflicts).toHaveLength(0);

    expect(isPreReservationExpired('pre_reserva', '2026-12-10', '2026-12-15')).toBe(true);
    expect(isPreReservationExpired('pre_reserva', '2026-12-20', '2026-12-15')).toBe(false);
    expect(shiftIsoDate('2026-12-20', -7)).toBe('2026-12-13');
  });
});
