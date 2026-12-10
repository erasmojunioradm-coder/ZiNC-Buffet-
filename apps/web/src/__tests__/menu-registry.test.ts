import { describe, expect, it } from 'vitest';
import {
  getMenuItemsByHub,
  MENU_REGISTRY,
  SIDEBAR_NAV_ITEMS,
} from '../config/menu-registry';

describe('Registro único de menus (@zinc/web)', () => {
  it('mantém no máximo 8 itens principais no menu lateral com ícones distintos', () => {
    expect(SIDEBAR_NAV_ITEMS.length).toBeLessThanOrEqual(8);
    expect(SIDEBAR_NAV_ITEMS.map((item) => item.label)).toEqual([
      'Início',
      'Eventos e Agenda',
      'Clientes e Contratos',
      'Cardápios e Estoque',
      'Operação e Equipe',
      'Financeiro',
      'Relatórios',
      'Administração',
    ]);

    const icons = new Set(SIDEBAR_NAV_ITEMS.map((item) => item.icon));
    expect(icons.size).toBe(SIDEBAR_NAV_ITEMS.length);
  });

  it('mantém todos os subitens mapeados em abas internas acessíveis na busca Ctrl+K', () => {
    const ids = new Set(MENU_REGISTRY.map((item) => item.id));
    const routes = new Set(MENU_REGISTRY.map((item) => item.route));
    expect(ids.size).toBe(MENU_REGISTRY.length);
    expect(routes.size).toBe(MENU_REGISTRY.length);

    for (const hub of SIDEBAR_NAV_ITEMS) {
      expect(getMenuItemsByHub(hub.id).length).toBeGreaterThan(0);
    }
  });
});
