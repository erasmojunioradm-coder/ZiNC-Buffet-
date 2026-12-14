# SUPOSICOES.md — Premissas e decisões técnicas

1. **Compatibilidade entre ambiente web (AI Studio / npm) e monorepo pnpm (GitHub Actions / Desktop):**
   - O ambiente web do Google AI Studio utiliza `npm` e roda a interface web na porta `3000`. Para garantir que `npm run dev` funcione imediatamente no preview e que `pnpm` funcione igualmente no GitHub Actions e localmente, adotamos:
     - `pnpm-workspace.yaml` incluindo `apps/*` e `packages/*` para uso completo com `pnpm` (incluindo `@zinc/desktop` com Electron).
     - `"workspaces": ["packages/shared", "apps/server", "apps/web"]` no `package.json` raiz para que o `npm` do container web não tente baixar o binário pesado do Electron durante o preview em nuvem.
     - `.npmrc` com `link-workspace-packages=true`, `prefer-workspace-packages=true` e `legacy-peer-deps=true` (compatível com TypeScript 7 no template e `@typescript-eslint`).
     - Script `scripts/dev.ts` que inicia simultaneamente o servidor Fastify (`ZINC_PORT`, padrão `4310`) e o servidor Vite (`PORT`, padrão `3000`) com proxy de `/health` e `/api` para o Fastify.
2. **Prisma 6.19.0 fixado no projeto:**
   - Fixamos `prisma@6.19.0` e `@prisma/client@6.19.0` porque versões RC posteriores mudaram o modelo de CLI/driver de SQLite, enquanto o Prisma 6 possui suporte estável e consolidado a SQLite em modo WAL e `binaryTargets` (`native`, `windows`, `debian-openssl-3.0.x`) para empacotamento fora do `asar` no Electron.
3. **Resolução padrão da pasta de dados (`ZINC_DATA_DIR`):**
   - Quando `ZINC_DATA_DIR` está definida, o servidor a utiliza exatamente.
   - Em desenvolvimento local no preview (quando executado via `scripts/dev.ts` sem `ZINC_DATA_DIR`), caso `ZINC_DATA_DIR` não seja informada, o launcher define `.zinc-data` dentro do projeto para não poluir o container fora do workspace; quando executado pelo Electron ou servidor standalone, o padrão segue estritamente `%APPDATA%\ZINC-Buffet` (Windows) e `~/.local/share/ZINC-Buffet` (Linux).
4. **Identificação do schema SQLite no `/health`:**
   - Como o Prisma 6 gera a tabela `_prisma_migrations` e também criamos `SystemMetadata`, o endpoint `/health` consulta o banco com `PRAGMA journal_mode` e verifica a tabela `Company` para retornar tanto a versão do esquema quanto `hasCompanyConfigured` (que acionará o Assistente de primeira configuração da ETAPA 3).
5. **Biblioteca de gráficos 2D (`apps/web/src/charts`) — Etapa 2:**
   - Em vez de bibliotecas pesadas com conflitos de peer dependencies no React 19, implementamos um kit próprio em **React + SVG nativo** (`apps/web/src/charts`), sob licença livre do próprio projeto (MIT), carregado sob demanda via `React.lazy` (`LazyCharts.tsx`), 100% offline, com tooltips ao passar o mouse, conversão nativa para tabela acessível ("Ver como tabela") e exportação PNG via Canvas ("Baixar imagem").
6. **Autenticação real com Argon2id e cookie httpOnly (Etapa 3):**
   - Substituímos o simulador temporário de perfis da Etapa 2 pela autenticação real com `argon2id`, sessão persistida em SQLite (`Session`), cookie `httpOnly` (`SameSite=Lax`, compatível com rede local/LAN HTTP), bloqueio após 5 tentativas falhas e autorização verificada no servidor em toda rota.
7. **Fontes empacotadas offline:**
   - Utilizamos `@fontsource/plus-jakarta-sans` e `@fontsource/jetbrains-mono` importados no bundle local para garantir funcionamento sem internet nem CDN.
8. **Recuperação de senha offline-first (Etapa 3):**
   - Por padrão, a recuperação funciona 100% offline: o Dono/Administrador valida a identidade e gera um código de uso único (30 min) ou uma senha provisória. Quando o cliente configurar parâmetros SMTP em Administração > Dados da Empresa, o fluxo por e-mail pode ser habilitado sem alterar o banco nem a tela de login.
