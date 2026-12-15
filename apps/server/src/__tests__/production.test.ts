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

describe('Etapa 12 — Produção e Cozinha (Ficha Operacional, Escala, FEFO, Checklist e PDF)', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';
  let chefCookie = '';

  let supplyItemId = '';
  let recipeId = '';
  let packageId = '';
  let clientId = '';
  let eventId = '';
  let orderId = '';
  let firstDishId = '';
  let firstTaskId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa12-test-'));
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
          name: 'Dono ZiNC 12',
          cpf: '52998224725',
          email: 'dono12@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC 12',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Cria usuário com perfil Chef / Cozinha
    const rolesRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/roles',
      headers: { cookie: ownerCookie },
    });
    const chefRole = (rolesRes.json() as Array<{ id: string; slug: string }>).find(
      (r) => r.slug === 'chef-cozinha',
    );
    expect(chefRole).toBeTruthy();

    const createChefRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/users',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Chef Ana',
        email: 'chef12@zincbuffet.local',
        password: 'SenhaForte123',
        roleId: chefRole!.id,
        active: true,
        mustChangePassword: false,
      },
    });
    expect(createChefRes.statusCode).toBe(201);

    const loginChefRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'chef12@zincbuffet.local', password: 'SenhaForte123' },
    });
    expect(loginChefRes.statusCode).toBe(200);
    chefCookie = extractSessionCookie(loginChefRes.headers);

    // 1. Insumo + Lote FEFO (30.000 g = 30 kg em estoque)
    const supplyRes = await app.inject({
      method: 'POST',
      url: '/api/v1/supplies',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Filé Mignon Bovino',
        supplyGroup: 'alimento',
        purchaseUnit: 'kg',
        consumptionUnit: 'g',
        conversionFactor: 1000,
        yieldPercent: 90,
        purchaseCostCents: 6800,
        storageLocation: 'camara_fria',
        active: true,
      },
    });
    expect(supplyRes.statusCode).toBe(201);
    supplyItemId = (supplyRes.json() as { id: string }).id;

    const lotRes = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/lots/entry',
      headers: { cookie: ownerCookie },
      payload: {
        supplyItemId,
        lotNumber: 'LOT-FM-2026',
        expiryDate: '2027-06-30',
        storageLocation: 'camara_fria',
        quantityInPurchaseUnits: 30,
        unitPurchaseCostCents: 6800,
        isInitialBalance: false,
        reason: 'Entrada inicial de teste Etapa 12',
      },
    });
    expect(lotRes.statusCode).toBe(201);

    // 2. Ficha técnica (rende 10 porções; 2000g brutos por receita => 200g/porção)
    const recipeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Medalhão ao Molho Madeira',
        category: 'pratos_principais',
        serviceFormat: 'Almoço ou Jantar',
        prepSummary: 'Selar medalhões e finalizar com molho redução madeira.',
        yieldPortions: 10,
        yieldUnit: 'porções',
        adultAvgConsumption: 1,
        childAvgConsumption: 0.5,
        ingredients: [
          {
            supplyItemId,
            grossQuantity: 2000,
            netQuantity: 1800,
            unit: 'g',
          },
        ],
      },
    });
    expect(recipeRes.statusCode).toBe(201);
    recipeId = (recipeRes.json() as { id: string }).id;

    // 3. Pacote de Buffet com a ficha técnica
    const pkgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/packages',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Jantar Clássico ZiNC',
        eventProfile: 'Casamento Clássico',
        serviceFormat: 'Almoço ou Jantar',
        basePricePerGuestCents: 18000,
        childPriceCents: 9000,
        minGuests: 50,
        items: [{ recipeId, category: 'pratos_principais', servingsMultiplier: 1 }],
      },
    });
    expect(pkgRes.statusCode).toBe(201);
    packageId = (pkgRes.json() as { id: string }).id;

    // 4. Cliente + Evento + Convidado com restrição alimentar
    const clientRes = await app.inject({
      method: 'POST',
      url: '/api/v1/clients',
      headers: { cookie: ownerCookie },
      payload: {
        personType: 'PF',
        fullName: 'Mariana e Pedro',
        document: '52998224725',
        phones: [{ label: 'WhatsApp', number: '(11) 98888-7777', isWhatsapp: true, isPrimary: true }],
        addresses: [],
      },
    });
    expect(clientRes.statusCode).toBe(201);
    clientId = (clientRes.json() as { id: string }).id;

    const eventRes = await app.inject({
      method: 'POST',
      url: '/api/v1/events',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Casamento Mariana e Pedro',
        eventType: 'Casamento',
        status: 'confirmado',
        clientId,
        packageId,
        venueMode: 'salao_proprio',
        venueName: 'Salão Principal ZiNC Buffet',
        eventDate: '2026-12-20',
        startTime: '19:30',
        endTime: '23:30',
        adultsCount: 80,
        childrenCount: 20,
        contractedAmountCents: 1800000,
      },
    });
    expect(eventRes.statusCode).toBe(201);
    eventId = (eventRes.json() as { item: { id: string } }).item.id;

    const guestRes = await app.inject({
      method: 'POST',
      url: `/api/v1/events/${eventId}/guests`,
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Tia Helena',
        ageGroup: 'adulto',
        rsvpStatus: 'confirmado',
        dietaryNotes: 'Celíaca (sem glúten)',
      },
    });
    expect(guestRes.statusCode).toBe(201);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('gera ficha operacional pela Chef com escala automática, restrições, checklist D-7..Dia D e reserva FEFO', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/production/orders',
      headers: { cookie: chefCookie },
      payload: {
        buffetEventId: eventId,
        responsibleName: 'Chef Ana',
        dietarySummary: 'Separar mesa kids sem amendoim',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const created = (
      createRes.json() as {
        item: {
          id: string;
          code: string;
          dietarySummary: string;
          dishes: Array<{ id: string; scaleFactor: number; plannedPortions: number }>;
          ingredients: Array<{ supplyItemId: string; grossRequiredQty: number }>;
          tasks: Array<{ id: string }>;
        };
      }
    ).item;

    orderId = created.id;
    expect(created.code).toBe('PROD-0001');
    expect(created.dietarySummary).toContain('Celíaca');
    expect(created.dishes).toHaveLength(1);
    // 80*1 + 20*0.5 = 90 porções / 10 = 9x -> 2000g * 9 = 18.000g
    expect(created.dishes[0]!.scaleFactor).toBe(9);
    expect(created.dishes[0]!.plannedPortions).toBe(90);
    expect(created.ingredients[0]!.grossRequiredQty).toBe(18000);
    expect(created.tasks.length).toBeGreaterThanOrEqual(8);

    firstDishId = created.dishes[0]!.id;
    firstTaskId = created.tasks[0]!.id;

    // Consulta detalhe enriquecido com saldo FEFO livre
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/v1/production/orders/${orderId}`,
      headers: { cookie: chefCookie },
    });
    expect(detailRes.statusCode).toBe(200);
    const detail = (
      detailRes.json() as {
        item: {
          ingredients: Array<{ freeAvailableQty: number; shortageQty: number; stockStatus: string }>;
        };
      }
    ).item;
    expect(detail.ingredients[0]!.freeAvailableQty).toBe(30000);
    expect(detail.ingredients[0]!.shortageQty).toBe(0);
    expect(detail.ingredients[0]!.stockStatus).toBe('disponivel');

    // Avança status da ordem + prato + checklist
    const statusRes = await app.inject({
      method: 'POST',
      url: `/api/v1/production/orders/${orderId}/status`,
      headers: { cookie: chefCookie },
      payload: { status: 'em_preparo' },
    });
    expect(statusRes.statusCode).toBe(200);

    const dishRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/production/orders/${orderId}/dishes/${firstDishId}`,
      headers: { cookie: chefCookie },
      payload: { status: 'pronto' },
    });
    expect(dishRes.statusCode).toBe(200);
    expect((dishRes.json() as { dish: { preparedPortions: number } }).dish.preparedPortions).toBe(90);

    const taskToggleRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/production/orders/${orderId}/tasks/${firstTaskId}`,
      headers: { cookie: chefCookie },
      payload: { completed: true },
    });
    expect(taskToggleRes.statusCode).toBe(200);

    const newTaskRes = await app.inject({
      method: 'POST',
      url: `/api/v1/production/orders/${orderId}/tasks`,
      headers: { cookie: chefCookie },
      payload: {
        phase: 'Dia D',
        station: 'cozinha_quente',
        title: 'Preparar prato exclusivo para Tia Helena (sem glúten)',
        scheduledTime: '18:15',
      },
    });
    expect(newTaskRes.statusCode).toBe(201);

    // Gera requisição e reserva FEFO (como Administrador/Dono ou via endpoint de produção com permissão)
    const reqRes = await app.inject({
      method: 'POST',
      url: `/api/v1/production/orders/${orderId}/requisition`,
      headers: { cookie: chefCookie },
      payload: { reserveImmediately: true },
    });
    expect(reqRes.statusCode).toBe(201);
    const requisition = (reqRes.json() as { requisition: { code: string; status: string } })
      .requisition;
    expect(requisition.code).toBe('REQ-0001');
    expect(requisition.status).toBe('reservada');

    // Confere que não permite duplicar requisição vinculada
    const dupReqRes = await app.inject({
      method: 'POST',
      url: `/api/v1/production/orders/${orderId}/requisition`,
      headers: { cookie: chefCookie },
      payload: { reserveImmediately: true },
    });
    expect(dupReqRes.statusCode).toBe(409);
  });

  it('gera PDF offline válido, arquiva em Anexos e recalcula porções ao atualizar convidados', async () => {
    const pdfRes = await app.inject({
      method: 'GET',
      url: `/api/v1/production/orders/${orderId}/pdf`,
      headers: { cookie: chefCookie },
    });
    expect(pdfRes.statusCode).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    const rawPdf = pdfRes.rawPayload.toString('latin1');
    expect(rawPdf.startsWith('%PDF-1.4')).toBe(true);
    expect(rawPdf.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(rawPdf).toContain('PROD-0001');

    const archiveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/production/orders/${orderId}/archive-pdf`,
      headers: { cookie: chefCookie },
      payload: {},
    });
    expect(archiveRes.statusCode).toBe(201);

    const attachmentsRes = await app.inject({
      method: 'GET',
      url: `/api/v1/attachments?entityType=ProductionOrder&entityId=${orderId}`,
      headers: { cookie: chefCookie },
    });
    expect(attachmentsRes.statusCode).toBe(200);
    expect((attachmentsRes.json() as unknown[]).length).toBe(1);

    // Recalcula para 100 adultos + 0 crianças => 10x = 20.000g
    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/production/orders/${orderId}`,
      headers: { cookie: chefCookie },
      payload: {
        title: 'Produção Casamento Mariana e Pedro (Revisado)',
        adultsCount: 100,
        childrenCount: 0,
        recalculateFromMenu: true,
      },
    });
    expect(updateRes.statusCode).toBe(200);

    const updatedDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/production/orders/${orderId}`,
      headers: { cookie: chefCookie },
    });
    const updatedItem = (
      updatedDetail.json() as {
        item: {
          guestCount: number;
          dishes: Array<{ scaleFactor: number }>;
          ingredients: Array<{ grossRequiredQty: number }>;
        };
      }
    ).item;
    expect(updatedItem.guestCount).toBe(100);
    expect(updatedItem.dishes[0]!.scaleFactor).toBe(10);
    expect(updatedItem.ingredients[0]!.grossRequiredQty).toBe(20000);
  });

  it('lista visão geral com KPIs e executa exclusão lógica', async () => {
    const overviewRes = await app.inject({
      method: 'GET',
      url: '/api/v1/production/overview',
      headers: { cookie: chefCookie },
    });
    expect(overviewRes.statusCode).toBe(200);
    const overview = overviewRes.json() as {
      kpis: { totalOrders: number; inKitchenCount: number };
      orders: Array<{ id: string }>;
    };
    expect(overview.kpis.totalOrders).toBe(1);
    expect(overview.kpis.inKitchenCount).toBe(1);

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/production/orders/${orderId}`,
      headers: { cookie: ownerCookie },
    });
    expect(deleteRes.statusCode).toBe(200);

    const afterDeleteRes = await app.inject({
      method: 'GET',
      url: `/api/v1/production/orders/${orderId}`,
      headers: { cookie: ownerCookie },
    });
    expect(afterDeleteRes.statusCode).toBe(404);
  });
});
