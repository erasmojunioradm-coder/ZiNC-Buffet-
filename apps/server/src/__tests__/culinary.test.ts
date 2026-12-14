import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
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

describe('Etapa 6 — Insumos, fichas técnicas, pacotes, serviços extras e importação', () => {
  let tempDir: string;
  let dataPaths: DataPaths;
  let prisma: PrismaClient;
  let app: FastifyInstance;
  let ownerCookie = '';

  let fileSupplyId = '';
  let cremeSupplyId = '';
  let recipeId = '';
  let cakeRecipeId = '';
  let packageId = '';
  let extraServiceId = '';

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-etapa6-test-'));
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
          email: 'dono6@zincbuffet.local',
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
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('bloqueia acesso sem autenticação às rotas de insumos e cardápios', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/supplies' });
    expect(res.statusCode).toBe(401);
  });

  it('cadastra insumos com conversão compra->consumo, perda e validade padrão', async () => {
    // 1) Filé mignon: R$ 80,00/kg = 8000 centavos, 1 kg = 1000 g, 80% aproveitamento
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/v1/supplies',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Filé mignon bovino',
        supplyGroup: 'alimento',
        categoryLabel: 'Carnes',
        purchaseUnit: 'kg',
        consumptionUnit: 'g',
        conversionFactor: 1000,
        yieldPercent: 80,
        purchaseCostCents: 8000,
        defaultShelfLifeDays: 5,
        storageLocation: 'camara_fria',
        supplierName: 'Frigorífico Central',
        allergenInfo: 'Não contém',
      },
    });
    expect(res1.statusCode).toBe(201);
    const body1 = res1.json();
    expect(body1.code).toMatch(/^INS-/);
    expect(body1.lossPercent).toBe(20);
    expect(body1.grossConsumptionUnitCostCents).toBe(8);
    expect(body1.netConsumptionUnitCostCents).toBe(10);
    fileSupplyId = body1.id;

    // 2) Creme de leite: R$ 20,00/L = 2000 centavos, 1 L = 1000 ml, 100% aproveitamento
    const res2 = await app.inject({
      method: 'POST',
      url: '/api/v1/supplies',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Creme de leite fresco',
        supplyGroup: 'alimento',
        categoryLabel: 'Laticínios',
        purchaseUnit: 'L',
        consumptionUnit: 'ml',
        conversionFactor: 1000,
        yieldPercent: 100,
        purchaseCostCents: 2000,
        defaultShelfLifeDays: 10,
        storageLocation: 'camara_fria',
        allergenInfo: 'Contém lactose',
      },
    });
    expect(res2.statusCode).toBe(201);
    cremeSupplyId = res2.json().id;
  });

  it('cria fichas técnicas (incluindo bolo com massa e recheio), calcula custos e duplica ficha', async () => {
    const recRes = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Escalope ao Molho Cremoso',
        category: 'pratos_principais',
        serviceFormat: 'Almoço ou Jantar',
        prepSummary: 'Selar os medalhões e servir com molho quente.',
        yieldPortions: 20,
        yieldUnit: 'porções',
        adultAvgConsumption: 1,
        childAvgConsumption: 0.5,
        ingredients: [
          {
            supplyItemId: fileSupplyId,
            grossQuantity: 2000,
            netQuantity: 1600,
            unit: 'g',
          },
          {
            supplyItemId: cremeSupplyId,
            grossQuantity: 1000,
            netQuantity: 1000,
            unit: 'ml',
          },
        ],
      },
    });
    expect(recRes.statusCode).toBe(201);
    const rec = recRes.json();
    expect(rec.code).toMatch(/^FIC-/);
    // 2000 * 8 = 16000 + 1000 * 2 = 2000 -> total 18000 centavos (R$ 180,00)
    expect(rec.totalCostCents).toBe(18000);
    expect(rec.costPerPortionCents).toBe(900);
    expect(rec.costPerAdultCents).toBe(900);
    expect(rec.costPerChildCents).toBe(450);
    recipeId = rec.id;

    // Bolo com massa e recheio
    const cakeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Bolo Festivo ZiNC',
        category: 'bolos',
        serviceFormat: 'Casamento',
        cakeMass: 'Pão de ló de baunilha',
        cakeFilling: 'Ninho trufado com morango',
        yieldPortions: 50,
        yieldUnit: 'fatias',
        adultAvgConsumption: 1,
        childAvgConsumption: 1,
        ingredients: [
          {
            supplyItemId: cremeSupplyId,
            grossQuantity: 2500,
            netQuantity: 2500,
            unit: 'ml',
          },
        ],
      },
    });
    expect(cakeRes.statusCode).toBe(201);
    expect(cakeRes.json().cakeMass).toBe('Pão de ló de baunilha');
    cakeRecipeId = cakeRes.json().id;

    // Duplicação de ficha
    const dupRes = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/duplicate`,
      headers: { cookie: ownerCookie },
    });
    expect(dupRes.statusCode).toBe(201);
    expect(dupRes.json().name).toContain('(Cópia)');
    expect(dupRes.json().totalCostCents).toBe(18000);
  });

  it('cria pacote de Buffet e recalcula receitas e pacotes em cascata quando o insumo é reajustado', async () => {
    const pkgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/packages',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Jantar Clássico ZiNC',
        eventProfile: 'Almoço/Jantar Completo',
        serviceFormat: 'Almoço ou Jantar',
        customizable: true,
        basePricePerGuestCents: 14000,
        childPriceCents: 7000,
        minGuests: 80,
        items: [
          { recipeId, category: 'pratos_principais', servingsMultiplier: 1 },
          { recipeId: cakeRecipeId, category: 'bolos', servingsMultiplier: 1 },
        ],
      },
    });
    expect(pkgRes.statusCode).toBe(201);
    const pkg = pkgRes.json();
    // Escalope adulto: 900; Bolo adulto: (2500*2)/50 = 100 -> soma = 1000
    expect(pkg.estimatedCostPerGuestCents).toBe(1000);
    expect(pkg.estimatedMarginPerGuestCents).toBe(13000);
    packageId = pkg.id;

    // Duplica pacote
    const dupPkg = await app.inject({
      method: 'POST',
      url: `/api/v1/packages/${packageId}/duplicate`,
      headers: { cookie: ownerCookie },
    });
    expect(dupPkg.statusCode).toBe(201);

    // Atualiza o custo do Filé mignon de R$ 80,00 para R$ 100,00 (+25% -> 10000 centavos)
    const updateSupRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/supplies/${fileSupplyId}`,
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Filé mignon bovino',
        supplyGroup: 'alimento',
        purchaseUnit: 'kg',
        consumptionUnit: 'g',
        conversionFactor: 1000,
        yieldPercent: 80,
        purchaseCostCents: 10000,
        defaultShelfLifeDays: 5,
        storageLocation: 'camara_fria',
      },
    });
    expect(updateSupRes.statusCode).toBe(200);

    // Verifica que a receita recalculou: 2000*10 + 1000*2 = 22000 -> 1100/adulto
    const recipesAfter = await app.inject({
      method: 'GET',
      url: '/api/v1/recipes',
      headers: { cookie: ownerCookie },
    });
    const updatedRec = recipesAfter
      .json()
      .find((r: { id: string }) => r.id === recipeId);
    expect(updatedRec.totalCostCents).toBe(22000);
    expect(updatedRec.costPerAdultCents).toBe(1100);

    // Verifica que o pacote recalculou em cascata: 1100 + 100 = 1200
    const pkgsAfter = await app.inject({
      method: 'GET',
      url: '/api/v1/packages',
      headers: { cookie: ownerCookie },
    });
    const updatedPkg = pkgsAfter.json().find((p: { id: string }) => p.id === packageId);
    expect(updatedPkg.estimatedCostPerGuestCents).toBe(1200);
    expect(updatedPkg.estimatedMarginPerGuestCents).toBe(12800);

    // Reajuste em massa +10% nos insumos
    const bulkSupRes = await app.inject({
      method: 'POST',
      url: '/api/v1/supplies/bulk-adjust',
      headers: { cookie: ownerCookie },
      payload: {
        percent: 10,
        ids: [fileSupplyId],
        reason: 'Reajuste frigorífico',
      },
    });
    expect(bulkSupRes.statusCode).toBe(200);
    expect(bulkSupRes.json().updatedCount).toBe(1);
    expect(bulkSupRes.json().updatedRecipeCount).toBeGreaterThanOrEqual(1);
    expect(bulkSupRes.json().updatedPackageCount).toBeGreaterThanOrEqual(1);
  });

  it('cadastra serviços extras e aplica reajuste em massa nos pacotes e serviços', async () => {
    const srvRes = await app.inject({
      method: 'POST',
      url: '/api/v1/extra-services',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Bar de Drinks com Bartender',
        category: 'bartender',
        pricingMode: 'fixo',
        salePriceCents: 250000,
        estimatedCostCents: 110000,
        minQuantity: 1,
        description: 'Open bar completo por 5 horas.',
      },
    });
    expect(srvRes.statusCode).toBe(201);
    expect(srvRes.json().marginCents).toBe(140000);
    extraServiceId = srvRes.json().id;

    const bulkSrvRes = await app.inject({
      method: 'POST',
      url: '/api/v1/extra-services/bulk-adjust',
      headers: { cookie: ownerCookie },
      payload: {
        percent: 10,
        ids: [extraServiceId],
      },
    });
    expect(bulkSrvRes.statusCode).toBe(200);

    const listSrv = await app.inject({
      method: 'GET',
      url: '/api/v1/extra-services',
      headers: { cookie: ownerCookie },
    });
    const updatedSrv = listSrv.json().find((s: { id: string }) => s.id === extraServiceId);
    expect(updatedSrv.salePriceCents).toBe(275000);

    // Reajuste em massa nos pacotes
    const bulkPkgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/packages/bulk-adjust',
      headers: { cookie: ownerCookie },
      payload: { percent: 10, ids: [packageId] },
    });
    expect(bulkPkgRes.statusCode).toBe(200);
  });

  it('gera relatório de consumo, desperdício e custo simulado para um pacote', async () => {
    const repRes = await app.inject({
      method: 'GET',
      url: `/api/v1/culinary/report?packageId=${packageId}&adults=100&children=20`,
      headers: { cookie: ownerCookie },
    });
    expect(repRes.statusCode).toBe(200);
    const rep = repRes.json();
    expect(rep.simulation.adults).toBe(100);
    expect(rep.simulation.children).toBe(20);
    expect(rep.supplyConsumption.length).toBeGreaterThanOrEqual(2);
    expect(rep.recipeWasteRows.length).toBeGreaterThanOrEqual(2);
    expect(rep.simulation.totalEstimatedCostCents).toBeGreaterThan(0);
  });

  it('baixa modelo Excel e importa insumos e fichas técnicas em lote com validação', async () => {
    const tplRes = await app.inject({
      method: 'GET',
      url: '/api/v1/import/templates/supplies?format=xlsx',
      headers: { cookie: ownerCookie },
    });
    expect(tplRes.statusCode).toBe(200);

    // Gera planilha Excel de insumos em memória
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Insumos');
    sheet.addRow([
      'Nome do insumo',
      'Grupo',
      'Unidade compra',
      'Unidade consumo',
      'Fator conversao',
      'Aproveitamento',
      'Custo compra',
    ]);
    sheet.addRow(['Arroz Arbóreo Importado', 'alimento', 'kg', 'g', '1000', '100', '28,50']);
    sheet.addRow(['', 'alimento', 'kg', 'g', '1000', '100', '10,00']); // linha inválida sem nome
    const buffer = Buffer.from(await wb.xlsx.writeBuffer());

    const parseRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/parse',
      headers: { cookie: ownerCookie },
      payload: {
        kind: 'supplies',
        fileName: 'insumos.xlsx',
        dataBase64: buffer.toString('base64'),
      },
    });
    expect(parseRes.statusCode).toBe(200);
    const parsed = parseRes.json();
    expect(parsed.totalRows).toBe(2);

    const previewRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/supplies/preview',
      headers: { cookie: ownerCookie },
      payload: {
        rows: parsed.rows,
        mapping: parsed.suggestedMapping,
        skipDuplicates: true,
      },
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.json().validCount).toBe(1);
    expect(previewRes.json().errorCount).toBe(1);

    const commitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/supplies/commit',
      headers: { cookie: ownerCookie },
      payload: {
        rows: parsed.rows,
        mapping: parsed.suggestedMapping,
        skipDuplicates: true,
      },
    });
    expect(commitRes.statusCode).toBe(201);
    expect(commitRes.json().importedCount).toBe(1);
    expect(commitRes.json().errorCount).toBe(1);

    // Importa ficha técnica via CSV referenciando o Arroz Arbóreo Importado
    const csvRecipes = Buffer.from(
      'Nome;Categoria;Rendimento;Ingredientes\nRisoto Importado;pratos_principais;15;Arroz Arbóreo Importado:1500:1500\n',
      'utf8',
    );
    const parseRecRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/parse',
      headers: { cookie: ownerCookie },
      payload: {
        kind: 'recipes',
        fileName: 'fichas.csv',
        dataBase64: csvRecipes.toString('base64'),
      },
    });
    expect(parseRecRes.statusCode).toBe(200);

    const commitRecRes = await app.inject({
      method: 'POST',
      url: '/api/v1/import/recipes/commit',
      headers: { cookie: ownerCookie },
      payload: {
        rows: parseRecRes.json().rows,
        mapping: parseRecRes.json().suggestedMapping,
        skipDuplicates: true,
      },
    });
    expect(commitRecRes.statusCode).toBe(201);
    expect(commitRecRes.json().importedCount).toBe(1);
  });
});