9. **Diagnóstico em SQLite + logs JSONL rotativos e botão 1-clique em dev/preview (Etapa 4):**
   - Mantemos a lista dos últimos 100 erros e seu status (`Em aberto`/`Resolvido`) na tabela `DiagnosticError` do SQLite (permitindo filtro e marcação rápida de resolvido entre reinícios) em conjunto com os arquivos rotativos `zinc-server.log.jsonl` e `zinc-desktop.log.jsonl` para trilha completa de logs e exportação.
   - O botão "Preencher dados de teste (1 clique)" no Assistente Inicial é renderizado exclusivamente em desenvolvimento ou pré-visualização web (e nunca dentro do executável desktop de produção), preenchendo dados válidos localmente sem misturar banco de demonstração.
10. **Integração de Equipe/Freelancers com `Employee` e vínculo pré-Etapa 9 de múltiplos eventos por cliente (Etapa 5):**
   - Em vez de duplicar tabelas entre Administração → Funcionários e Operação → Equipe, estendemos a tabela `Employee` com função operacional, vínculo (`CLT`, `MEI`, `diarista_freelancer`), diária em centavos e disponibilidade JSON; o vínculo a usuário permanece opcional e nunca cria acesso automaticamente.
   - A tabela `ClientEventRecord` permite vincular múltiplos eventos, orçamentos e contratos ao mesmo cliente desde a Etapa 5, somando valores contratados/pagos/pendentes e preparando o vínculo direto com a Agenda e Contratos das Etapas 9–11.
   - Os arquivos `.xlsx` (Excel) são lidos e gerados no servidor via `exceljs` mantendo o pacote da interface leve, e imagens enviadas como anexo são comprimidas no cliente via `<canvas>` antes do envio até 5 MB.
11. **Precisão monetária em insumos vs. fichas técnicas e importação de receitas (Etapa 6):**
   - Como insumos podem ser comprados em `kg`/`cx` e consumidos em `g`/`ml` com custo unitário fracionado abaixo de 1 centavo (ex.: R$ 0,04/g), o cálculo de `RecipeTotals` divide o `purchaseCostCents` diretamente por `conversionFactor` em precisão de ponto flutuante e arredonda para centavos inteiros apenas no custo total, por porção, por adulto e por criança da ficha técnica, evitando distorções de arredondamento acumulado.
   - Na importação CSV/Excel de fichas técnicas (`recipes`), a coluna de ingredientes aceita o formato estruturado `Código ou Nome:QtdBruta:QtdLíquida` separado por `;` ou `|`, resolvendo automaticamente cada insumo cadastrado na base do ZiNC Buffet.
12. **Recálculo determinístico de saldos e parcelamento em centavos (Etapa 7):**
    - Em vez de aplicar deltas incrementais sujeitos a desvios após edições ou estornos, o saldo atual (`currentBalanceCents`) de cada conta bancária/caixa é recalculado deterministicamente em transação a partir de `initialBalanceCents + entradas liquidadas ativas - saídas liquidadas ativas + transferências recebidas ativas - transferências enviadas ativas`.
    - O parcelamento utiliza `splitCentsEqually` (soma idêntica ao valor total em centavos inteiros) e toda baixa/recebimento exige confirmação explícita do usuário (ou marcação explícita de liquidação imediata em parcela única), nunca contabilizando valores previstos automaticamente no caixa realizado.
13. **Lotes FEFO sobre razão imutável, parser XML seguro sem XXE e separação patrimonial (Etapa 8):**
    - O controle de insumos trabalha com lotes físicos (`SupplyLot`) ordenados pela prioridade **FEFO** (*First Expire, First Out*) combinados com movimentos auditáveis imutáveis (`StockMovement`); reservas para eventos ficam registradas em `EventStockRequisitionItem` e são abatidas transacionalmente do saldo livre disponível, impedindo reserva duplicada entre festas simultâneas (`409 CONFLICT`).
    - A importação de XML de NF-e usa parser determinístico próprio sem dependências externas e bloqueia explicitamente `<!DOCTYPE` e `<!ENTITY` antes de ler nós `<nfeProc>` / `<det>` / `<prod>`, prevenindo vulnerabilidades XXE.
    - Utensílios e equipamentos ficam em `OperationalAsset` (controle individual com QR/série ou em lote por quantidade), completamente separados do estoque de insumos consumíveis e com cálculo linear de depreciação configurável e exportação CSV contábil.

