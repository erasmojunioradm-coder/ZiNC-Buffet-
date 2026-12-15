import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KITCHEN_PRODUCTION_TASKS,
  calculateIngredientStockBalance,
  calculateRecipeBatchScaling,
  inferStationFromMenuCategory,
  productionOrderCreateSchema,
  productionTaskCreateSchema,
  summarizeProductionProgress,
} from '../production.js';

describe('Regras de Produção e Cozinha (@zinc/shared)', () => {
  it('calcula fator de escala para adultos e crianças considerando servingsMultiplier', () => {
    const res = calculateRecipeBatchScaling({
      adultsCount: 80,
      childrenCount: 20,
      adultAvgConsumption: 1,
      childAvgConsumption: 0.5,
      servingsMultiplier: 1,
      yieldPortions: 10,
    });

    // 80 * 1 + 20 * 0.5 = 90 porções / 10 rendimento = 9x
    expect(res.equivalentPortions).toBe(90);
    expect(res.scaleFactor).toBe(9);
    expect(res.plannedPortions).toBe(90);
  });

  it('calcula falta de estoque e unidades de compra necessárias', () => {
    const ok = calculateIngredientStockBalance({
      grossRequiredQty: 5000,
      conversionFactor: 1000,
      onHandQty: 8000,
      freeAvailableQty: 6000,
    });
    expect(ok.stockStatus).toBe('disponivel');
    expect(ok.shortageQty).toBe(0);
    expect(ok.purchaseUnitsToBuy).toBe(0);

    const partial = calculateIngredientStockBalance({
      grossRequiredQty: 5000,
      conversionFactor: 1000,
      onHandQty: 4000,
      freeAvailableQty: 2500,
    });
    expect(partial.stockStatus).toBe('parcial');
    expect(partial.shortageQty).toBe(2500);
    expect(partial.purchaseUnitsToBuy).toBe(2.5);

    const missing = calculateIngredientStockBalance({
      grossRequiredQty: 1500,
      conversionFactor: 1000,
      onHandQty: 1000,
      freeAvailableQty: 0,
    });
    expect(missing.stockStatus).toBe('em_falta');
    expect(missing.shortageQty).toBe(1500);
    expect(missing.purchaseUnitsToBuy).toBe(1.5);
  });

  it('consolida progresso do checklist D-7 a Pós-Evento e mapeia praças', () => {
    expect(inferStationFromMenuCategory('bolos')).toBe('confeitaria_bolos');
    expect(inferStationFromMenuCategory('estacao_gourmet_churrasco')).toBe('churrasco');
    expect(inferStationFromMenuCategory('bebidas_alcoolicas')).toBe('copa_bebidas');
    expect(inferStationFromMenuCategory('entradas')).toBe('garde_manger');
    expect(inferStationFromMenuCategory('pratos_principais')).toBe('cozinha_quente');

    const tasks = DEFAULT_KITCHEN_PRODUCTION_TASKS.map((t, idx) => ({
      phase: t.phase,
      completed: idx < 5,
    }));
    const summary = summarizeProductionProgress(tasks);
    expect(summary.totalTasks).toBe(DEFAULT_KITCHEN_PRODUCTION_TASKS.length);
    expect(summary.completedTasks).toBe(5);
    expect(summary.progressPercent).toBe(50);
    expect(summary.pendingCount).toBe(DEFAULT_KITCHEN_PRODUCTION_TASKS.length - 5);
  });

  it('valida schemas de criação de ordem e tarefa da cozinha', () => {
    const order = productionOrderCreateSchema.parse({
      buffetEventId: 'evt-1',
      adultsCount: 100,
      childrenCount: 25,
      reserveStockImmediately: true,
    });
    expect(order.adultsCount).toBe(100);
    expect(order.reserveStockImmediately).toBe(true);

    const task = productionTaskCreateSchema.parse({
      phase: 'D-1',
      station: 'confeitaria_bolos',
      title: 'Rechear bolo 3 andares',
      scheduledTime: '14:00',
    });
    expect(task.phase).toBe('D-1');
  });
});
