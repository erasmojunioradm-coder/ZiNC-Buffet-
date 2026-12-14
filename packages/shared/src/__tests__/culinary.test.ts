import { describe, expect, it } from 'vitest';
import {
  applyPercentageAdjustmentCents,
  calculateGrossFromNet,
  calculateLossPercent,
  calculatePackageEconomics,
  calculateRecipeTotals,
  calculateUnitConsumptionCost,
} from '../culinary.js';

describe('Cálculos culinários do ZiNC Buffet (shared)', () => {
  it('calcula conversão compra -> consumo e custo líquido com fator de perda', () => {
    // 1 kg comprado a R$ 80,00 (8000 centavos), fator 1000 g/kg, aproveitamento 80%
    const res = calculateUnitConsumptionCost(8000, 1000, 80);
    expect(res.grossCostPerConsumptionUnitCents).toBeCloseTo(8, 5);
    expect(res.netCostPerConsumptionUnitCents).toBeCloseTo(10, 5);
    expect(res.lossPercent).toBe(20);
  });

  it('calcula quantidade bruta a partir da líquida e percentual de perda', () => {
    expect(calculateGrossFromNet(800, 80)).toBe(1000);
    expect(calculateLossPercent(1000, 800)).toBe(20);
    expect(calculateLossPercent(500, 500)).toBe(0);
  });

  it('calcula custo total, por porção, por adulto e por criança da ficha técnica', () => {
    const totals = calculateRecipeTotals({
      yieldPortions: 20,
      adultAvgConsumption: 1,
      childAvgConsumption: 0.5,
      ingredients: [
        // Filé: R$ 80,00/kg -> R$ 0,08/g * 2000g = R$ 160,00 (16000 centavos)
        {
          grossQuantity: 2000,
          netQuantity: 1700,
          purchaseCostCents: 8000,
          conversionFactor: 1000,
        },
        // Creme de leite: R$ 20,00/L -> R$ 0,02/ml * 1000ml = R$ 20,00 (2000 centavos)
        {
          grossQuantity: 1000,
          netQuantity: 1000,
          purchaseCostCents: 2000,
          conversionFactor: 1000,
        },
      ],
    });

    expect(totals.totalCostCents).toBe(18000);
    expect(totals.costPerPortionCents).toBe(900);
    expect(totals.costPerAdultCents).toBe(900);
    expect(totals.costPerChildCents).toBe(450);
    expect(totals.totalGrossQuantity).toBe(3000);
    expect(totals.totalNetQuantity).toBe(2700);
    expect(totals.avgLossPercent).toBe(10);
  });

  it('calcula economia e margem do pacote de Buffet e reajuste percentual', () => {
    const econ = calculatePackageEconomics({
      basePricePerGuestCents: 15000,
      minGuests: 80,
      items: [
        { costPerAdultCents: 2200, costPerChildCents: 1100, servingsMultiplier: 1 },
        { costPerAdultCents: 800, costPerChildCents: 400, servingsMultiplier: 1.5 },
      ],
    });

    // 2200 + 800*1.5 = 3400
    expect(econ.estimatedCostPerGuestCents).toBe(3400);
    expect(econ.estimatedMarginPerGuestCents).toBe(11600);
    expect(econ.estimatedMinRevenueCents).toBe(1_200_000);
    expect(econ.estimatedMinCostCents).toBe(272_000);

    expect(applyPercentageAdjustmentCents(10000, 10)).toBe(11000);
    expect(applyPercentageAdjustmentCents(10000, -15)).toBe(8500);
  });
});
