# ZiNC Buffet ERP — Pacote Vivo

**Última etapa concluída:** ETAPA 5 — Cadastros de pessoas (ZiNC Buffet)  
**Versão atual do sistema:** `0.1.0`  
**Versão atual do esquema de banco:** `4`

## Estado atual dos módulos

| Módulo | Etapa | Situação | Observações |
| --- | --- | --- | --- |
| Fundação do monorepo (`shared`, `server`, `web`, `desktop`) | 1 | Concluído | Scripts, ESLint, Prettier, Vitest, Prisma SQLite WAL e workflows GitHub Actions |
| Design System e experiência bonita | 2 | Concluído | Tokens âmbar/laranja, fontes offline, 8 itens no menu lateral, busca Ctrl+K, 21 componentes, 8 gráficos 2D |
| Empresa única, login, recuperação de senha, perfis e auditoria | 3 | Concluído | Assistente inicial (com botão 1-clique em dev/preview), Argon2id + cookie httpOnly, Esqueci minha senha, 8 perfis + matriz individual, funcionários separados, Meu perfil e AuditLog |
| Diagnóstico de erros ("Copiar para a IA") | 4 | Concluído | `requestId` em todas as rotas, log JSONL rotativo, `ErrorBoundary` global/rota, registro circular 50 eventos, sanitização obrigatória, tela "Algo deu errado", tela de servidor inacessível e aba Diagnóstico |
| Cadastros de pessoas (ZiNC Buffet) | 5 | Concluído | Clientes PF/PJ com checagem de duplicidade, múltiplos eventos/histórico, LGPD, Fornecedores, Equipe/Freelancers + Consultores/Comissões, Anexos genéricos (foto/PDF com compressão) e Importador CSV/Excel |
| Cardápio/Insumos, Financeiro, Estoque, Agenda, Contratos, Propostas, Produção, Pagamentos, Fechamento, Parceria, CRM, Logística, Dashboard, Fiscal, Backup | 6–22 | Pendentes | A executar na ordem |

## Como o sistema funciona hoje

- Ao abrir pela primeira vez sem empresa configurada, o sistema exibe o **Assistente de Primeira Configuração** (3 passos: conta do Dono, dados do ZiNC Buffet e revisão final), com o atalho **"Preencher dados de teste (1 clique)"** em ambiente de desenvolvimento/pré-visualização.
- Após configurado, o acesso exige login com e-mail e senha (Argon2id + bloqueio temporário após 5 falhas), com botão visível **"Esqueci minha senha"** e suporte a recuperação segura pelo Dono.
- Toda requisição do servidor recebe `requestId` e registra logs JSONL sanitizados com rotação em disco; falhas na interface ou comunicação acionam o **ErrorBoundary** ou barra amigável com **Copiar erro para a IA** (sem expor dados pessoais, senhas ou tokens; pilha restrita a quem tem `diagnostics:view`).
- Em **Administração → Diagnóstico e Backup**, administradores consultam os últimos 100 erros, filtram, marcam como resolvido, copiam o relatório geral e exportam os logs.
