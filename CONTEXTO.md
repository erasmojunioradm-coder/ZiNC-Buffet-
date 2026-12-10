# CONTEXTO.md — ZiNC Buffet ERP

## Identidade do sistema

- **Empresa atendida:** ZiNC Buffet (instalação exclusiva e autônoma).
- **Escopo:** gestão completa de festas e eventos (aniversários, festas infantis, 15 anos, casamentos, eventos corporativos, formaturas e confraternizações), propostas/orçamentos, contratos de buffet, cardápios, fichas técnicas, insumos, estoque, convidados, produção, cozinha, escala de equipe e fechamento financeiro por evento.
- **Tema visual:** âmbar (`#F59E0B`) com laranja de apoio, interface clara/escura, cantos de 12 a 16 px, acessível em computador e tablet.

## Regras inegociáveis de arquitetura e isolamento

1. **Sistema 100% independente:** não existe seletor de empresas, multiempresa, painel consolidado ou compartilhamento de banco, usuários, cadastros, estoque, financeiro, documentos, backups ou permissões com qualquer outro negócio.
2. **Escopo exclusivo de Buffet:** não incluir funções de loja de varejo, PDV de supermercado/balcão, aluguel de móveis/arcos de decoração ou encomendas de varejo.
3. **Stack obrigatória:** monorepo pnpm (`apps/desktop`, `apps/web`, `apps/server`, `packages/shared`), Electron + React + TypeScript + Fastify + Prisma + SQLite (modo WAL), Vitest e Playwright.
4. **Acesso ao banco:** somente `apps/server` acessa o SQLite. A interface web e o Electron comunicam-se apenas via API HTTP.
5. **Dois modos de execução no Desktop:**
   - **SERVIDOR:** inicia o servidor embutido na porta configurada (padrão `4310`) e abre a interface.
   - **CLIENTE:** conecta-se ao IP:porta do computador SERVIDOR da mesma empresa na rede local ou VPN.
6. **Dinheiro e datas:** valores monetários sempre em centavos inteiros (`BRL`); datas gravadas em UTC e exibidas no fuso `America/Sao_Paulo`.
7. **Segurança e auditoria:** validação com Zod na entrada da API, verificação de permissões no servidor, auditoria com usuário/data/antes-depois, exclusão lógica em cadastros.
8. **Modo demonstração separado:** dados fictícios de exemplo nunca devem ser misturados ao banco de produção real.
9. **Offline na rede local:** zero dependência de CDN externa em tempo de execução.
