/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import appLayoutSource from '../components/layout/AppLayout.tsx?raw';
import sidebarSource from '../components/layout/Sidebar.tsx?raw';
import topBarSource from '../components/layout/TopBar.tsx?raw';
import { CHART_PALETTE } from '../charts/chart-utils';
import { PageHeader } from '../components/ui/PageHeader';
import { SectionCard } from '../components/ui/SectionCard';
import { StatCard } from '../components/ui/StatCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Tabs } from '../components/ui/Tabs';

const indexCssPath = resolve(dirname(fileURLToPath(import.meta.url)), '../index.css');

describe('Design System Omie ERP & Viewport Lock (@zinc/web)', () => {
  it('define tokens de cores Omie e trava de viewport (100vh / 100vw / overflow: hidden) em index.css', () => {
    const css = readFileSync(indexCssPath, 'utf8');

    expect(css).toContain('--zinc-brand: #0099e5');
    expect(css).toContain('--zinc-brand-strong: #007ab8');
    expect(css).toContain('--zinc-accent: #00d2ff');
    expect(css).toContain('--zinc-sidebar-bg: #0b1e38');
    expect(css).toContain('--zinc-sidebar-active: #15345e');
    expect(css).toContain('--zinc-bg: #f4f7fa');
    expect(css).toContain('--zinc-surface: #ffffff');
    expect(css).toContain('--zinc-border: #e2e8f0');
    expect(css).toContain('--zinc-success: #10b981');
    expect(css).toContain('--zinc-warning: #f59e0b');
    expect(css).toContain('--zinc-danger: #ef4444');
    expect(css).toContain('height: 100vh');
    expect(css).toContain('width: 100vw');
    expect(css).toContain('overflow: hidden');
    expect(css).toContain('Plus Jakarta Sans');
    expect(css).toContain('tabular-nums');
  });

  it('mantém AppLayout, Sidebar e TopBar no padrão estrutural Omie sem rolagem externa', () => {
    const appLayout = appLayoutSource;
    const sidebar = sidebarSource;
    const topBar = topBarSource;

    expect(appLayout).toContain('h-screen w-screen flex-col overflow-hidden bg-[#F4F7FA]');
    expect(appLayout).toContain('flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden p-4');

    expect(sidebar).toContain('bg-[#0B1E38]');
    expect(sidebar).toContain('bg-[#15345E]');
    expect(sidebar).toContain('border-[#00D2FF]');
    expect(sidebar).toContain("sidebarCollapsed ? 'w-[68px]' : 'w-[230px]'");

    expect(topBar).toContain('h-[54px]');
    expect(topBar).toContain('bg-[#F1F5F9]');
    expect(topBar).toContain('Ctrl+K');
  });

  it('utiliza a paleta Omie nos gráficos', () => {
    expect(CHART_PALETTE[0]).toBe('#0099e5');
    expect(CHART_PALETTE[1]).toBe('#0b1e38');
    expect(CHART_PALETTE[2]).toBe('#10b981');
    expect(CHART_PALETTE[3]).toBe('#00d2ff');
    expect(CHART_PALETTE[4]).toBe('#f59e0b');
  });

  it('renderiza PageHeader compacto, SectionCard, StatCard, StatusBadge e Tabs com fillViewport', () => {
    const headerHtml = renderToStaticMarkup(
      React.createElement(PageHeader, {
        title: 'Eventos e Agenda',
        subtitle: 'Calendário de festas e propostas',
        actions: React.createElement('button', { type: 'button' }, 'Novo evento'),
      }),
    );
    expect(headerHtml).toContain('Eventos e Agenda');
    expect(headerHtml).toContain('text-[#0B1E38]');
    expect(headerHtml).toContain('Novo evento');

    const cardHtml = renderToStaticMarkup(
      React.createElement(SectionCard, {
        title: 'Resumo Financeiro',
        description: 'Valores em tempo real',
        children: React.createElement('p', null, 'Conteúdo'),
      }),
    );
    expect(cardHtml).toContain('rounded-[12px]');
    expect(cardHtml).toContain('border-[#E2E8F0]');
    expect(cardHtml).toContain('Resumo Financeiro');

    const statHtml = renderToStaticMarkup(
      React.createElement(StatCard, {
        label: 'Receita mensal',
        value: 'R$ 48.000,00',
        tone: 'primary',
      }),
    );
    expect(statHtml).toContain('tabular-nums');
    expect(statHtml).toContain('R$ 48.000,00');

    const badgeHtml = renderToStaticMarkup(
      React.createElement(StatusBadge, {
        label: 'Confirmado',
        variant: 'success',
      }),
    );
    expect(badgeHtml).toContain('Confirmado');
    expect(badgeHtml).toContain('#059669');

    const tabsHtml = renderToStaticMarkup(
      React.createElement(Tabs, {
        activeId: 'resumo',
        onChange: () => {},
        fillViewport: true,
        items: [
          {
            id: 'resumo',
            label: 'Resumo',
            count: 3,
            content: React.createElement('div', null, 'Painel interno'),
          },
        ],
      }),
    );
    expect(tabsHtml).toContain('border-[#0099E5]');
    expect(tabsHtml).toContain('overflow-y-auto');
    expect(tabsHtml).toContain('Painel interno');
  });
});
