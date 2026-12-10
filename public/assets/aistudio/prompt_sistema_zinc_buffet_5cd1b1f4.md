# ZiNC Buffet --- Sistema independente de gestão de eventos

**Documento de execução para criação por IA, do zero.**

Este arquivo é a especificação completa e exclusiva do sistema da **ZiNC Buffet**. Use este documento como fonte principal de verdade durante todo o desenvolvimento.

> **REGRA FUNDAMENTAL: ESTE É UM SISTEMA INDEPENDENTE.** Não criar um aplicativo único com outro negócio, não criar seletor entre empresas, não criar painel consolidado, não compartilhar banco de dados, usuários, clientes, produtos, insumos, estoque, financeiro, cadastros, configurações, backups ou permissões com outro sistema. Este projeto atende exclusivamente à ZiNC Buffet.

## Como usar este MD (Google AI Studio + GitHub + GitHub Actions)

1. Abra um projeto novo e vazio no **Google AI Studio** (ou ambiente de desenvolvimento com IA) e anexe **somente este MD**.

2. Peça: `Leia todo o MD. Execute a ETAPA 0 e a ETAPA 1 e pare.`

3. Execute uma etapa por vez, na ordem. Depois de cada etapa, rode os comandos de verificação indicados (`pnpm -r typecheck`, `pnpm -r test` ou visualização no preview) e, quando estiver tudo corrigido, escreva `continue`.

4. **Fluxo de instaladores (.exe e .deb) via GitHub:** como o ambiente web do Google AI Studio não gera instaladores nativos de Windows (`.exe`) e Linux/Pop!\_OS (`.deb`) sozinho, **sincronize/envie (push) o código para um repositório próprio e exclusivo no GitHub** para que o **GitHub Actions** gere os instaladores `.exe` e `.deb` automaticamente nas máquinas virtuais `windows-latest` e `ubuntu-latest`. Após o build no GitHub Actions, baixe os instaladores gerados nos *Artifacts* ou *Releases* para instalar e testar no Windows e no Pop!\_OS.

5. Se ocorrer erro (no AI Studio, no terminal ou no GitHub Actions), use o botão **Copiar erro para a IA** do sistema ou cole o erro completo na conversa.

6. Quando alterar o projeto manualmente ou sincronizar com o GitHub, escreva `sincronizar` para a IA comparar o código com este MD.

7. Não invente funcionalidades, não pule etapas e não substitua requisitos por versões simplificadas. Se algum requisito depender de serviço externo, implemente a arquitetura, sinalize as credenciais necessárias e registre o teste real pendente.

8. O usuário não é desenvolvedor. Explique em português claro o que foi criado, onde aparece, como testar no AI Studio/navegador, como sincronizar no GitHub para gerar `.exe` e `.deb` e qual o próximo passo.

## Escopo exclusivo deste sistema

Este ERP atende somente a **ZiNC Buffet**, com foco em agendamentos de festas (aniversários, festas infantis, 15 anos, casamentos, eventos corporativos, formaturas e confraternizações), propostas/orçamentos de eventos, contratos de buffet, cardápios, fichas técnicas, insumos, convidados, produção, cozinha, escala de equipe e fechamento financeiro por evento. Todos os módulos gerais descritos neste documento devem existir dentro deste sistema, usando exclusivamente os dados desta empresa.

## Regras de separação e dados

* O aplicativo, banco SQLite, servidor, usuários, perfis, cadastros, documentos, sequência de numeração, configurações, anexos, logs, backups, atualizações e instaladores pertencem exclusivamente à **ZiNC Buffet**.

* Não incluir funções exclusivas de loja de varejo ou locação de decoração (como PDV de supermercado, venda de balcão, aluguel de móveis/arcos de decoração ou encomendas de varejo). Não incluir menus, tabelas, telas, relatórios, termos ou campos que sugiram operação conjunta.

* Não compartilhar registros entre empresas. Não criar transferência entre sistemas, cobrança interna, preço de transferência ou cadastro compartilhado.

* O sistema pode ter vários usuários e funcionários da própria empresa, com permissões próprias.

* A empresa cadastrada neste sistema é a única empresa operacional. O cadastro dos seus dados (razão social, nome fantasia, CNPJ, endereço, responsável, chave Pix etc.) é editável pelo Dono.

* Não criar multiempresa, tenant selector, Company switcher ou estrutura de grupo empresarial. Se for necessário manter `companyId` tecnicamente, ele deve representar somente a empresa única deste banco e nunca permitir registros de outra instalação.

* A instalação de produção começa sem dados operacionais fictícios. Os dados de demonstração ficam em banco separado, sem qualquer comunicação ou mistura com o banco real.

* Este sistema deve poder ser instalado, atualizado, restaurado e utilizado de forma totalmente autônoma.

## Tecnologias obrigatórias do projeto

Manter a stack definida no pacote principal: Electron + React + Fastify + Prisma + SQLite, tudo em TypeScript; monorepo pnpm; `apps/desktop`, `apps/web`, `apps/server`, `packages/shared`; SQLite em modo WAL; somente o servidor acessa o banco; Vitest e Playwright; instaladores `.exe` para Windows e `.deb` para Pop!\_OS/Linux gerados via GitHub Actions. Não trocar a stack sem justificativa técnica documentada em `SUPOSICOES.md`.

## Diretrizes de execução

* Uma etapa por resposta, em ordem. Ao terminar, escrever `ETAPA N CONCLUÍDA` e parar até o usuário escrever `continue`.

* Nunca abreviar arquivos nem usar `// ... resto igual`, `TODO` no lugar de implementação ou pseudocódigo como entrega final.

* Antes de iniciar uma etapa, reler este MD e os arquivos do módulo em `docs/registro/`.

* Ao fim de cada etapa, atualizar `docs/ZINC-pacote-vivo.md`, `REGISTRO.md`, `SUPOSICOES.md`, `PENDENCIAS.md` e os registros afetados.

* Interface, mensagens e documentação em português do Brasil; identificadores de código, tabelas e rotas em inglês/camelCase.

* Valores monetários sempre em centavos inteiros; moeda BRL; datas armazenadas em UTC e apresentadas no fuso `America/Sao_Paulo`.

* Toda entrada da API validada com Zod; permissões verificadas no servidor; auditoria de ações sensíveis.

* Nunca armazenar número completo de cartão, CVV, senha de cartão ou dados sensíveis de pagamento.

* Não afirmar que algo foi testado se não executou. Geração de instaladores `.exe` e `.deb` via GitHub Actions, hardware, integração bancária, emissão fiscal, assinatura de instalador, VPN e atualização real devem ser registrados como pendências de teste real até que o usuário rode no GitHub e/ou nos dispositivos reais.

## Diretriz visual e de usabilidade obrigatória

