# Registro Técnico — ETAPA 1: Fundação do projeto e instaladores

## Resumo da entrega

Fundação do monorepo **ZiNC Buffet ERP** preparada para rodar simultaneamente no preview de desenvolvimento (`npm run dev` / `pnpm dev` na porta `3000` para web + `4310` para servidor Fastify) e empacotar instaladores nativos `.exe` (Windows NSIS) e `.deb` (Linux/Pop!_OS) via GitHub Actions.

## Estrutura criada

- `packages/shared` (`@zinc/shared`): consumido diretamente do código-fonte TypeScript, contendo:
  - Dinheiro em centavos (`formatBRL`, `parseBRLToCents`, `sumCents`, `allocateCents`, `splitCentsEqually`, `percentageOfCents`).
  - Validação e formatação de CPF e CNPJ (`isValidCPF`, `isValidCNPJ`, `isValidCpfOrCnpj`, `formatCPF`, `formatCNPJ`, `formatCpfOrCnpj`).
  - Utilitários de data UTC / `America/Sao_Paulo` (`APP_TIMEZONE`, `nowUtcIso`, `toUtcDate`, `formatDateBR`, `formatDateTimeBR`, `formatTimeBR`, `getSaoPauloDateKey`).
  - Catálogo inicial de erros e classe `AppError` (`ErrorCode`, `ApiErrorPayload`, `APP_INFO`).
- `apps/server` (`@zinc/server`):
  - Fastify com `GET /health` e `GET /api/v1/system/status`.
  - Prisma + SQLite em modo WAL com migração inicial (`20261210000000_init`).
  - Pasta de dados isolada configurável via `ZINC_DATA_DIR` (padrão `AppData\ZINC-Buffet` no Windows e `~/.local/share/ZINC-Buffet` no Linux), com subpastas `db`, `attachments`, `logs` e `backups`.
  - Porta configurável via `ZINC_PORT` (padrão `4310`).
- `apps/web` (`@zinc/web`):
  - React + Vite + Tailwind CSS + TanStack Query + React Router + Lucide Icons.
  - Tela inicial "Sistema funcionando — ZiNC Buffet" exibindo versão do app, versão do esquema do banco, status ao vivo do servidor, status de isolamento e ponte de troca de modo quando aberto via Electron.
- `apps/desktop` (`@zinc/desktop`):
  - Electron com tela de primeira execução ("Este computador é o SERVIDOR ou um CLIENTE?").
  - Modo SERVIDOR: prepara pasta de dados, garante migração SQLite, inicia o servidor Fastify embutido, solicita consentimento para liberar porta no firewall do Windows e verifica `hasCompanyConfigured` para futura abertura do Assistente da ETAPA 3.
  - Modo CLIENTE: solicita `IP:porta`, testa `/health`, salva configuração e abre a interface conectada ao servidor.
  - Permite trocar o modo depois pelo menu do aplicativo ou pelo botão na interface.
  - `electron-builder.yml` com `appId: com.zinc.buffet`, `productName: ERP ZINC Buffet`, ícone âmbar provisório, `binaryTargets` para Windows e Debian e descompactação dos binários do Prisma fora do `asar`.
- `.github/workflows/`:
  - `ci.yml`: gera Prisma Client, roda typecheck, testes e varredura de isolamento, gravando "Resumo para copiar e colar na IA" no `GITHUB_STEP_SUMMARY` e salvando logs como artefato.
  - `build-installers.yml`: matriz `windows-latest` e `ubuntu-latest` gerando `.exe` e `.deb` como artefatos prontos para download.

## Modelos Prisma criados nesta etapa

- `SystemMetadata`: metadados técnicos da instalação (`schemaVersion`, `appName`, `createdAt`, `updatedAt`).
- `Company`: tabela base única da instalação para permitir detecção de primeira configuração (`hasCompanyConfigured` em `/health`); será expandida na ETAPA 3.

## Rotas expostas

- `GET /health`
- `GET /api/v1/system/status`

## Isolamento verificado

- Executado script `scripts/check-isolation.mjs` garantindo ausência de termos proibidos (multiempresa, seletor de empresa, varejo, PDV de balcão, locação de decoração).
