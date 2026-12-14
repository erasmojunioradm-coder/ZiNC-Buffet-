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

const SAMPLE_NFE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc>
  <NFe>
    <infNFe Id="NFe35261211222333000181550010000012341000012345" versao="4.00">
      <ide>
        <nNF>1234</nNF>
        <dhEmi>2026-12-10T10:00:00-03:00</dhEmi>
      </ide>
      <emit>
        <CNPJ>22333444000155</CNPJ>
        <xNome>Frigorífico Nobre Ltda</xNome>
      </emit>
      <det nItem="1">
        <prod>
          <cProd>CARNE01</cProd>
          <cEAN>7891234567890</cEAN>
          <xProd>Filé Mignon Limpo</xProd>
          <uCom>KG</uCom>
          <qCom>10.0000</qCom>
          <vUnCom>85.00</vUnCom>
          <vProd>850.00</vProd>
        </prod>
      </det>
      <total>
        <ICMSTot>
          <vNF>850.00</vNF>
        </ICMSTot>
      </total>
    </infNFe>
  </NFe>
</nfeProc>`;

describe('Etapa 8 — Estoque, Compras, Inventário, Patrimônio, FEFO e Reservas por Evento', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';

  let supplyCarneId = '';
  let supplyBebidaId = '';
  let supplyDescartavelId = '';
  let purchaseOrderId = '';
  let poItemId = '';
  let assetId = '';
  let reqAId = '';
  let reqAItemId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa8-test-'));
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
          name: 'Dono ZiNC',
          cpf: '52998224725',
          email: 'dono8@zincbuffet.local',
          password: 'SenhaForte123',
        },
        company: {
          tradeName: 'ZiNC Buffet',
          legalName: 'ZiNC Buffet Eventos Ltda',
          cnpj: '11222333000181',
          legalResponsibleName: 'Dono ZiNC',
          legalResponsibleCpf: '52998224725',
        },
      },
    });
    expect(setupRes.statusCode).toBe(201);
    ownerCookie = extractSessionCookie(setupRes.headers);

    // Cria 3 insumos (alimento, bebida, descartável)
    const carneRes = await app.inject({
      method: 'POST',
      url: '/api/v1/supplies',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Filé Mignon Limpo',
        supplyGroup: 'alimento',
        categoryLabel: 'Carnes',
        purchaseUnit: 'kg',
        consumptionUnit: 'g',
        conversionFactor: 1000,
        yieldPercent: 95,
        purchaseCostCents: 8000,
        minStockConsumption: 2000,
        storageLocation: 'camara_fria',
        barcode: '7891234567890',
      },
    });
    expect(carneRes.statusCode).toBe(201);
    supplyCarneId = carneRes.json().id;

    const bebidaRes = await app.inject({
      method: 'POST',
      url: '/api/v1/supplies',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Refrigerante Guaraná Lata',
        supplyGroup: 'bebida',
        categoryLabel: 'Refrigerantes',
        purchaseUnit: 'fardo',
        consumptionUnit: 'un',
        conversionFactor: 12,
        yieldPercent: 100,
        purchaseCostCents: 3600,
        minStockConsumption: 24,
        storageLocation: 'adega',
      },
    });
    expect(bebidaRes.statusCode).toBe(201);
    supplyBebidaId = bebidaRes.json().id;

    const descRes = await app.inject({
      method: 'POST',
      url: '/api/v1/supplies',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Guardanapo Folha Dupla',
        supplyGroup: 'descartavel_consumo',
        categoryLabel: 'Descartáveis',
        purchaseUnit: 'pct',
        consumptionUnit: 'un',
        conversionFactor: 100,
        yieldPercent: 100,
        purchaseCostCents: 1500,
        minStockConsumption: 200,
        storageLocation: 'deposito_descartaveis',
      },
    });
    expect(descRes.statusCode).toBe(201);
    supplyDescartavelId = descRes.json().id;
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('bloqueia XML malicioso (XXE) e importa XML de NF-e válido associando EAN ao insumo', async () => {
    const xxeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/purchases/parse-nfe-xml',
      headers: { cookie: ownerCookie },
      payload: { xmlContent: '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe "bad">]><nfeProc/>' },
    });
    expect(xxeRes.statusCode).toBe(400);

    const nfeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/purchases/parse-nfe-xml',
      headers: { cookie: ownerCookie },
      payload: { xmlContent: SAMPLE_NFE_XML },
    });
    expect(nfeRes.statusCode).toBe(200);
    const body = nfeRes.json();
    expect(body.nfe.nfeNumber).toBe('1234');
    expect(body.nfe.items[0].matchedSupplyId).toBe(supplyCarneId);
  });

  it('cria pedido de compra e executa recebimento parcial gerando lote, histórico de preço e conta a pagar', async () => {
    const poRes = await app.inject({
      method: 'POST',
      url: '/api/v1/purchases',
      headers: { cookie: ownerCookie },
      payload: {
        supplierName: 'Frigorífico Nobre Ltda',
        classification: 'insumo_alimenticio',
        orderDate: '2026-12-10',
        nfeNumber: '1234',
        items: [
          {
            supplyItemId: supplyCarneId,
            itemName: 'Filé Mignon Limpo',
            classification: 'insumo_alimenticio',
            purchaseUnit: 'kg',
            conversionFactor: 1000,
            quantityOrdered: 10,
            unitCostCents: 8500,
            storageLocation: 'camara_fria',
          },
        ],
      },
    });
    expect(poRes.statusCode).toBe(201);
    const po = poRes.json().item;
    purchaseOrderId = po.id;
    poItemId = po.items[0].id;

    // Recebe 4 kg de 10 kg (recebimento parcial)
    const recvRes = await app.inject({
      method: 'POST',
      url: `/api/v1/purchases/${purchaseOrderId}/receive`,
      headers: { cookie: ownerCookie },
      payload: {
        receivedDate: '2026-12-10',
        generatePayable: true,
        installmentsCount: 1,
        firstDueDate: '2026-12-20',
        paymentMethod: 'boleto',
        items: [
          {
            purchaseItemId: poItemId,
            quantityReceived: 4,
            lotNumber: 'L-NOBRE-01',
            expiryDate: '2026-12-28',
            storageLocation: 'camara_fria',
          },
        ],
      },
    });
    expect(recvRes.statusCode).toBe(200);
    expect(recvRes.json().item.status).toBe('recebido_parcial');
    expect(recvRes.json().item.financeEntryId).toBeTruthy();

    const overviewRes = await app.inject({
      method: 'GET',
      url: '/api/v1/inventory/overview?referenceDate=2026-12-15',
      headers: { cookie: ownerCookie },
    });
    expect(overviewRes.statusCode).toBe(200);
    const ov = overviewRes.json();
    const carnePos = ov.positions.find((p: { supplyItemId: string }) => p.supplyItemId === supplyCarneId);
    expect(carnePos.onHandQty).toBe(4000);
    expect(ov.priceHistory.length).toBeGreaterThanOrEqual(1);
    // Alerta de validade próxima (2026-12-28 está dentro de 15 dias de 2026-12-15)
    expect(ov.alerts.some((a: { kind: string; supplyItemId: string }) => a.kind === 'vencendo' && a.supplyItemId === supplyCarneId)).toBe(true);
  });

  it('baixa lote pela validade mais próxima (FEFO) e atualiza saldo corretamente', async () => {
    // Dá entrada em segundo lote com validade mais longa
    const lot2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/lots/entry',
      headers: { cookie: ownerCookie },
      payload: {
        supplyItemId: supplyCarneId,
        lotNumber: 'L-NOBRE-02',
        expiryDate: '2027-02-20',
        storageLocation: 'camara_fria',
        quantityInPurchaseUnits: 6,
        unitPurchaseCostCents: 8500,
        reason: 'Segundo lote com validade mais longa',
      },
    });
    expect(lot2Res.statusCode).toBe(201);

    // Baixa 5.000g sem informar lote: deve consumir 4.000g de L-NOBRE-01 (vence 2026-12-28) e 1.000g de L-NOBRE-02
    const exitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/movements',
      headers: { cookie: ownerCookie },
      payload: {
        supplyItemId: supplyCarneId,
        movementType: 'saida',
        quantityConsumption: 5000,
        storageLocation: 'camara_fria',
        reason: 'Teste de consumo FEFO',
      },
    });
    expect(exitRes.statusCode).toBe(201);
    const exitData = exitRes.json();
    expect(exitData.allocation.slices[0].lotNumber).toBe('L-NOBRE-01');
    expect(exitData.allocation.slices[0].allocatedQty).toBe(4000);
    expect(exitData.allocation.slices[1].lotNumber).toBe('L-NOBRE-02');
    expect(exitData.allocation.slices[1].allocatedQty).toBe(1000);

    const ov = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/inventory/overview?referenceDate=2026-12-15',
        headers: { cookie: ownerCookie },
      })
    ).json();
    const carnePos = ov.positions.find((p: { supplyItemId: string }) => p.supplyItemId === supplyCarneId);
    expect(carnePos.onHandQty).toBe(5000);
  });

  it('reserva estoque para evento, bloqueia evento simultâneo conflitante, faz baixa e devolve sobra aproveitável', async () => {
    // Cria requisição A pedindo 4.000g dos 5.000g livres
    const reqARes = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/requisitions',
      headers: { cookie: ownerCookie },
      payload: {
        eventTitle: 'Casamento Sábado Noite',
        eventDate: '2026-12-20',
        guestCount: 120,
        adultsCount: 100,
        childrenCount: 20,
        responsibleName: 'Chef Marcos',
        reserveImmediately: true,
        items: [
          {
            supplyItemId: supplyCarneId,
            requestedQtyConsumption: 4000,
          },
        ],
      },
    });
    expect(reqARes.statusCode).toBe(201);
    reqAId = reqARes.json().item.id;
    reqAItemId = reqARes.json().item.items[0].id;
    expect(reqARes.json().item.status).toBe('reservada');

    // Requisição B simultânea tentando reservar 2.000g (só há 1.000g livres) -> deve retornar 409 CONFLICT
    const reqBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/requisitions',
      headers: { cookie: ownerCookie },
      payload: {
        eventTitle: 'Festa 15 Anos Simultânea',
        eventDate: '2026-12-20',
        guestCount: 80,
        adultsCount: 80,
        childrenCount: 0,
        reserveImmediately: true,
        items: [
          {
            supplyItemId: supplyCarneId,
            requestedQtyConsumption: 2000,
          },
        ],
      },
    });
    expect(reqBRes.statusCode).toBe(409);

    // Retira requisição A para produção
    const withdrawRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory/requisitions/${reqAId}/withdraw`,
      headers: { cookie: ownerCookie },
      payload: {},
    });
    expect(withdrawRes.statusCode).toBe(200);
    expect(withdrawRes.json().item.status).toBe('retirada_producao');

    // Tentar devolver sobra sem autorização sanitária deve falhar (400)
    const badReturnRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory/requisitions/${reqAId}/return`,
      headers: { cookie: ownerCookie },
      payload: {
        foodSafetyAuthorized: false,
        items: [
          {
            itemId: reqAItemId,
            usedQtyConsumption: 3500,
            usableLeftoverQty: 500,
            discardedLeftoverQty: 0,
            lostQty: 0,
            returnStorageLocation: 'camara_fria',
          },
        ],
      },
    });
    expect(badReturnRes.statusCode).toBe(400);

    // Devolve 500g de sobra aproveitável com autorização sanitária
    const goodReturnRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory/requisitions/${reqAId}/return`,
      headers: { cookie: ownerCookie },
      payload: {
        foodSafetyAuthorized: true,
        items: [
          {
            itemId: reqAItemId,
            usedQtyConsumption: 3500,
            usableLeftoverQty: 500,
            discardedLeftoverQty: 0,
            lostQty: 0,
            returnStorageLocation: 'camara_fria',
          },
        ],
      },
    });
    expect(goodReturnRes.statusCode).toBe(200);
    expect(goodReturnRes.json().item.status).toBe('retorno_concluido');

    // Saldo voltou para 1.500g (5.000 - 4.000 + 500)
    const ovAfter = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/inventory/overview?referenceDate=2026-12-15',
        headers: { cookie: ownerCookie },
      })
    ).json();
    const carnePos = ovAfter.positions.find(
      (p: { supplyItemId: string }) => p.supplyItemId === supplyCarneId,
    );
    expect(carnePos.onHandQty).toBe(1500);
  });

  it('executa inventário físico de bebidas/descartáveis e utensílios/patrimônio com aprovação auditável', async () => {
    // Entrada inicial bebida e descartável
    await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/lots/entry',
      headers: { cookie: ownerCookie },
      payload: {
        supplyItemId: supplyBebidaId,
        lotNumber: 'BEB-01',
        expiryDate: '2027-06-01',
        storageLocation: 'adega',
        quantityInPurchaseUnits: 5, // 60 latas
        unitPurchaseCostCents: 3600,
        isInitialBalance: true,
        reason: 'Saldo inicial adega',
      },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/lots/entry',
      headers: { cookie: ownerCookie },
      payload: {
        supplyItemId: supplyDescartavelId,
        lotNumber: 'DESC-01',
        storageLocation: 'deposito_descartaveis',
        quantityInPurchaseUnits: 2, // 200 un
        unitPurchaseCostCents: 1500,
        isInitialBalance: true,
        reason: 'Saldo inicial descartáveis',
      },
    });

    // Cria sessão de inventário de insumos
    const invInsumosRes = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/sessions',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Inventário Geral Insumos',
        scope: 'insumos',
        location: 'geral',
      },
    });
    expect(invInsumosRes.statusCode).toBe(201);
    const invSession = invInsumosRes.json().item;
    const bebidaRow = invSession.counts.find(
      (c: { supplyItemId: string }) => c.supplyItemId === supplyBebidaId,
    );
    expect(bebidaRow).toBeTruthy();

    // Contagem diverge de 60 para 56 latas
    const countRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory/sessions/${invSession.id}/count`,
      headers: { cookie: ownerCookie },
      payload: {
        countId: bebidaRow.id,
        countedQty: 56,
        justification: '4 latas avariadas na conferência da adega',
      },
    });
    expect(countRes.statusCode).toBe(200);
    expect(countRes.json().countRow.differenceQty).toBe(-4);

    const approveInsumosRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory/sessions/${invSession.id}/approve`,
      headers: { cookie: ownerCookie },
      payload: { decision: 'aprovar', notes: 'Conferido pelo gestor' },
    });
    expect(approveInsumosRes.statusCode).toBe(200);
    expect(approveInsumosRes.json().item.status).toBe('aprovada');

    // Cadastra utensílio/patrimônio e faz inventário patrimonial
    const assetRes = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/assets',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Rechaud Inox Retangular 9L',
        category: 'panelas_rechauds',
        controlMode: 'lote_quantidade',
        quantity: 12,
        location: 'cozinha',
        condition: 'otimo',
        acquisitionDate: '2025-12-15',
        acquisitionCostCents: 600000,
        isPatrimonial: true,
        annualDepreciationRateBps: 1000,
      },
    });
    expect(assetRes.statusCode).toBe(201);
    assetId = assetRes.json().item.id;

    const invPatRes = await app.inject({
      method: 'POST',
      url: '/api/v1/inventory/sessions',
      headers: { cookie: ownerCookie },
      payload: {
        title: 'Inventário Patrimonial Cozinha',
        scope: 'patrimonio',
        location: 'cozinha',
      },
    });
    expect(invPatRes.statusCode).toBe(201);
    const patSession = invPatRes.json().item;
    const rechaudRow = patSession.counts.find(
      (c: { assetId: string }) => c.assetId === assetId,
    );
    expect(rechaudRow.systemQty).toBe(12);

    await app.inject({
      method: 'POST',
      url: `/api/v1/inventory/sessions/${patSession.id}/count`,
      headers: { cookie: ownerCookie },
      payload: {
        countId: rechaudRow.id,
        countedQty: 11,
        assetFinding: 'avariado',
        justification: '1 cuba amassada no último evento',
      },
    });

    const approvePatRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory/sessions/${patSession.id}/approve`,
      headers: { cookie: ownerCookie },
      payload: { decision: 'aprovar' },
    });
    expect(approvePatRes.statusCode).toBe(200);

    // Exportação para contador retorna valor depreciado
    const exportRes = await app.inject({
      method: 'GET',
      url: '/api/v1/inventory/assets/accountant-export?referenceDate=2026-12-15',
      headers: { cookie: ownerCookie },
    });
    expect(exportRes.statusCode).toBe(200);
    const exportedAsset = exportRes.json().items.find((a: { id: string }) => a.id === assetId);
    expect(exportedAsset.quantity).toBe(11);
    expect(exportedAsset.depreciatedCents).toBeGreaterThan(0);

    // Relatórios (Curva ABC, perdas e lista agrupada) respondem 200
    const reportsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/inventory/reports?referenceDate=2026-12-15',
      headers: { cookie: ownerCookie },
    });
    expect(reportsRes.statusCode).toBe(200);
    expect(reportsRes.json().abcCurve.length).toBeGreaterThanOrEqual(1);

    const groupedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/inventory/grouped-shopping-list',
      headers: { cookie: ownerCookie },
    });
    expect(groupedRes.statusCode).toBe(200);
    expect(groupedRes.json().items.length).toBeGreaterThanOrEqual(1);
  });
});
