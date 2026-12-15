import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer } from '../app.js';
import { initializeDatabase } from '../database.js';
import { ensureDataPaths, type DataPaths } from '../paths.js';

function extractSessionCookie(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const found = list.find((item) => item.startsWith('zinc_session='));
  if (!found) {
    throw new Error('Cookie zinc_session não foi enviado na resposta.');
  }
  return found.split(';')[0]!;
}

describe('Etapa 9 — Agenda de Festas, Conflitos, Espaços, Checklist, Cronograma e Convidados', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';

  let clientId = '';
  let ownVenueId = '';
  let partnerVenueId = '';
  let event1Id = '';
  let preResEventId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa9-test-'));
    dataPaths = ensureDataPaths(tempDir);

    prisma = new PrismaClient({
      datasources: { db: { url: dataPaths.databaseUrl } },
    });

    const migrationsDir = path.resolve(process.cwd(), 'apps/server/prisma/migrations');
    const fallbackMigrations = path.resolve(process.cwd(), 'prisma/migrations');
    await initializeDatabase(
      prisma,
      fs.existsSync(migrationsDir) ? migrationsDir : fallbackMigrations,
    );

    app = await buildServer({ prisma, dataPaths, port: 4310 });

    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/setup/initial',
      payload: {
        owner: {
          name: 'Dono ZiNC 9',
          cpf: '52998224725',
          email: 'dono9@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC 9',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Cria um cliente contratante
    const clientRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Marina Souza Silva',
        document: '52998224725',
        email: 'marina@example.local',
        origin: 'Instagram',
        phones: [{ label: 'WhatsApp', number: '(11) 98888-1111', isWhatsapp: true, isPrimary: true }],
        addresses: [],
      },
    });
    expect(clientRes.statusCode).toBe(201);
    clientId = clientRes.json().id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('semeia o salão próprio inicial e permite cadastrar salão parceiro', async () => {
    const venuesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/events/venues',
      headers: { cookie: ownerCookie },
    });
    expect(venuesRes.statusCode).toBe(200);
    const items = venuesRes.json().items;
    expect(items.length).toBeGreaterThanOrEqual(1);
    ownVenueId = items[0].id;

    const partnerRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events/venues',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Espaço Jardim Parceiro',
        isOwnSpace: false,
        capacityGuests: 250,
        turnaroundMinutes: 60,
        defaultFeeCents: 350000,
        address: 'Av. das Flores, 500',
      },
    });
    expect(partnerRes.statusCode).toBe(201);
    partnerVenueId = partnerRes.json().item.id;
  });

  it('agenda festa com checklist/roteiro padrão e bloqueia conflito de espaço/horário com 409', async () => {
    const evt1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Aniversário 15 Anos Sofia',
        eventType: '15 Anos',
        status: 'confirmado',
        clientId,
        venueId: ownVenueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventDate: '2026-12-26',
        startTime: '19:00',
        endTime: '23:30',
        setupMinutes: 120,
        adultsCount: 110,
        childrenCount: 20,
        staffPlannedCount: 8,
        honoreeName: 'Sofia Souza',
        contractedAmountCents: 2450000,
      },
    });
    expect(evt1Res.statusCode).toBe(201);
    event1Id = evt1Res.json().item.id;
    expect(evt1Res.json().item.code).toBe('EVT-0001');
    expect(evt1Res.json().item.costCenterId).toBeTruthy();
    expect(evt1Res.json().item.clientEventRecordId).toBeTruthy();

    // Tenta agendar no mesmo salão, data e faixa horária (20:00-23:00) -> deve retornar 409 CONFLICT
    const conflictRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Confraternização Conflitante',
        eventType: 'Confraternização',
        status: 'confirmado',
        clientId,
        venueId: ownVenueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventDate: '2026-12-26',
        startTime: '20:00',
        endTime: '23:00',
        adultsCount: 60,
        childrenCount: 0,
      },
    });
    expect(conflictRes.statusCode).toBe(409);

    // Mesmo dia em outro espaço (salão parceiro) -> permitido com alerta de evento simultâneo
    const simRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Casamento Jardim Simultâneo',
        eventType: 'Casamento',
        status: 'confirmado',
        clientId,
        venueId: partnerVenueId,
        venueMode: 'salao_parceiro',
        venueName: 'Espaço Jardim Parceiro',
        eventDate: '2026-12-26',
        startTime: '19:30',
        endTime: '23:59',
        adultsCount: 150,
        childrenCount: 10,
      },
    });
    expect(simRes.statusCode).toBe(201);
    expect(simRes.json().conflicts.some((c: { kind: string }) => c.kind === 'simultaneo')).toBe(true);

    // Verifica que histórico do cliente recebeu automaticamente o vínculo
    const clientDetailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/clients/${clientId}`,
      headers: { cookie: ownerCookie },
    });
    expect(clientDetailRes.statusCode).toBe(200);
    expect(clientDetailRes.json().events.length).toBeGreaterThanOrEqual(2);
  });

  it('gerencia ficha do evento (checklist, cronograma Dia D, convidados com restrição) e fluxo de pré-reserva/adiamento', async () => {
    // Carrega detalhes do EVT-0001
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/events/${event1Id}`,
      headers: { cookie: ownerCookie },
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = detailRes.json();
    expect(detail.item.checklistItems.length).toBeGreaterThanOrEqual(5);
    expect(detail.item.timelineItems.length).toBeGreaterThanOrEqual(5);

    // Marca primeiro item do checklist e adiciona novo item
    const firstChecklistId = detail.item.checklistItems[0].id;
    const toggleRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/events/${event1Id}/checklist/${firstChecklistId}`,
      headers: { cookie: ownerCookie },
      payload: { completed: true },
    });
    expect(toggleRes.statusCode).toBe(200);
    expect(toggleRes.json().item.completed).toBe(true);

    const addChecklistRes = await app.inject({
      method: 'POST',
      url: `/api/v1/events/${event1Id}/checklist`,
      headers: { cookie: ownerCookie },
      payload: {
        phase: 'Dia D',
        title: 'Conferir iluminação da mesa do bolo',
        responsibleName: 'Cerimonial',
      },
    });
    expect(addChecklistRes.statusCode).toBe(201);

    // Adiciona bloco no cronograma Dia D e convidado com restrição alimentar
    const addTimelineRes = await app.inject({
      method: 'POST',
      url: `/api/v1/events/${event1Id}/timeline`,
      headers: { cookie: ownerCookie },
      payload: {
        time: '21:30',
        title: 'Valsa de 15 anos',
        responsibleName: 'DJ',
        durationMinutes: 20,
      },
    });
    expect(addTimelineRes.statusCode).toBe(201);

    const addGuestRes = await app.inject({
      method: 'POST',
      url: `/api/v1/events/${event1Id}/guests`,
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Tia Clara Mendes',
        ageGroup: 'adulto',
        tableLabel: 'Mesa 01',
        rsvpStatus: 'confirmado',
        dietaryNotes: 'Celíaca (zero glúten)',
      },
    });
    expect(addGuestRes.statusCode).toBe(201);
    const guestId = addGuestRes.json().item.id;

    const checkinRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/events/${event1Id}/guests/${guestId}`,
      headers: { cookie: ownerCookie },
      payload: { checkedIn: true },
    });
    expect(checkinRes.statusCode).toBe(200);
    expect(checkinRes.json().item.checkedIn).toBe(true);

    // Cria pré-reserva em data futura, adia e confirma
    const preRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Bodas de Prata Carlos & Bia',
        eventType: 'Bodas / Noivado',
        status: 'pre_reserva',
        clientId,
        venueId: ownVenueId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventDate: '2026-12-27',
        startTime: '12:00',
        endTime: '17:00',
        preReservationExpiresAt: '2026-12-10', // já vencida para referência 2026-12-15
        adultsCount: 70,
        childrenCount: 10,
      },
    });
    expect(preRes.statusCode).toBe(201);
    preResEventId = preRes.json().item.id;

    const ovRes = await app.inject({
      method: 'GET',
      url: '/api/v1/events/overview?referenceDate=2026-12-15',
      headers: { cookie: ownerCookie },
    });
    expect(ovRes.statusCode).toBe(200);
    const ov = ovRes.json();
    expect(ov.kpis.simultaneousDatesCount).toBeGreaterThanOrEqual(1);
    expect(ov.kpis.expiredPreReservationCount).toBeGreaterThanOrEqual(1);

    // Confirma pré-reserva remarcando para 2026-12-28
    const confirmRes = await app.inject({
      method: 'POST',
      url: `/api/v1/events/${preResEventId}/status`,
      headers: { cookie: ownerCookie },
      payload: {
        status: 'confirmado',
        newEventDate: '2026-12-28',
        reason: 'Cliente pagou sinal e adiantou data',
      },
    });
    expect(confirmRes.statusCode).toBe(200);
    expect(confirmRes.json().item.status).toBe('confirmado');
    expect(confirmRes.json().item.eventDate).toBe('2026-12-28');

    const badgesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/events/summary-badges',
      headers: { cookie: ownerCookie },
    });
    expect(badgesRes.statusCode).toBe(200);
    expect(badgesRes.json().upcomingEvents).toBeGreaterThanOrEqual(1);
  });
});
