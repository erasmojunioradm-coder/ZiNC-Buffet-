# ZiNC Buffet ERP — Pacote Vivo

**Última etapa concluída:** ETAPA 8 — Estoque, compras e inventário  
**Versão atual do sistema:** `0.1.0`  
**Versão atual do esquema de banco:** `7`

## Estado atual dos módulos

| Módulo | Etapa | Situação | Observações |
| --- | --- | --- | --- |
| Fundação do monorepo (`shared`, `server`, `web`, `desktop`) | 1 | Concluído | Scripts, ESLint, Prettier, Vitest, Prisma SQLite WAL e workflows GitHub Actions |
| Design System e experiência bonita | 2 | Concluído | Identidade visual Omie ERP (`#0099E5` / `#0B1E38` / `#F4F7FA`), viewport lock `100vh`, fontes offline, 8 itens no menu lateral, busca Ctrl+K, 21 componentes, 8 gráficos 2D |
| Empresa única, login, recuperação de senha, perfis e auditoria | 3 | Concluído | Assistente inicial (com botão 1-clique em dev/preview), Argon2id + cookie httpOnly, Esqueci minha senha, 8 perfis + matriz individual, funcionários separados, Meu perfil e AuditLog |
| Diagnóstico de erros ("Copiar para a IA") | 4 | Concluído | `requestId` em todas as rotas, log JSONL rotativo, `ErrorBoundary` global/rota, registro circular 50 eventos, sanitização obrigatória, tela "Algo deu errado", tela de servidor inacessível e aba Diagnóstico |
| Cadastros de pessoas (ZiNC Buffet) | 5 | Concluído | Clientes PF/PJ com checagem de duplicidade, múltiplos eventos/histórico, LGPD, Fornecedores, Equipe/Freelancers + Consultores/Comissões, Anexos genéricos (foto/PDF com compressão) e Importador CSV/Excel |
| Insumos, fichas técnicas, cardápios e serviços | 6 | Concluído | Insumos com conversão e perda, fichas técnicas com recálculo em cascata, pacotes de buffet, catálogo de serviços extras, importação CSV/Excel, reajuste %, duplicação, etiquetas de cozinha e relatório de consumo/desperdício |
| Financeiro base (Contas e fluxo) | 7 | Concluído | Plano de contas, centros de custo por festa/administrativo, contas a receber/pagar com parcelamento exato em centavos, multa/juros, baixa parcial/total com estorno, despesa avulsa, bancos/caixas/transferências, comprovantes anexados e implantação de saldos iniciais (manual e CSV/Excel) |
| Estoque, compras e inventário | 8 | Concluído | Lotes com validade e prioridade FEFO, estoque multi-localização, perdas e histórico de preços, utensílios/patrimônio com QR e depreciação, inventário físico (insumos/patrimônio) com aprovação, requisições e reservas por evento, compras com recebimento parcial/total integrado ao pagar, importação segura de NF-e XML, lista agrupada e Curva ABC |
| Agenda, Contratos, Propostas, Produção, Pagamentos, Fechamento, Parceria, CRM, Logística, Dashboard, Fiscal, Backup | 9–22 | Pendentes | A executar na ordem |

## Como o sistema funciona hoje

- Ao abrir pela primeira vez sem empresa configurada, o sistema exibe o **Assistente de Primeira Configuração** (3 passos: conta do Dono, dados do ZiNC Buffet e revisão final), com o atalho **"Preencher dados de teste (1 clique)"** em ambiente de desenvolvimento/pré-visualização.
- Após configurado, o acesso exige login com e-mail e senha (Argon2id + bloqueio temporário após 5 falhas), com botão visível **"Esqueci minha senha"** e suporte a recuperação segura pelo Dono.
- Em **Cardápios e Estoque → Cardápios e Fichas**, o usuário gerencia insumos com conversão compra/consumo e etiquetas de identificação para cozinha, fichas técnicas com cálculo automático de custo e perda, pacotes de Buffet com margem estimada, catálogo de serviços extras, importação CSV/Excel e relatório simulado de consumo e desperdício.
- Em **Cardápios e Estoque → Insumos e Estoque**, o usuário controla lotes com validade (**FEFO**), movimentações/perdas por local, requisições e reservas por evento (bloqueando conflito simultâneo), utensílios/patrimônio com etiquetas QR e exportação ao contador, inventário físico com aprovação gerencial (`inventory:approve`) e relatórios de Curva ABC, giro e perdas.
- Em **Cardápios e Estoque → Compras e Fornecedores**, o usuário cria pedidos de compra manualmente ou importando XML de NF-e (com bloqueio XXE), realiza recebimento parcial ou total gerando lotes, histórico de preços, recálculo das fichas técnicas e conta a pagar no financeiro, além de gerar a lista de compras agrupada para múltiplos eventos.
- Em **Financeiro → Contas e Fluxo**, o usuário acompanha o fluxo de caixa (semanal/mensal/anual), lança contas a receber/pagar parceladas ou despesas avulsas, registra baixas parciais/totais com cálculo de juros/multa e comprovante anexado, realiza estornos, transfere valores entre contas/caixas do ZiNC Buffet e implanta saldos iniciais.
- Toda requisição do servidor recebe `requestId` e registra logs JSONL sanitizados com rotação em disco; falhas na interface ou comunicação acionam o **ErrorBoundary** ou barra amigável com **Copiar erro para a IA** (sem expor dados pessoais, senhas ou tokens; pilha restrita a quem tem `diagnostics:view`).
- Em **Administração → Diagnóstico e Backup**, administradores consultam os últimos 100 erros, filtram, marcam como resolvido, copiam o relatório geral e exportam os logs.
