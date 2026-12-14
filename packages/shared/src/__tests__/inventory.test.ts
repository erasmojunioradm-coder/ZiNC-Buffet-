import { describe, expect, it } from 'vitest';
import {
  allocateLotsFefo,
  calculateAssetDepreciation,
  computeAbcClassification,
  computeGroupedShoppingList,
  evaluateLotExpiryStatus,
  sortLotsByFefo,
} from '../inventory.js';

describe('Etapa 8 — Regras puras de Estoque (FEFO, validade, depreciação, Curva ABC e Lista Agrupada)', () => {
  it('ordena lotes por validade mais próxima (FEFO) e aloca respeitando reservas', () => {
    const lots = [
      {
        id: 'l-later',
        lotNumber: 'L2',
        expiryDate: '2026-12-30',
        storageLocation: 'camara_fria',
        remainingQtyConsumption: 500,
        reservedQtyConsumption: 0,
        unitCostCents: 4000,
      },
      {
        id: 'l-soon',
        lotNumber: 'L1',
        expiryDate: '2026-12-10',
        storageLocation: 'camara_fria',
        remainingQtyConsumption: 300,
        reservedQtyConsumption: 100,
        unitCostCents: 3800,
      },
      {
        id: 'l-noexp',
        lotNumber: 'L3',
        expiryDate: '',
        storageLocation: 'despensa_seca',
        remainingQtyConsumption: 200,
        reservedQtyConsumption: 0,
        unitCostCents: 3500,
      },
    ];

    const sorted = sortLotsByFefo(lots);
    expect(sorted.map((l) => l.id)).toEqual(['l-soon', 'l-later', 'l-noexp']);

    const alloc = allocateLotsFefo({
      lots,
      quantityNeeded: 350,
      useAvailableOnly: true,
    });
    expect(alloc.allocatedTotalQty).toBe(350);
    expect(alloc.shortfallQty).toBe(0);
    expect(alloc.slices).toHaveLength(2);
    expect(alloc.slices[0]).toMatchObject({ lotId: 'l-soon', allocatedQty: 200 });
    expect(alloc.slices[1]).toMatchObject({ lotId: 'l-later', allocatedQty: 150 });
  });

  it('classifica corretamente status de validade de lotes', () => {
    expect(evaluateLotExpiryStatus('2026-12-01', '2026-12-10', 15)).toBe('vencido');
    expect(evaluateLotExpiryStatus('2026-12-20', '2026-12-10', 15)).toBe('vencendo');
    expect(evaluateLotExpiryStatus('2027-02-01', '2026-12-10', 15)).toBe('ok');
    expect(evaluateLotExpiryStatus('', '2026-12-10', 15)).toBe('sem_validade');
  });

  it('calcula depreciação acumulada e valor contábil de patrimônio', () => {
    const dep = calculateAssetDepreciation({
      acquisitionCostCents: 1000000, // R$ 10.000,00
      acquisitionDate: '2025-12-14',
      annualDepreciationRateBps: 1000, // 10% a.a.
      residualValueCents: 100000,
      referenceDate: '2026-12-14',
    });
    expect(dep.elapsedDays).toBe(365);
    expect(dep.depreciatedCents).toBe(100000);
    expect(dep.bookValueCents).toBe(900000);
  });

  it('classifica itens na Curva ABC corretamente', () => {
    const abc = computeAbcClassification([
      { id: '1', name: 'Filé Mignon', valueCents: 80000 },
      { id: '2', name: 'Salmão', valueCents: 15000 },
      { id: '3', name: 'Orégano', valueCents: 5000 },
    ]);
    expect(abc[0]!.abcClass).toBe('A');
    expect(abc[1]!.abcClass).toBe('B');
    expect(abc[2]!.abcClass).toBe('C');
  });

  it('gera lista de compras agrupada somando eventos e descontando estoque livre', () => {
    const grouped = computeGroupedShoppingList([
      {
        supplyItemId: 's1',
        supplyCode: 'INS-0001',
        supplyName: 'Alcatra Bovina',
        purchaseUnit: 'kg',
        consumptionUnit: 'g',
        conversionFactor: 1000,
        purchaseCostCents: 4500,
        minStockConsumption: 5000,
        onHandQty: 12000,
        alreadyReservedElsewhereQty: 4000,
        demands: [
          {
            requisitionId: 'r1',
            requisitionCode: 'REQ-0001',
            eventTitle: 'Casamento Ana',
            eventDate: '2026-12-20',
            neededQtyConsumption: 10000,
            alreadyReservedForThisReqQty: 0,
          },
          {
            requisitionId: 'r2',
            requisitionCode: 'REQ-0002',
            eventTitle: '15 Anos Júlia',
            eventDate: '2026-12-21',
            neededQtyConsumption: 8000,
            alreadyReservedForThisReqQty: 0,
          },
        ],
      },
    ]);

    expect(grouped).toHaveLength(1);
    const row = grouped[0]!;
    expect(row.totalEventDemandQty).toBe(18000);
    expect(row.freeAvailableQty).toBe(8000);
    expect(row.shortfallForEventsQty).toBe(10000);
    expect(row.shortfallWithMinStockQty).toBe(15000);
    expect(row.suggestedPurchaseUnits).toBe(15);
    expect(row.memoryText).toContain('Casamento Ana');
    expect(row.memoryText).toContain('15 Anos Júlia');
  });
});