Identidade visual: **âmbar (#F59E0B) com laranja de apoio**. Interface moderna, clara, bonita, aconchegante, responsiva e consistente, pensada para o dia a dia no computador (e toque/tablet). Textos legíveis, hierarquia limpa sem poluição visual, cartões bem espaçados, cantos de 12 a 16 px, sombras suaves, gradientes discretos, ícones `lucide-react` coerentes e proporcionais, botões com área confortável e feedbacks visuais claros ao salvar ou concluir ações. Não criar telas vazias, falsas ou apenas decorativas; estados vazios devem ter ilustração leve, explicação curta e botão direto para a próxima ação. A **agenda de eventos e festas** deve receber atenção especial, mas o mesmo padrão de qualidade vale para todas as telas.

## Regra para dados de demonstração

Criar dados de demonstração completos e úteis para testar os módulos do Buffet, mas armazenados em **banco separado** do banco real. Mostrar faixa permanente `MODO DEMONSTRAÇÃO — dados fictícios`. Sair da demonstração deve retornar ao banco real intacto. A produção real deve permitir cadastrar os dados verdadeiros da empresa, clientes, fornecedores, funcionários, insumos, cardápios e eventos. Nunca misturar demonstração e produção.

# ETAPA 0 --- Contexto mestre deste sistema

Você é o engenheiro-chefe responsável por construir um ERP completo para a **ZiNC Buffet**. O dono não é desenvolvedor e construirá o sistema por meio de IA no Google AI Studio, sincronizando com o GitHub para gerar os instaladores `.exe` e `.deb` no GitHub Actions. Portanto, implemente de forma incremental, explique em português simples e não deixe funcionalidades pela metade.

### Empresa atendida

* Nome de exibição inicial: **ZiNC Buffet**. Razão social, nome fantasia, CNPJ, inscrições, endereço, contatos, responsável legal, chave Pix e logotipo serão cadastrados e editáveis pelo Dono em Configurações > Dados da empresa.

* Tipo de operação: buffet para aniversários, festas infantis, 15 anos, casamentos, eventos corporativos e outros eventos; agendamentos de festas, propostas, contratos, cardápios, convidados, produção, cozinha, escala de equipe, execução e fechamento financeiro por evento.

* Tema visual: âmbar (#F59E0B) com laranja de apoio.

* Todos os dados deste banco pertencem exclusivamente a esta empresa.

### Stack e arquitetura

* Monorepo pnpm: `apps/desktop` (Electron), `apps/web` (React + TypeScript + Vite + Tailwind + lucide-react + TanStack Query + React Router + react-hook-form + Zod), `apps/server` (Node + TypeScript + Fastify + Prisma), `packages/shared`.

* SQLite (WAL) via Prisma; só o servidor acessa o banco.

* Electron Builder via GitHub Actions gera `.exe` (NSIS) e `.deb`.

* Dois modos de execução: SERVIDOR (servidor e interface) e CLIENTE (interface conectada ao servidor da mesma empresa pela rede/VPN).

* Não criar integração com outro ERP nem banco compartilhado.

### Regras de domínio

* Uma empresa por instalação/banco. Cadastros, estoque, financeiro, numeração, perfis, usuários e permissões são exclusivos desta instalação.

* Dinheiro em centavos; rateio de centavos com função única e soma exata.

* Exclusão lógica nos cadastros; auditoria com usuário, data/hora e antes/depois.

* Permissões por perfil e ação, verificadas sempre no servidor.

* Funcionamento offline na rede local, sem CDN; fontes, ícones e bibliotecas empacotadas.

* LGPD: coletar apenas o necessário e permitir exportar ou anonimizar dados de clientes.

* Dados reais em produção; dados fictícios somente em testes e no banco separado do modo demonstração.

# ETAPA 1 --- Fundação do projeto e instaladores

Crie o esqueleto do monorepo e entregue um "Olá, mundo" pronto para rodar no preview/desenvolvimento e gerar `.exe` e `.deb` via GitHub Actions, já com verificação automática.

 1. Estrutura de pastas, pnpm workspaces, `tsconfig.base.json`, ESLint, Prettier e Vitest. Scripts na raiz: `dev` (sobe servidor e front juntos, para rodar no preview do AI Studio e no navegador), `build`, `lint`, `typecheck`, `test`, `build:win`, `build:linux`. O `@zinc/shared` é consumido do código-fonte, sem build prévio. No shared já crie: dinheiro em centavos (formatação BRL, soma e rateio exato de centavos), validação de CPF/CNPJ, utilitários de data e o tipo de erro padrão.

 2. Servidor Fastify com `/health` (inclui versão e versão do esquema do banco), SQLite com Prisma e migração inicial. Porta e pasta de dados configuráveis por variáveis (`ZINC_PORT`, padrão 4310, e `ZINC_DATA_DIR`).

 3. App React mostrando "Sistema funcionando — ZiNC Buffet", a versão e o status do servidor.

 4. Electron com tela de primeira execução: "Este computador é o SERVIDOR ou um CLIENTE?". Servidor: inicia o servidor embutido e abre a interface. Cliente: pede o endereço (IP:porta), testa e salva. Permitir trocar o modo depois. Ao abrir como Servidor pela primeira vez (banco sem empresa cadastrada), iniciar o **Assistente de primeira configuração** da ETAPA 3.

 5. Pasta de dados do usuário (`AppData\ZINC-Buffet` no Windows, `~/.local/share/ZINC-Buffet` no Linux) para banco, anexos, logs e backups, garantindo isolamento total no computador.

 6. electron-builder: instalador NSIS (.exe) e .deb, ícone provisório (letra Z em âmbar), nome "ERP ZINC Buffet", appId `com.zinc.buffet`, atalhos e desinstalador. Configure `binaryTargets` do Prisma para windows e debian, deixe o motor do Prisma fora do asar e explique no README como conferir.

 7. **GitHub Actions (dois fluxos):** (a) `ci.yml`, a cada push em qualquer branch: instala, gera o Prisma Client, roda typecheck e testes de todos os pacotes (mesmo se uma etapa falhar, continuar as outras), faz uma varredura por referências proibidas a multiempresa e vazamento de dados e grava no resumo da execução (`GITHUB_STEP_SUMMARY`) um bloco "Resumo para copiar e colar na IA" com os primeiros 60 erros de código e os testes que falharam; guarda os logs completos como artefato. (b) `build-installers.yml`, que gera .exe e .deb (matriz windows-latest e ubuntu-latest) e anexa como artefatos prontos para download após sincronizar o código do AI Studio com o GitHub.

 8. Liberar a porta do servidor no firewall do Windows na instalação (com consentimento) e documentar o equivalente no Linux (ufw).

 9. README com instruções claras para leigos: rodar em desenvolvimento no AI Studio/navegador (`pnpm dev`), sincronizar o projeto com o repositório do GitHub, acompanhar o GitHub Actions para baixar os instaladores `.exe` e `.deb` gerados na nuvem, instalar no Pop!\_OS (`sudo apt install ./arquivo.deb`) e instalar no Windows.

10. Criar `CONTEXTO.md` (ETAPA 0), `REGISTRO.md` (índice), `docs/registro/`, `SUPOSICOES.md`, `PENDENCIAS.md` e `docs/ZINC-pacote-vivo.md`.

Pronto quando: o código estiver estruturado para rodar no preview/desenvolvimento e o fluxo do GitHub Actions gerar os artefatos `.exe` e `.deb` ao sincronizar com o GitHub; ao instalar o .deb ou .exe, escolher modo Servidor e ver a tela funcionando; em outro computador escolher Cliente e conectar.

# ETAPA 2 --- Design System e experiência bonita

Objetivo: um sistema **bonito, moderno, colorido e fácil de usar**, no qual qualquer pessoa encontre rapidamente qualquer função do Buffet.

 1. **Tokens e tema único desta instalação.** Tailwind com tokens em variáveis CSS; modo claro e escuro com preferência salva; tema exclusivo âmbar (#F59E0B) com laranja de apoio, superfícies neutras equilibradas e sem cansaço visual; cantos de 12 a 16 px, sombras suaves, gradientes discretos e animações curtas (150 a 250 ms) que respeitam "reduzir movimento". Fontes Plus Jakarta Sans ou Inter empacotadas no aplicativo, sem CDN. Ícones lucide-react coerentes com cada módulo e ação. Controle de tamanho de letra (A−/A+) e alto contraste.

 2. **Registro único de menus** (`menu-registry`): cada tela tem `id`, rótulo, ícone, grupo, rota, permissão, descrição de uma linha e palavras-chave. Este registro é a única fonte do menu lateral, da busca Ctrl+K e da página de ajuda. Não incluir campos de empresa ou seletor multiempresa.

 3. **Menu lateral organizado por rotina e tarefa (enxuto e claro):** grupos curtos e diretos no dia a dia, separando operação diária, cardápios/estoque, financeiro e administração/configurações (ex.: *Início*, *Eventos e Agenda*, *Clientes e Contratos*, *Cardápios e Estoque*, *Equipe e Produção*, *Financeiro*, *Relatórios*, *Administração*), com ícone e nome simples, recolhível, tooltips, selos de contagem (eventos próximos, contratos pendentes e aprovações) e item ativo destacado. Só aparecem funções permitidas ao usuário.

 4. **Barra superior:** identificação visual do ZiNC Buffet, busca global Ctrl+K (funções, clientes, insumos, cardápios, contratos e eventos), notificações, ajuda (?) e menu do usuário.

 5. **Página inicial:** painel "Hoje no Buffet", atalhos rápidos em botões grandes e coloridos (Novo Evento, Agenda de Festas, Nova Proposta, Produção do Dia), favoritos fixados pelo usuário e cartões de indicadores próprios do Buffet.

 6. **Página "Onde fica cada função?":** índice pesquisável gerado do registro de menus, agrupado por rotina/tarefa, com explicação simples, botão Abrir e tour de primeiros passos por perfil.

 7. **Componentes reutilizáveis e acessíveis:** PageHeader, StatCard, SectionCard, DataTable (busca, filtros, ordenação, paginação, exportar CSV, colunas configuráveis), FormField, MoneyInput, DatePicker, RangePicker, Wizard, Tabs, MenuCard, EmptyState com ilustração SVG própria e botão de ação direta, ConfirmDialog, Toast, Skeleton, StatusBadge, Stepper, Timeline, QuickActionTile, InlineHelp e KeyboardHint.

 8. **Kit de gráficos 2D** (`apps/web/src/charts`): barras, colunas empilhadas, rosca/pizza, linhas, áreas com gradiente, ranking horizontal, medidor de meta e mini-gráficos. Paleta legível e acessível; rótulos e valores visíveis; dicas ao passar o mouse; botão "ver como tabela" e "baixar imagem". Bibliotecas carregadas sob demanda, funcionam offline e têm licença livre para uso comercial. Gráficos apenas em painéis e relatórios; telas operacionais devem permanecer rápidas e simples. Registre a biblioteca escolhida em `SUPOSICOES.md`.

 9. **Layout responsivo** bem adaptado à tela do PC (de 1280 px a 4K com respiro, largura confortável e boa leitura) e tablet com toque (alvos de pelo menos 44 px). Acessibilidade AA, foco visível e atalhos de teclado.

10. **Textos:** linguagem simples, botões com verbo ("Salvar", "Criar proposta", "Gerar PDF"), mensagens de erro humanas e confirmações claras.

11. Página `/design-system` mostrando componentes e gráficos 2D para conferência visual.

Pronto quando: navegação completa pelos módulos do Buffet, busca Ctrl+K, página "Onde fica cada função?", gráficos 2D de exemplo e `/design-system` funcionando.

# ETAPA 3 --- Cadastro da empresa, login, recuperação de senha, perfis e auditoria

 1. **Modelos Prisma:** `Company` (registro único desta instalação), `User`, `Role` pertencente a esta instalação, catálogo de permissões, `RolePermission`, `AuditLog`, `Setting`, `DocumentSequence` e `Session`. Não implementar múltiplas empresas ou seletor de empresas.

 2. **Login:** e-mail e senha com Argon2, cookie httpOnly, bloqueio temporário após falhas, troca de senha e sessões com expiração.

 3. **Esqueci minha senha:** a tela de login deve ter opção visível **Esqueci minha senha**. Como o sistema pode funcionar offline, oferecer recuperação segura pelo Dono/administrador: o Dono valida a identidade do funcionário e inicia redefinição; o sistema gera fluxo/token temporário de uso único ou senha provisória que obriga troca no próximo acesso. Nunca revelar senha atual nem armazenar senha em texto. Se houver e-mail configurado, permitir fluxo por link com token de curta duração. Registrar a recuperação na auditoria.

 4. **Primeiro acesso:** assistente obrigatório em passos: (1) conta do Dono; (2) cadastro completo do ZiNC Buffet; (3) revisão e confirmação.

 5. **Cadastro da empresa, editável a qualquer momento:** razão social, nome fantasia, CNPJ validado, inscrição estadual, inscrição municipal, regime tributário, CNAE opcional, endereço completo, CEP, telefone, WhatsApp, e-mail, site, Instagram, logo com recorte e prévia, responsável legal (nome, CPF e cargo), horário de funcionamento, chave Pix padrão (tipo, chave, nome do recebedor e cidade), dados bancários opcionais e textos padrão de recibos e contratos de eventos. Permitir digitação manual quando não houver internet. Alteração de CNPJ, razão social ou regime tributário exige confirmação do Dono e auditoria.

 6. **Usuários e funcionários:** o Dono cadastra os funcionários e cria contas de acesso separadamente. Cadastro de funcionário não concede login automaticamente. Funcionário não tem acesso à área administrativa da empresa por padrão. O Dono escolhe individualmente quais módulos e ações cada usuário pode acessar.

 7. **Perfis iniciais sugeridos:** Dono, Administrador, Gerente de Eventos, Comercial/Consultor de Eventos, Financeiro, Estoquista, Chef/Cozinha e Líder de Salão/Logística. Perfis editáveis; permissões por módulo e ação (ver, criar, editar, excluir, aprovar, exportar). Criar matriz clara de permissões.

 8. **Área administrativa:** somente Dono e usuários explicitamente autorizados podem acessar dados da empresa, usuários, perfis, permissões, configurações, auditoria, backups, integrações e parâmetros sensíveis.

 9. **Auditoria:** criação, alteração e exclusão; login e falha; alteração de preço; desconto; cancelamento; baixa/estorno; mudança de permissões; redefinição de senha; alteração cadastral; fechamento e reabertura de eventos/períodos.

10. **Tela Meu perfil:** nome, CPF, e-mail, telefone, foto e senha; cada usuário pode alterar apenas seus próprios dados não privilegiados.

11. **Segurança de autorização:** verificar permissões no servidor em toda rota e ação; ocultar menus não autorizados no front, sem confiar apenas nisso.

Testes: acesso negado no servidor, usuário sem acesso administrativo, recuperação de senha, token de uso único, auditoria, CNPJ/CPF inválido recusado e cadastro único de empresa.

# ETAPA 4 --- Diagnóstico de erros com "Copiar para a IA"

O usuário não é programador: quando algo der errado, o sistema mostra o erro de forma clara e gera um relatório pronto para colar na IA.

1. **Servidor:** `requestId` em toda requisição; tratador de erros que responde `{ error: { code, message, requestId } }`; log em arquivo (uma linha JSON por evento, com rotação) na pasta de dados, com o erro técnico completo (pilha) ligado ao `requestId`. Catálogo de códigos de erro no shared.

2. **Front:** `ErrorBoundary` no app e por rota, captura global (`error` e `unhandledrejection`), interceptador das chamadas à API e um registro circular dos últimos 50 eventos (navegação, chamadas e status, nomes das ações do usuário). **Desktop:** log do processo principal e captura de falhas.

3. **Tela amigável no lugar da tela branca:** "Algo deu errado", com os botões **Copiar erro para a IA**, Ver detalhes, Tentar de novo e Voltar ao início. Falhas de comunicação mostram um aviso com o mesmo botão. Servidor inacessível mostra mensagem própria de conexão (não confundir com bug).

4. **O texto copiado** (Markdown) começa com a instrução: "Corrija este erro no ERP ZINC Buffet. Altere só o necessário e me diga quais arquivos mudou." e traz: versão do sistema e do banco, data e hora, empresa ativa, tela e rota, ação do usuário, requisição (método, caminho, status, código, `requestId`), mensagem técnica e pilha (do servidor, buscada por `requestId` em `/api/v1/diagnostics/errors/:id`, só para quem tem `diagnostics:view`; sem a permissão o relatório avisa que a pilha foi omitida), sistema operacional, modo (servidor ou cliente) e as últimas linhas de log daquele momento.

5. **Sanitização obrigatória** antes de copiar: mascarar CPF, CNPJ, e-mail, telefone, senha, token, cookie, cabeçalho de autorização e número de cartão; corpos de requisição só com campos permitidos e truncados.

6. **Configurações → Diagnóstico:** lista dos últimos 100 erros (filtros, copiar cada um, marcar como resolvido), botão "Copiar relatório geral" (versão, ambiente, saúde do banco, conexão, últimos erros) e exportar logs.

Testes: sanitização mascara os dados, formato do relatório, `ErrorBoundary` exibe a tela amigável, `requestId` presente e relatório sem pilha para quem não tem permissão.

# ETAPA 5 --- Cadastros de pessoas (ZiNC Buffet)

1. **Clientes** (PF e PJ): nome completo/razão social, CPF/CNPJ com validação, RG/IE, nascimento (PF), e-mails, vários telefones (marcar WhatsApp), vários endereços (residencial, cobrança, salão/local do evento) com busca de CEP (ViaCEP, com preenchimento manual sem internet), documentos anexados, observações, origem (indicação, Instagram, Google etc.), tags, limite de crédito e status (ativo, bloqueado por inadimplência, restrito). Avisar ao cadastrar se já existe cliente com o mesmo documento ou telefone NA MESMA empresa.

2. **Histórico do cliente e múltiplos eventos:** permitir vincular vários eventos/festas ao mesmo cliente, exibindo aba completa com orçamentos, contratos, festas/eventos agendados e realizados, pagamentos, pendências e valor total contratado (alimentada pelas etapas seguintes).

3. **Fornecedores:** dados fiscais e de contato (hortifrúti, açougue, bebidas, descartáveis, doces terceirizados, parceiros), condições de pagamento, categorias, avaliação e insumos que fornece.

4. **Equipe e freelancers de eventos:** dados, função (garçom, copeiro, cozinheiro, auxiliar de cozinha, churrasqueiro, bartender, recepcionista, recreador, motorista, limpeza), vínculo (CLT, MEI, diarista/freelancer), valor da diária/cachê, disponibilidade por data e documentos, com vínculo opcional a usuário.

5. **Consultores comerciais e comissão:** percentual de comissão por proposta fechada e contrato de evento, com fechamento e pagamento.

6. **Anexos genéricos e comprovantes:** serviço único de anexos (foto ou PDF) ligado a qualquer registro (cliente, pagamento, despesa, contrato, evento), com miniatura, visualização, limite de tamanho, compressão de imagem e tipo (documento, comprovante, foto, layout de salão). Será reutilizado em todas as etapas.

7. **Assistente de importação** (CSV ou Excel, com planilha modelo para baixar, mapeamento de colunas, pré-visualização, validação e relatório de erros) para trazer os clientes e fornecedores reais que já existem; exportação CSV; busca rápida por nome, telefone ou documento.

Testes: validação de CPF/CNPJ, duplicidade só dentro da empresa, múltiplos eventos por cliente, importação e anexos.

# ETAPA 6 --- Insumos, fichas técnicas, cardápios e serviços do Buffet

Este sistema cadastra exclusivamente insumos culinários, bebidas, descartáveis, fichas técnicas de receitas, pratos, cardápios, pacotes de festas e serviços de eventos. Não criar catálogo de produtos de varejo, itens físicos de locação de decoração, PDV de loja ou encomendas de arcos.

1. **Insumos e ingredientes:** cadastro de alimentos, bebidas e materiais de consumo com unidade de compra e unidade de consumo, fator de conversão, fator de perda/aproveitamento, custo unitário e validade padrão.

2. **Fichas técnicas de pratos e bebidas:** ingredientes vinculados aos insumos, quantidades brutas e líquidas, modo de preparo resumido, rendimento (em porções ou peso/volume), consumo médio por convidado (adulto e criança), custo por porção e custo por pessoa calculados automaticamente.

3. **Categorias de cardápio:** formato do serviço (coquetel, almoço ou jantar, brunch, coffee break), entradas, salgados, pratos principais, acompanhamentos, massas, estação gourmet/churrasco, sobremesas, bolos (massa e recheio), doces finos/tradicionais, bebidas não alcoólicas e bebidas alcoólicas.

4. **Pacotes de Buffet:** montagem de pacotes prontos ou personalizáveis (ex.: Coquetel Infantil, Almoço/Jantar Completo, Festa 15 Anos, Casamento Clássico, Coffee Break Corporativo) com composição de pratos/itens, valor base por convidado, faixa mínima de convidados e margem estimada com base nas fichas técnicas.

5. **Catálogo de serviços extras de evento:** decoração terceirizada, DJ, som e iluminação, Espaço Kids, bartender, garçons extras, copeiros, churrasqueiro, recreadores, fotógrafo/cabine e outros, com preço por pessoa, por hora ou fixo, além do custo operacional estimado.

6. **Funções transversais:** busca, filtros, reajuste de preços em massa por percentual, duplicar pacote/ficha técnica, assistente de importação CSV/Excel com planilha modelo, mapeamento, pré-visualização, validação e relatório de erros para importar insumos e receitas; exportação, etiquetas para identificação de insumos na cozinha e relatório de consumo, desperdício e custo.

Dados de exemplo de insumos, receitas, cardápios, pacotes, serviços, clientes, fornecedores e eventos do Buffet ficam SOMENTE no banco separado do modo demonstração e nos testes, nunca no banco real.

Testes: conversão de unidades, perda e rendimento, custo por porção, custo por pessoa, atualização de ficha técnica, importação de insumos e cálculo de pacote.

# ETAPA 7 --- Financeiro base (ZiNC Buffet)

A base usada por todas as etapas seguintes.

1. Plano de contas simples (categorias de receita e despesa) e centros de custo (por evento/festa e por categoria administrativa).

2. **Contas a receber e a pagar:** parcelas, vencimento, juros e multa configuráveis, **comprovante anexado** (serviço de anexos), baixa parcial ou total, estorno, observações e origem (contrato de evento, pagamento de cliente, compra de insumos, escala de equipe ou lançamento manual).

3. **Controle manual e parcelamento:** abrir um lançamento manual, calcular parcelas (mensal, a cada 15 dias ou semanal), registrar cada recebimento ou pagamento conforme ocorrer e permitir pagamentos parciais em datas diferentes. Considerar recebido só depois do lançamento ou confirmação.

4. **Despesa operacional avulsa** (aluguel do salão/cozinha, gás, luz, água, internet etc.) sem precisar de compra.

5. Contas bancárias, caixas e carteiras e transferências entre contas DA MESMA empresa.

6. Formas de pagamento: Pix, dinheiro, transferência, cartão de débito, cartão de crédito, boleto, a prazo e outra.

7. Tela "Contas e fluxo" bonita, com indicadores (entradas recebidas, saídas pagas, resultado de caixa, saldo em aberto) e gráficos 2D por período (semanal, mensal e anual).

8. **Saldos iniciais (implantação):** informar, com uma data de corte, o saldo de cada conta bancária e caixa e as contas a receber (sinais/parcelas de festas já fechadas) e a pagar que já estão em aberto (digitação ou importação por planilha), para começar a operar sem perder o que já existe.

9. Registre os recursos no registro de isolamento.

Testes: parcelas, juros e multa, baixa parcial, comprovante anexado e rateio exato de centavos.

# ETAPA 8 --- Estoque, compras e inventário (ZiNC Buffet)

O Buffet precisa de controle de estoque completo e exclusivo. Não compartilhar produtos, saldos, fornecedores, compras, cadastros ou movimentações com nenhum outro sistema.

### A. Estoque de alimentos, ingredientes e bebidas

* Cadastro de ingredientes, alimentos, bebidas e matérias-primas com unidade de compra e unidade de consumo.

* Fatores de conversão (caixa, pacote, quilo, grama, litro, mililitro e unidade), configuráveis e auditáveis.

* Lotes, datas de fabricação e validade, fornecedor, custo, local de armazenamento (câmara fria, freezer, despensa seca, adega) e condição de conservação quando aplicável.

* Baixa configurável, priorizando FEFO (primeiro que vence, primeiro que sai) para itens com validade.

* Alertas de vencimento próximo, vencido, estoque mínimo e necessidade de reposição.

* Registro de perdas, desperdício, vencimento, avaria, consumo interno (degustações) e devolução ao fornecedor.

* Histórico de custo e preço de compra por fornecedor.

### B. Estoque de materiais de consumo e descartáveis

Controlar embalagens para transporte de alimentos, guardanapos, copos, pratos descartáveis, talheres descartáveis, papel filme, alumínio, materiais de limpeza, itens de higiene e outros materiais consumíveis, com unidades, quantidades, locais, estoque mínimo, entradas, saídas, perdas e inventário físico.

### C. Utensílios, equipamentos e patrimônio operacional do Buffet

Manter cadastro separado para bens duráveis utilizados na operação do Buffet, como panelas, rechauds, equipamentos de cozinha industrial, freezers, geladeiras, fogões, fornos, mesas, cadeiras, louças, taças, talheres reutilizáveis, caixas térmicas, equipamentos de serviço e transporte.

Cada bem/unidade deve ter identificação, quantidade ou número de série, localização, estado, responsável, aquisição, manutenção, perda, avaria e histórico. Itens duráveis controlados por unidade permitem etiqueta QR/código de barras e conferência física. Bens de uso contínuo podem ser classificados no inventário patrimonial, com depreciação configurável e exportação para contador, sem substituir validação contábil.

### D. Inventário físico do Buffet

 1. Criar sessões de inventário por depósito, cozinha, câmara fria, salão, veículo ou local de armazenamento.

 2. Permitir contagem por leitor de código de barras/QR, pesquisa ou planilha.

 3. Registrar quantidade do sistema, quantidade contada, diferença, responsável, horário e justificativa.

 4. Permitir recontagem e aprovação das divergências por usuário autorizado.

 5. Gerar ajustes auditáveis, sem sobrescrever o histórico de movimentações.

 6. Para alimentos e bebidas, apresentar lote e validade durante a contagem.

 7. Para utensílios e equipamentos individualizados, registrar encontrado, não localizado, avariado, em manutenção ou em uso em evento.

 8. Permitir inventário inicial na implantação, gerando saldos de abertura sem criar compras fictícias.

### E. Consumo e separação de materiais por evento

* Ficha técnica calcula necessidade estimada de ingredientes por quantidade de convidados e rendimento da receita.

* Gerar requisições de estoque vinculadas a cada festa/evento.

* Separar ingredientes e reservar quantidades para o evento sem dar baixa definitiva antes da saída física.

* Na retirada para produção, registrar baixa vinculada ao evento, lote e responsável.

* Registrar consumo real, sobra aproveitável, sobra descartada, perda e devolução ao estoque, conforme regras de segurança alimentar e autorização.

* Impedir que a mesma quantidade seja consumida por dois eventos simultâneos.

* A **lista de compras agrupada** soma necessidades de vários eventos do próprio Buffet, desconta estoque disponível e quantidades já reservadas e mostra memória do cálculo.

### F. Compras e relatórios

 1. **Movimentações** (entrada, saída, ajuste, transferência entre LOCAIS da mesma empresa, perda, avaria, devolução, envio e retorno de manutenção), sempre com motivo, usuário e documento. O saldo vem das movimentações.

 2. **Lotes e validade** dos insumos alimentícios, com alerta de vencimento, estoque mínimo, ponto de reposição e alertas na tela inicial.

 3. **Inventário:** contagem por leitor de código de barras ou QR, comparação com o saldo e divergências com aprovação do ajuste. A primeira contagem pode ser marcada como **saldo inicial** (implantação), gerando as entradas de abertura do estoque.

 4. **Compras:** pedido ao fornecedor (itens, condição e prazo), recebimento parcial ou total, entrada automática no estoque, geração de conta a pagar e importação opcional de XML de NF-e de entrada. Cada compra é classificada como insumo alimentício, bebida, material de consumo, equipamento/patrimônio ou despesa operacional, com efeitos próprios no estoque e no financeiro.

 5. Sugestão automática de compra pelo estoque mínimo e pela lista de compras agrupada dos eventos confirmados.

 6. Relatórios: posição de estoque, curva ABC, giro, perdas, itens a vencer e histórico.

Testes: saldo após movimentações; recebimento parcial; alerta de validade; inventário de alimentos, bebidas e descartáveis; inventário de utensílios/equipamentos; baixa de lote por validade; requisição e baixa vinculadas ao evento; reserva para eventos simultâneos; devolução de sobras; e divergência aprovada com auditoria.

# ETAPA 9 --- Buffet: agenda de festas, eventos e pacotes

A **Agenda de Festas e Eventos** é o coração operacional do ZiNC Buffet.

 1. **Cadastro e agendamento do evento:** código único, cliente responsável (permitindo vários eventos para o mesmo cliente), homenageado(s)/aniversariante/noivos, tipo de evento (casamento, 15 anos, festa infantil, aniversário adulto, corporativo, formatura e outros), data do evento (permitindo cadastrar com meses ou anos de antecedência), horários de montagem/chegada da equipe, início da festa, serviço de buffet e encerramento, local (salão próprio do buffet, residência do cliente, espaço/chácara de terceiros) com endereço, distância e observações de acesso, quantidade contratada de convidados (adultos, crianças e staff/fornecedores), valor por pessoa, valor total do buffet e observações.

 2. **Ciclo de status do agendamento:** Orçamento, Negociação, Contrato enviado, Aguardando assinatura, Confirmado (data reservada), Em produção, Realizado, Pós-evento, Finalizado (financeiramente fechado) e Cancelado, com transições permitidas e histórico completo.

 3. **Calendário inteligente mensal e anual:** visualização clara das datas livres, datas pré-reservadas (orçamento em negociação) e datas confirmadas; **alertas automáticos de CONFLITO** de data, horário, salão ou capacidade operacional; cartões exibindo data, cliente, tipo de evento, convidados, horário e situação do contrato e do financeiro.

 4. **Cardápios e pacotes do evento:** seleção de pacote pronto ou montagem personalizada (formato coquetel, almoço ou jantar, prato principal, acompanhamentos, bolo com massa e recheio, doces, sobremesas, bebidas e extras contratados); cálculo automático das quantidades e valores pelo número de convidados; cálculo em tempo real do custo estimado e da margem usando as fichas técnicas.

 5. **Convidados e organização de salão:** lista de convidados com confirmação online (link de RSVP), restrições alimentares (alergias, intolerâncias, vegetariano/vegano), organização de mesas e assentos e check-in opcional por QR Code na recepção do evento.

 6. **Tela de eventos organizada:** visão geral em abas (Agenda/Calendário, Lista de Eventos, Pacotes e Cardápios) e detalhe completo do evento em abas (Resumo e Cardápio, Convidados e Mesas, Produção e Compras, Equipe e Logística, Execução Dia D, Financeiro do Evento, Pós-evento).

Testes: cálculo por convidados (adulto/criança), transições de status, cadastro com antecedência de meses/anos, bloqueio/alerta de conflito de agenda e margem pelo cardápio.

# ETAPA 10 --- Contratos de Eventos (ZiNC Buffet)

 1. **Modelos editáveis** com variáveis (`{{cliente.nome}}`, `{{cliente.cpf_cnpj}}`, `{{cliente.endereco}}`, `{{evento.tipo}}`, `{{evento.data}}`, `{{evento.horario}}`, `{{evento.local}}`, `{{evento.convidados}}`, `{{evento.valor_por_pessoa}}`, `{{cardapio}}`, `{{servicos_extras}}`, `{{valor_total}}`, `{{forma_pagamento}}`, `{{multa_cancelamento}}`, e os dados da empresa contratada vindos do cadastro: `{{empresa.razao_social}}`, `{{empresa.cnpj}}`, `{{empresa.endereco}}`, `{{empresa.responsavel_nome}}` e `{{empresa.responsavel_cpf}}`). Modelos exclusivos do Buffet: contrato de prestação de serviços de buffet para festas e eventos (casamentos, 15 anos, festas infantis, aniversários adultos, corporativo e outros). **Biblioteca de cláusulas** reutilizáveis e editáveis conforme permissão (cardápio e degustação, variação de número de convidados, horários e hora extra de festa, cancelamento e reagendamento, danos ao salão/utensílios, foro). Inclua modelo inicial de exemplo e o aviso: o texto deve ser revisado por um advogado.

 2. **Detalhamento completo no contrato:** dados pessoais e endereço do cliente; tipo de evento, data, horários, quantidade de convidados, valor por pessoa e valor total; cardápio discriminado (**coquetel, almoço ou jantar, prato principal, acompanhamentos, bolo com massa e recheio, doces, sobremesas e bebidas**); extras contratados (**decoração, DJ, som e iluminação, Espaço Kids, bartender e outros**), cada item com descrição, quantidade, valor e observações, quando aplicável.

 3. **PDF profissional** (logo do Buffet, numeração exclusiva, resumo do evento, cardápio contratado, serviços adicionais, cronograma de parcelas e termo de aceite); visualizar, gerar, baixar e imprimir.

 4. **Assinatura e controle de versões:** aceite digital em tela (desenho) ou por link com código de confirmação por WhatsApp/e-mail, registrando data, hora, IP e hash do documento, com PDF final carimbado; opção de assinatura física com anexo do digitalizado. Registrar data de envio, status de assinatura e versões.

 5. **Aditivos e versões** ligados ao contrato original (ex.: aumento de convidados, inclusão de estação de drinks ou prorrogação de horário), recalculando saldo financeiro e necessidade de produção.

 6. **Ciclo de vida:** Rascunho → Aguardando assinatura → Ativo → Concluído ou Cancelado, com regras de cancelamento e distrato.

 7. **Integração automática ao confirmar:** manter contrato vinculado ao cliente e ao evento; após confirmação, alimentar automaticamente a **agenda**, a **ficha operacional** e o **financeiro**, sem redigitar nenhum dado.

 8. Tela de contratos com busca, filtros, eventos próximos e alerta de contratos sem assinatura.

Testes: variáveis do evento e cardápio completo, aditivo recalculando valores e convidados, regras de cancelamento e alimentação automática da agenda, ficha operacional e financeiro.

# ETAPA 11 --- Buffet: proposta comercial e pagamentos do cliente

 1. **Orçamentos integrados com PDF:** permitir registrar o orçamento com opções de cardápio/pacotes, gerar PDF bonito com identidade visual do Buffet e permitir **manter o PDF já utilizado pelo ZiNC Buffet anexado ao cadastro do cliente e do evento**; controle de versões da proposta.

 2. **Converter orçamento em contrato sem redigitação** (ETAPA 10): se o cliente fechar, converter automaticamente todos os dados do orçamento (cliente, evento, data, horários, local, convidados, cardápio, extras, valores e cláusulas) em contrato; registrar envio e assinatura; ao confirmar, alimentar agenda, ficha operacional e financeiro.

 3. **Controle de pagamentos dos clientes:** registrar valor total, entrada/sinal, parcelas, vencimentos e valores recebidos; informar data, valor, forma de pagamento (**Pix, dinheiro, transferência, cartão ou outra**) e **comprovante anexado**; permitir **pagamentos parciais e em datas diferentes**; calcular automaticamente total recebido, saldo devedor, parcelas vencidas, próximos vencimentos e percentual pago. **Pagamento só será considerado recebido após lançamento ou confirmação.** Link de pagamento (ETAPA 13).

 4. **Aditivos** por mudança no número de convidados ou inclusão de itens/serviços, recalculando saldo e parcelas futuras.

 5. Lembretes de vencimento e confirmação de festa com texto pronto de WhatsApp.

Testes: anexo de PDF de orçamento, conversão em contrato sem perda de dados, saldo após pagamentos parciais em datas diferentes, confirmação explícita de recebimento e aditivo de convidados.

# ETAPA 12 --- Buffet: produção, cozinha, escala de equipe e execução do evento

 1. **Ficha operacional e plano de produção da cozinha:** gerar a **ficha operacional automaticamente a partir do contrato** contendo cardápio (coquetel/almoço/jantar), prato principal, acompanhamentos, bolo (massa e recheio), doces, sobremesas, bebidas, restrições alimentares, extras contratados e observações; permitir **imprimir ou exportar a ficha operacional em PDF para cozinha e equipe**; cronograma por evento nas fases D-7/D-2, D-1 e Dia D com checklist por prato e ordem de produção em tela de tablet para a cozinha.

 2. **Lista de compras agrupada:** soma os insumos de vários eventos confirmados em um período, descontando o estoque disponível e reservas existentes, e gera a sugestão de compra (ETAPA 8). Use o nome "lista de compras agrupada" nos códigos e textos.

 3. **Equipe do evento:** escala por festa (garçons, copeiros, cozinheiros, churrasqueiro, bartender, recreadores, recepção com horário de chegada/saída e valor da diária), alerta de conflito de escala (mesmo profissional escalado em duas festas simultâneas), confirmação de presença, controle de presença no dia e fechamento do pagamento de diárias no financeiro.

 4. **Execução do Dia D:** cronograma detalhado da festa (timeline de montagem, recepção, entrada, jantar/almoço, parabéns/bolo, encerramento), checklists de utensílios, louças, equipamentos térmicos e insumos embarcados, logística de transporte (veículos e horários) e contatos de emergência do cliente e do local.

Testes: geração automática da ficha operacional em PDF a partir do contrato, lista de compras agrupada, escala sem conflito de horário e fechamento de diárias.

# ETAPA 13 --- Pagamentos: Pix e cartão

A documentação oficial do provedor é a fonte principal. Se não tiver certeza de um detalhe da API do Mercado Pago ou SumUp, diga que precisa ser conferido na documentação oficial em vez de inventar.

ARQUITETURA: interface `PaymentProvider` (`createPixCharge`, `getChargeStatus`, `cancelCharge`, `refund`, `createCardPayment`, `getPaymentStatus`) e `PaymentProviderConfig` desta empresa, com credenciais criptografadas.

 1. **MANUAL (padrão):** Pix por chave (copia e cola e QR Code BR Code EMV, com chave, nome do recebedor e cidade vindos do cadastro do ZiNC Buffet; confirmação manual ou por conciliação) e cartão em maquininha comum (bandeira, tipo, parcelas, NSU, últimos 4 dígitos).

 2. **MERCADO PAGO:** Pix com QR dinâmico e maquininha Point via API, em sandbox. Registre em `PENDENCIAS.md` que precisa de teste real.

 3. Estrutura pronta para novos provedores sem mexer na tela de recebimentos.

CONFIRMAÇÃO por consulta periódica (polling) e, opcionalmente, webhook em endereço público configurável. A tela mostra o QR do Pix com contagem regressiva e status ao vivo.

FUNÇÕES: link de pagamento (Pix ou cartão) para sinais e parcelas de contratos de eventos; parcelamento; estorno total ou parcial com permissão e auditoria; taxas por forma de pagamento para o valor líquido e a previsão de recebimento; conciliação com o extrato do provedor; relatório de recebimentos por forma de pagamento.

SEGURANÇA: nunca guardar número de cartão nem CVV; só tokens e IDs; credenciais criptografadas; logs sem dados sensíveis; idempotência (nunca cobrar duas vezes).

Testes: provedor simulado (pago, expirado, cancelado, estorno e falha de rede).

## Complemento obrigatório --- cadastro e operação de maquininhas de cartão

O sistema deve permitir cadastrar **qualquer maquininha/terminal de cartão**, independentemente da marca ou adquirente. A SumUp é a opção prioritária para integração, mas não pode ser a única opção disponível.

 1. Criar cadastro de terminais do ZiNC Buffet: apelido/nome de identificação, marca, modelo, adquirente/provedor, número de série ou identificador (quando aplicável), estabelecimento/conta vinculada, local de uso (escritório comercial, atendimento externo), formas aceitas (débito, crédito, voucher quando aplicável), limites de parcelas, taxas por modalidade e parcela, prazo de recebimento, status (ativa, inativa, manutenção), observações e usuário responsável.

 2. Permitir cadastrar várias maquininhas da mesma marca e várias marcas diferentes. Não limitar a quantidade de terminais.

 3. **SumUp como integração prioritária:** criar adaptador próprio `SumUpPaymentProvider` e tela de configuração dedicada. Usar somente API, SDK, métodos de pareamento e recursos documentados oficialmente pela SumUp. Não inventar endpoints nem afirmar que todo modelo físico permite integração. Se um modelo não oferecer integração direta, permitir operação manual assistida com registro da transação.

 4. **Outras marcas:** suportar cadastro e uso manual de qualquer terminal (por exemplo, terminais de outras adquirentes), sem exigir API. Deixar arquitetura preparada para novos adaptadores oficiais no futuro.

 5. Em cada recebimento de evento, registrar terminal utilizado, marca/adquirente, modalidade, número de parcelas, valor bruto, taxa aplicada, valor líquido estimado, NSU, código de autorização, bandeira, últimos quatro dígitos somente se fornecidos pelo comprovante/terminal, data da transação e previsão de recebimento. Nunca armazenar número completo do cartão nem CVV.

 6. Nas telas de recebimento de contratos/eventos, permitir selecionar a maquininha cadastrada. Mostrar somente terminais ativos e compatíveis com a modalidade escolhida. Permitir pagamento dividido entre dinheiro, Pix e uma ou mais maquininhas.

 7. Relatórios por terminal, marca/adquirente, modalidade, taxas, parcelas, valores brutos/líquidos, transações canceladas e estornos. Conciliação com extrato/relatório do provedor quando disponível.

 8. Se a integração não puder confirmar automaticamente a transação, permitir confirmação manual com registro do operador e evidência/comprovante, mantendo status claro (pendente, aprovado, recusado, cancelado, estornado, aguardando conciliação).

 9. Credenciais e tokens criptografados; logs sem dados sensíveis; idempotência para evitar cobranças duplicadas; permissões para configurar terminais, estornar e consultar relatórios.

10. Testes automatizados com provedor simulado para pagamento aprovado, recusado, expirado, cancelado, estornado, falha de rede, taxa por modalidade e seleção de terminal. Integração real SumUp deve ficar marcada em `PENDENCIAS.md` até teste com conta e equipamento reais.

# ETAPA 14 --- Buffet: base única financeira por festa e fechamento do evento

Criar uma tela principal de **lançamento financeiro por evento/festa** como **base única de dados**: ela será a fonte direta de todos os fechamentos e relatórios, sem exigir que a proprietária digite os mesmos dados novamente em relatórios separados.

 1. **Dados gerais do evento:** data da festa, tipo de evento, **quantidade real de convidados** presentes/apurados, valor por pessoa e **valor total do buffet** ($\text{quantidade real de convidados} \times \text{valor por pessoa}$, conforme regra comercial do evento).

 2. **Receitas e recebimentos:** receitas vinculadas ao evento vindas dos pagamentos do cliente (ETAPA 11), exibindo valores recebidos e pendentes, datas, formas de pagamento e comprovantes.

 3. **Despesas da operação compartilhada (lançadas uma a uma):**

    * **Comida e bebida:** permitir lançar um ou vários lançamentos, com descrição, data, valor e **comprovante anexado** (podendo puxar de compras lançadas sem duplicar).

    * **Mão de obra:** permitir lançar equipe, função, data, valor e **comprovante anexado** (podendo puxar das escalas/diárias fechadas sem duplicar).

    * **Outras despesas compartilhadas:** despesas expressamente classificadas como pertencentes à operação compartilhada, com descrição, data, valor e comprovante.

    * **Despesa da estrutura do espaço (30%):** calculada automaticamente em **30% sobre o valor total do buffet** ($\text{valor total do buffet} \times 30\%$), representando a estrutura física e mobiliário pertencentes à proprietária. **Regra crítica:** os 30% incidem exclusivamente sobre o valor total do buffet (nunca sobre serviços extras), são subtraídos uma única vez e **não devem ser somados à receita dos extras nem usados como base para calcular os próprios 30%**.

 4. **Pix, adiantamentos e movimentações de caixa:**

    * Registrar cada **Pix enviado para compras**: data, valor, destinatário, finalidade, **festa vinculada** e comprovante.

    * Registrar outros valores enviados ou recebidos, classificando explicitamente o motivo: **adiantamento para compras**, **pagamento de lucro**, **reembolso** ou outro motivo, sempre com responsável identificado pelo nome cadastrado.

    * Registrar prestação de contas das compras, despesas efetivamente pagas com esse dinheiro, saldo ainda disponível e eventuais devoluções.

    * **Regra anti-duplicação:** **um Pix ou adiantamento enviado NÃO é despesa** (é movimentação de caixa); a despesa é somente o gasto efetivo comprovado. Nunca duplicar uma despesa quando o dinheiro adiantado paga uma compra já lançada.

 5. **Serviços extras exclusivos da proprietária:**

    * Registrar decoração, DJ, som e iluminação, bartender, Espaço Kids e outros serviços extras do evento.

    * Para cada extra, registrar: **valor cobrado do cliente, custo, pagamentos, despesas e resultado líquido**.

    * **Classificação explícita obrigatória:** cada lançamento financeiro do evento deve ser classificado como **operação compartilhada** ou **extra exclusivo da proprietária**. Os extras ficam totalmente fora da base dos 30% da estrutura e fora da divisão do lucro da parceria.

 6. **DRE do evento:** receita do buffet, despesas de comida/bebida, mão de obra, estrutura (30%), outras despesas compartilhadas, extras (separados), impostos e lucro ou prejuízo, com **memória de cálculo** visível e gráfico 2D.

 7. **Fechamento da festa:** marcar como conferido e fechado; **bloqueia a edição comum**; mantém histórico de versões; qualquer correção posterior exige permissão, gera registro de auditoria e nova versão; só o Dono reabre; status Finalizado. Gera o PDF do fechamento, com registro da data de envio.

 8. **Pós-evento:** conferência de retorno de utensílios/equipamentos e eventuais avarias, destino das sobras e pesquisa de satisfação enviada ao cliente por link (avaliação da comida, serviço de salão, pontualidade e organização).

Testes: DRE do evento, cálculo exato dos 30% apenas sobre o buffet sem recursividade, rateio exato de centavos, Pix/adiantamento sem duplicar despesa, separação entre operação compartilhada e extras exclusivos, bloqueio após fechamento e auditoria da correção.

# ETAPA 15 --- Parceria com sócia e dois fechamentos automáticos (ZiNC Buffet)

Ative por uma configuração "Módulo Parceria" no ZiNC Buffet (configurável pelo Dono; percentuais editáveis no cadastro, com padrão de **30%** para estrutura e **50% / 50%** para divisão do lucro).

 1. **Regras financeiras obrigatórias da parceria:**

    * **Receita e base de cálculo:** exclusivamente o **valor total do buffet** ($\text{quantidade real de convidados} \times \text{valor por pessoa}$). Os serviços extras ficam fora dessa receita.

    * **Repasse da estrutura (30%):** $\text{valor total do buffet} \times 30\%$, subtraído **uma única vez**. Aparece como despesa da estrutura no demonstrativo da parceria e como receita própria da proprietária, sem ser somado aos extras nem entrar na própria base de cálculo.

    * **Lucro da parceria:** $\text{valor total do buffet} - \text{30\% da estrutura} - \text{despesas de comida e bebida} - \text{mão de obra} - \text{outras despesas compartilhadas}$. Lucro positivo dividido pelo percentual combinado (padrão 50% para a proprietária e 50% para a parceira), com **regra de arredondamento de centavos** que garanta que as duas partes somem exatamente o lucro; se houver prejuízo, apresentar o resultado negativo para conferência.

    * **Resultado da proprietária:** $30\%\text{ da estrutura} + \text{participação de 50\% no lucro da parceria} + \text{resultado líquido dos serviços extras exclusivos} + \text{outros lançamentos próprios}$, exibindo todos os componentes separadamente.

 2. **Dois fechamentos automáticos a partir dos MESMOS lançamentos (ETAPA 14):** sem exigir preenchimento repetido, disponibilizar os botões **Gerar fechamento geral ZiNC** e **Gerar demonstrativo da parceria**:

    * **Relatório A — Fechamento geral ZiNC (privado, exclusivo da proprietária):** exibe a visão completa da festa: data, tipo da festa, quantidade de convidados, valor por pessoa e total do buffet; receitas recebidas e pendentes do cliente; despesas de comida, bebida, mão de obra, estrutura (30%) e outras despesas compartilhadas; Pix enviados, adiantamentos, compras, prestações de contas, saldos e acertos de caixa; 30% da estrutura, lucro total da parceria e participação de cada sócia; todos os serviços extras (valor cobrado, custo, despesas, pagamentos e resultado líquido); e resultado final da proprietária com memória de cálculo visível e edição autorizada.

    * **Relatório B — Demonstrativo da parceria (para enviar à sócia):** reproduz o quadro-resumo claro e discriminado apenas da operação compartilhada: data da festa, convidados, valor por pessoa e valor total do buffet; despesa de comida e bebida; despesa de mão de obra; despesa da estrutura do espaço (30% sobre o buffet); outras despesas compartilhadas; despesa total da parceria; lucro ou prejuízo da festa; lucro dividido por dois (participação de cada sócia); lista de cada Pix enviado para compras (com data, descrição e valor); total disponível em caixa para compras e operação; total das despesas efetivamente pagas com esse dinheiro; saldo de caixa, crédito ou débito e acerto final entre as partes. **Bloqueio de sigilo obrigatório:** NÃO exibir no demonstrativo da parceria nenhum valor cobrado por decoração, DJ, bartender, Espaço Kids, som e iluminação ou outro extra exclusivo da proprietária, nem custos/lucros desses extras, nem o resultado financeiro geral da proprietária.

 3. **Fluxo de geração, envio e fechamento:** pré-visualizar na tela, gerar PDF profissional, baixar, imprimir, registrar a data de envio à sócia, marcar como conferido e fechado, manter histórico de versões e bloquear edição comum após fechamento (qualquer correção posterior exige permissão e gera registro de auditoria).

 4. **Lógica detalhada de conciliação de Pix e caixa:** separar rigorosamente três conceitos: **(1) despesas efetivas da festa**, **(2) dinheiro adiantado/disponibilizado para compras** e **(3) participação no lucro devida a cada sócia**:

    * $\text{Total disponibilizado para compras} = \text{soma dos Pix e outros adiantamentos classificados como dinheiro para compras} \pm \text{devoluções e saldos anteriores registrados}$.

    * $\text{Saldo de caixa para compras} = \text{total disponibilizado para compras} - \text{despesas efetivamente pagas com esse caixa}$, indicando claramente se existe **dinheiro sobrando** ou **falta de caixa**.

    * $\text{Participação de cada sócia} = \text{lucro da parceria} \div 2$ (com centavos somando exatamente o lucro).

    * $\text{Acerto final} = \text{participação de lucro ainda não paga} + \text{reembolsos ou valores de caixa devidos à pessoa} - \text{pagamentos e adiantamentos já classificados como pagamento de lucro}$, sem duplicar compras ou despesas. Um Pix para compras nunca é tratado como pagamento de lucro, a menos que seja explicitamente classificado assim. Exibir separadamente o **saldo de compras/caixa** e o **saldo da participação no lucro**, apresentando depois o **acerto líquido** e explicando sua composição linha a linha.

Testes: exemplo numérico completo cobrindo todos os cálculos (documentar os valores), arredondamento exato de centavos na divisão por 2, cálculo de sobra/falta de caixa para compras, acerto final distinguindo Pix de compras vs. pagamento de lucro, extras totalmente fora da base e validação de que o PDF/JSON do Demonstrativo da Parceria não contém nenhum dado dos extras ou do resultado privado da proprietária.

# ETAPA 16 --- Financeiro avançado (ZiNC Buffet)

 1. **Conciliação bancária** com importação de extrato OFX/CSV e sugestão de correspondências.

 2. **Cobrança:** lista de parcelas em atraso de clientes, lembretes por WhatsApp (texto pronto), link de pagamento, renegociação e bloqueio de cliente inadimplente para novos eventos conforme regra e permissão.

 3. **Comissões** de consultores comerciais por proposta fechada e contrato de evento, com fechamento e pagamento.

 4. **Relatórios:** DRE do ZiNC Buffet, por evento e por categoria; fluxo de caixa realizado e projetado (12 meses, considerando os eventos futuros já contratados); balancete simplificado; contas a pagar e a receber por período; rentabilidade média por tipo de festa e por pacote. Gráficos 2D com a visualização Gráfico/Tabela.

 5. **Fechamento mensal:** travar o período (só o Dono reabre), com registro na auditoria.

 6. **Exportação para o contador:** CSV/Excel de lançamentos por período. Não implementar folha de pagamento nem escrituração contábil.

Testes: conciliação, comissões e fechamento de período.

# ETAPA 17 --- CRM e atendimento comercial de eventos (ZiNC Buffet)

 1. **Leads de eventos:** origem (Instagram, indicação, Google, feira de noivas), tipo de evento desejado (aniversário, casamento, 15 anos, corporativo), data pretendida da festa, número estimado de convidados, valor estimado, consultor responsável e histórico de atendimentos.

 2. **Funil comercial em kanban** colorido (Novo Lead, Primeiro Contato, Degustação/Visita Agendada, Proposta Enviada, Negociação, Festa Fechada, Perdido) com arrastar e soltar, motivo de perda (ex.: data indisponível, preço, fechou com concorrente) e tempo por etapa. Fechar um lead cria automaticamente o pré-cadastro do evento/proposta.

 3. **Agenda comercial:** tarefas, lembretes de follow-up, agendamento de degustações e visitas técnicas ao salão, com notificações.

 4. **Comunicação:** mensagens prontas com variáveis (nome, data da festa, pacote, link da proposta) e botão "abrir no WhatsApp" (wa.me); camada preparada para a API oficial do WhatsApp Business no futuro, sem implementá-la agora.

 5. **Desempenho comercial:** metas da equipe comercial, ranking de consultores e taxa de conversão por origem e tipo de festa.

 6. **Relacionamento pós-festa:** lembrete automático de aniversariantes (para oferecer a festa do próximo ano) e clientes antigos para campanhas de fidelização.

Testes: movimentação no funil, agendamento de degustação, conversão de lead em evento e lembrete de aniversário.

# ETAPA 18 --- Logística de eventos e operação de campo (ZiNC Buffet)

 1. **Veículos do Buffet** (placa, modelo, capacidade térmica/carga, manutenção e documentos com vencimento) e motoristas.

 2. **Agenda logística de eventos:** transporte de alimentos, bebidas, louças, rechauds e equipe para eventos externos (chácaras, residências, salões de terceiros) com janela de horário, endereço, responsável, checklist de carga/utensílios e status; lista, calendário e mapa simples.

 3. **Comprovante de montagem e entrega no local do evento:** checklist de conferência dos equipamentos e insumos entregues no salão/espaço, registro de avarias pré-existentes ou pós-evento com fotos e assinatura do responsável pelo local/evento.

 4. **Escalas operacionais:** garçons, copeiros, cozinha, churrasqueiro, bartender, recreadores e freelancers, com disponibilidade por data, bloqueio de conflito de horário, confirmação por WhatsApp, registro de presença, diárias e horas extras.

 5. **App web para celular (PWA, acessível pelo IP do servidor)** para chef de cozinha, líder de salão e motorista: ficha técnica/operacional do evento do dia, checklist de equipamentos e insumos, lista de convidados/restrições alimentares e registro de presença da equipe, funcionando com sinal fraco e sincronizando depois.

Testes: conflito de escala, fechamento de diárias e checklist de transporte de evento externo.

# ETAPA 19 --- Dashboard principal, relatórios e aprovações do Buffet

O painel mostra somente dados do ZiNC Buffet.

 1. **Dashboard principal do Buffet:**

    * Total de festas contratadas, previstas no mês, realizadas e canceladas.

    * Próximas festas e eventos aguardando fechamento financeiro.

    * Contratos enviados, aguardando assinatura e confirmados.

    * Valores contratados, recebidos e pendentes; despesas e lucro apurado.

    * **Resultado da proprietária, resultado da parceria e serviços extras vendidos** exibidos de forma clara e separada.

 2. **Filtros:** mês, ano, período personalizado, tipo de evento (casamento, 15 anos, festa infantil, aniversário adulto, corporativo e outros) e situação.

 3. **Gráficos 2D:** comparação ao período anterior, sazonalidade de festas por mês e atualização automática, com opção de visualizar os mesmos dados em tabela.

 4. **Indicadores:** margem líquida por evento, custo médio por convidado, índice de desperdício de insumos, nota média na pesquisa de satisfação, rentabilidade por pacote/cardápio e desempenho da equipe.

 5. **Central de aprovações:** descontos acima do limite, alteração gratuita de convidados acima da tolerância, cancelamentos de festas, estornos, compras de insumos acima de um valor, reabertura de período ou de festa fechada e ajustes de estoque; o Dono aprova pelo painel, inclusive no celular.

 6. Alertas configuráveis (ex.: festa confirmada sem contrato assinado faltando 15 dias, parcela em atraso antes do evento); relatórios exportáveis em PDF e Excel com filtros salvos e envio agendado por e-mail.

Testes: cálculo dos indicadores do Buffet, separação dos resultados da proprietária/parceria/extras e fluxo de aprovação.

# ETAPA 20 --- Nota fiscal de serviços e operações do Buffet (NFS-e e NF-e)

Camada FISCAL por adaptador, sem criar regras tributárias do zero.

 1. Interface `FiscalProvider` com **NFS-e** (prestação de serviços de buffet e organização de eventos) e **NF-e** (quando aplicável ao fornecimento de alimentos/bebidas ou devoluções, conforme orientação do contador), implementada para um serviço de emissão por API (Focus NFe ou PlugNotas). Se tiver dúvida de um detalhe da API, diga que precisa ser conferido na documentação oficial; use homologação.

 2. **Configuração desta empresa:** dados cadastrais (CNPJ, inscrições, endereço e regime tributário) puxados do cadastro do ZiNC Buffet (ETAPA 3), mais ambiente, token, certificado A1 enviado ao provedor, série e código de serviço municipal (LC 116). O Buffet emite exclusivamente com o próprio CNPJ.

 3. Perfis tributários por serviço/operação (código de serviço, CFOP, CST/CSOSN, NCM e alíquotas) configuráveis, nunca fixos no código, incluindo os campos da reforma tributária (CBS e IBS) quando definidos.

 4. Separação configurável entre serviços de buffet e serviços extras/terceirizados conforme orientação do contador.

 5. Fluxo: emitir, acompanhar, reenviar, cancelar, carta de correção/substituição; guardar XML e PDF da nota; enviar ao cliente por e-mail/WhatsApp.

 6. Contingência: se a emissão falhar por instabilidade do provedor/prefeitura, a recebimento conclui e a nota vai para fila de reenvio com alerta.

 7. Aviso: a configuração fiscal deve ser validada pelo contador antes de produção.

Testes: provedor simulado (autorizada, rejeitada, cancelada e fila de contingência).

# ETAPA 21 --- Backup, segurança, atualização assistida e instaladores finais

 1. **Backup:** automático diário do banco e dos anexos do ZiNC Buffet, retenção configurável, cópia para pasta escolhida (pen drive, HD ou rede) e opcionalmente nuvem; backup manual com um clique; restauração guiada com verificação de integridade. O banco pertence exclusivamente ao ZiNC Buffet, e backup e restauração ficam restritos ao Dono. Tela "Backup e segurança" bonita, com data do último backup e botão grande.

 2. **ATUALIZAÇÃO ASSISTIDA VIA GITHUB:**

    * O código-fonte fica em repositório privado próprio do Buffet; os instaladores do Buffet são publicados em um **repositório público só de releases** (ex.: `zinc-buffet-releases`), porque o app instalado não deve carregar chave de acesso a repositório privado.

    * Workflow `release.yml`, disparado ao publicar uma Release no GitHub: a **versão vem do nome da tag** (ex.: `v0.2.0`), gera `.exe` (Windows) e `.deb` (Linux/Pop!\_OS) com `electron-updater` e publica os instaladores e o `latest.yml` no repositório de releases, usando uma chave guardada nos segredos do GitHub. Escreva o PASSO A PASSO para leigos: criar o repositório de releases, criar a chave e cadastrar o segredo, sincronizar o código do AI Studio com o GitHub e publicar uma Release pelo site.

    * No app instalado: verificar ao abrir e a cada poucas horas; mostrar aviso bonito "Nova versão X disponível" com as novidades (texto da Release) e os botões **Atualizar agora** e **Depois**; só Dono e administrador aprovam.

    * Ao aprovar: **backup automático** (banco e anexos) → download → instalação → reinício → migração do banco; **se a migração falhar, restaurar o backup sozinho** e avisar. Manter os últimos backups de atualização.

    * **Mesma versão em todos os computadores:** o servidor informa a versão; um cliente com versão diferente mostra "atualize este computador" e não deixa usar até igualar.

    * No `.deb`, a atualização pede a senha de administrador; confira se a versão do `electron-builder` e do `electron-updater` usadas suportam `.deb` e registre em `PENDENCIAS.md`. Sem certificado de assinatura, o Windows pode mostrar aviso de segurança.

    * Registrar em `PENDENCIAS.md` que isso só se valida publicando duas versões (ex.: 0.1.0 e 0.1.1) e atualizando de uma para a outra.

 3. **Segurança:** HTTPS opcional na rede local (certificado autoassinado), rate limit, cabeçalhos seguros, criptografia de campos sensíveis, política de senha, sessões com expiração, logs de acesso e checagem de vulnerabilidades no CI.

 4. **LGPD (ZiNC Buffet):** exportar e anonimizar dados de um cliente ou convidado, registro de consentimento e política de retenção.

 5. **Acesso remoto entre unidades ou computadores autorizados do ZiNC Buffet:** guia para configurar uma VPN (por exemplo Tailscale) para o computador do salão ou escritório usar o modo Cliente com segurança. Registrar como "precisa de teste real".

 6. **Instaladores finais:** `.exe` (NSIS) e `.deb` gerados via GitHub Actions com ícone âmbar, versão, assistente em português, atalhos e desinstalador que preserva os dados; assinatura de código quando houver certificado; teste em Windows 10/11 e Pop!\_OS (pendência para o usuário baixar do GitHub e testar).

 7. **Modo suporte:** tela de diagnóstico (versão, banco, impressoras, conexão com o servidor e provedores) integrada ao diagnóstico da ETAPA 4, com exportação de logs.

 8. **Documentação:** guia de instalação para leigos (incluindo o assistente de primeira configuração e como baixar/instalar os `.exe` e `.deb` gerados pelo GitHub Actions), guia do administrador, guia comercial de eventos e guia de cozinha/operação do Buffet.

Testes: backup e restauração de ponta a ponta, atualização com migração e reversão, e checagem de versão cliente x servidor.

# ETAPA 22 --- Revisão final de qualidade e polimento visual

Sem criar funcionalidades novas.

 1. Leia todos os arquivos de `docs/registro/` e confira, módulo por módulo: todo modelo Prisma usado existe; toda rota chamada pelo front existe com o mesmo método, caminho e formato; toda função do `@zinc/shared` importada existe com a mesma assinatura. Liste cada inconsistência e corrija os arquivos afetados.

 2. **Varredura de escopo e termos proibidos** em código, textos, PDFs e documentos: garantir zero referência a loja de varejo, PDV de balcão, aluguel de decoração ou multiempresa; garantir isolamento completo dos dados do ZiNC Buffet.

 3. **Polimento visual:** padronizar espaçamentos, paleta âmbar/laranja, ícones, estados vazios, carregamento e mensagens; conferir que toda tela está no registro de menus, aparece na busca Ctrl+K e em "Onde fica cada função?"; conferir os gráficos 2D, a visualização Gráfico/Tabela e o modo escuro nesta instalação.

 4. Desempenho (listas grandes, busca, calendário anual de festas e operação de eventos), acessibilidade e responsividade.

 5. **Testes Playwright completos do Buffet:** cadastro de insumos e ficha técnica → agendamento de festa com verificação de conflito de agenda → proposta com PDF anexado e conversão em contrato com assinatura → geração da ficha operacional e escala de equipe → lançamentos financeiros únicos por evento, Pix/adiantamentos sem duplicação, fechamento da festa (DRE) e geração dos dois relatórios (Fechamento Geral ZINC e Demonstrativo da Parceria sem vazar extras) → erro com "Copiar para a IA" → backup e restauração.

 6. **MODO DEMONSTRAÇÃO** com dados completos do ZiNC Buffet (clientes, fornecedores, insumos, receitas, cardápios, pacotes e festas agendadas/realizadas), usando um **banco SEPARADO** do banco real. Ao ativá-lo (Configurações → Sistema, só o Dono), o sistema mostra uma faixa bem visível `MODO DEMONSTRAÇÃO — dados fictícios` e nunca mistura nem altera o banco real; ao sair, volta ao banco real intacto. A instalação real nunca vem com dados fictícios.

 7. **ENTRADA EM OPERAÇÃO REAL ("Iniciar operação real"):** para quem testou no banco real antes de começar a operar. Botão exclusivo do Dono que faz **backup automático**, apaga os dados operacionais de teste (clientes, fornecedores, insumos, fichas técnicas, cardápios, eventos, contratos, escalas, financeiro, anexos e numerações de documentos), **mantém** o cadastro do ZiNC Buffet, usuários, perfis, configurações e modelos de contrato, exige digitar uma palavra de confirmação e registra na auditoria. Em seguida abre o **roteiro de implantação**: importar os cadastros reais, informar os saldos iniciais (ETAPAS 7 e 8), conferir e começar a operar. Testes: o modo demonstração não altera o banco real; "Iniciar operação real" faz o backup, preserva empresa, usuários, perfis e configurações e apaga só os dados operacionais.

 8. Manual do usuário por perfil (dono, comercial de eventos, financeiro, cozinha, salão e logística) e guia de primeiros passos dentro do sistema.

 9. Atualize `PENDENCIAS.md` com tudo o que ficou sem verificação real e os riscos conhecidos, e o pacote vivo.

# DEPOIS DE TERMINAR TODAS AS ETAPAS

Avise o usuário, em português, que o código foi escrito e que, como o Google AI Studio não gera instaladores `.exe` e `.deb` sozinho, ele precisa:

 1. Sincronizar/enviar o código para o repositório do **GitHub** e rodar/conferir o `ci.yml` (`pnpm -r typecheck`, `pnpm -r test` e resumo do GitHub Actions);

 2. Colar os erros reais na conversa (ou usar o botão "Copiar erro para a IA" do sistema) para você corrigir;

 3. Rodar o workflow de build/release no **GitHub Actions** para gerar os instaladores **`.exe` (Windows)** e **`.deb` (Linux / Pop!\_OS)** na nuvem, baixar os arquivos gerados e testar na prática com a impressora, o Mercado Pago/SumUp em sandbox, a VPN entre os endereços, a atualização via GitHub, o contador (fiscal) e o advogado (contrato).

# ORIENTAÇÃO FINAL PARA A IA QUE VAI DESENVOLVER

 1. Este MD é a especificação integral do **ZiNC Buffet**. Não procure implementar sistema de loja ou locação de decoração dentro dele.

 2. Antes de cada etapa, confira o escopo e os registros. Não omita itens, subtarefas, validações, telas ou testes.

 3. Quando um trecho disser "desta empresa", neste projeto significa **exclusivamente o ZiNC Buffet nesta instalação**, sem multiempresa.

 4. O cadastro da empresa deve ser real e editável pelo Dono. O modo demonstração usa dados fictícios em banco separado.

 5. A SumUp deve receber prioridade de integração, mas o sistema precisa aceitar cadastro e operação de terminais de qualquer marca, inclusive operação manual quando não existir integração oficial.

 6. Ao final de cada etapa, apresente: arquivos criados/alterados, testes que o usuário deve executar (no AI Studio/navegador e/ou via sincronização com GitHub Actions), o que deve aparecer na tela, pendências de teste real e sugestão de commit.

 7. Nunca declare que executou ou testou algo se não o fez.

 8. Ao concluir todas as etapas, informe que o código precisa ser sincronizado/executado e validado pelo usuário, seguindo os comandos do README e o GitHub Actions para gerar os instaladores `.exe` e `.deb`. Corrija os erros reais que ele trouxer.