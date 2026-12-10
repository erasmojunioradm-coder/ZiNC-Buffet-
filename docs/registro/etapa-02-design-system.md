# Registro Técnico — ETAPA 2: Design System e experiência bonita

## Resumo da entrega

Identidade visual completa e consistente do **ZiNC Buffet ERP**, com tokens de tema claro/escuro, alto contraste, escala de fonte (`A−`/`A+`), fontes empacotadas offline (`Plus Jakarta Sans` e `JetBrains Mono`), registro único de menus (`menu-registry`), busca global `Ctrl+K`, página inicial **"Hoje no Buffet"**, página **"Onde fica cada função?"**, biblioteca de 21 componentes reutilizáveis e kit completo de 8 gráficos 2D offline com visualização em tabela e download PNG.

## Arquivos principais criados/atualizados

- **Tokens e estilos (`apps/web/src/index.css`, `ThemeContext.tsx`, `PermissionsContext.tsx`):**
  - Paleta exclusiva âmbar (`#F59E0B`) com laranja de apoio (`#EA580C`).
  - Preferências salvas localmente: tema claro/escuro, tamanho de fonte (`A−`/`A+`), alto contraste, redução de movimento, menu lateral recolhível e favoritos fixados.
  - Fontes `@fontsource/plus-jakarta-sans` e `@fontsource/jetbrains-mono` empacotadas no bundle, zero CDN.
- **Registro único de menus e navegação (`apps/web/src/config/menu-registry.ts`, `Sidebar.tsx`, `TopBar.tsx`, `CommandPalette.tsx`, `AppLayout.tsx`):**
  - `SIDEBAR_NAV_ITEMS` define exatamente 8 itens principais com ícones exclusivos no menu lateral (aberto e recolhido): Início, Eventos e Agenda, Clientes e Contratos, Cardápios e Estoque, Operação e Equipe, Financeiro, Relatórios e Administração.
  - `MENU_REGISTRY` é a única fonte para todas as abas internas (`?aba=`), busca global `Ctrl+K` e o índice "Onde fica cada função?".
  - Contêiner principal em largura total (`100%` com `px-5` e `overflow-x-hidden`) e filtro automático por permissão de perfil (preparado para autenticação real na Etapa 3).
- **Componentes reutilizáveis (`apps/web/src/components/ui/`):**
  - `PageHeader`, `StatCard`, `SectionCard`, `DataTable` (busca, filtros, ordenação, paginação, CSV, colunas configuráveis), `FormField`, `MoneyInput`, `DatePicker`, `RangePicker`, `Wizard`, `Tabs`, `MenuCard`, `EmptyState` (ilustração SVG própria), `ConfirmDialog`, `Toast`, `Skeleton`, `StatusBadge`, `Stepper`, `Timeline`, `QuickActionTile`, `InlineHelp`, `KeyboardHint`.
- **Kit de gráficos 2D (`apps/web/src/charts/`):**
  - `BarChart`, `StackedColumnChart`, `DonutPieChart` (rosca e pizza), `LineChart`, `AreaGradientChart`, `HorizontalRankingChart`, `GoalGaugeChart` e `SparklineChart`, com carregamento sob demanda (`LazyCharts.tsx`), dicas ao passar o mouse, botão **"Ver como tabela"** e botão **"Baixar imagem"**.
- **Páginas (`HubPage.tsx`, `HomePage.tsx`, `HelpDirectoryPage.tsx`, `DesignSystemPage.tsx`):**
  - Cada uma das 8 entradas do menu lateral abre um `HubPage` com abas internas (`?aba=`), reunindo **Hoje no Buffet**, **Onde fica cada função?** (`/?aba=onde-fica`) e **Design System** (`/administracao?aba=design-system`), mantendo compatibilidade com atalhos diretos.

## Isolamento verificado

- Todos os rótulos, menus, tabelas e exemplos referem-se exclusivamente à operação de festas e eventos do ZiNC Buffet.
