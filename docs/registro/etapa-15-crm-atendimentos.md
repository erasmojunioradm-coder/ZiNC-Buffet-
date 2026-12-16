# ETAPA 15 — CRM e Atendimentos (ZiNC Buffet)

## O que foi construído

1. **Regras do Funil CRM e Previsão Comercial (`packages/shared/src/crm.ts`):**
   - Etapas exclusivas de vendas de buffet: **Novo contato**, **Qualificado / Orçando**, **Degustação agendada**, **Proposta enviada**, **Em negociação**, **Fechado / Ganho** e **Perdido**.
   - Cálculo de probabilidade por etapa/temperatura (`Quente`, `Morno`, `Frio`), previsão ponderada de pipeline, taxa de conversão, degustações agendadas e fila de retornos em atraso.
   - Gerador offline de link/mensagem de acompanhamento via **WhatsApp** (`buildWhatsAppFollowUpLink`) e validação Zod para leads, interações, degustações e conversões.

2. **Banco de Dados, Integração com Agenda/Propostas e APIs (`apps/server`):**
   - Modelos `CrmLead` (`CRM-xxxx`) e `CrmInteraction` no `schema.prisma` (versão de esquema `14`) com migração `20261216140000_etapa15_crm_atendimentos`.
   - Checagem em tempo real de disponibilidade da data e salão pretendidos diretamente contra a **Agenda de Festas** (`BuffetEvent`).
   - Conversão atômica do atendimento em **Cliente** (`Client`), **Proposta Comercial** (`PROP-xxxx`) e/ou pré-reserva na **Agenda de Festas** (`EVT-xxxx`), com trilha de auditoria e suporte a anexos (`CrmLead`).
   - Exportação CSV consolidada em UTF-8 (`;`).

3. **Interface Web (`apps/web`):**
   - Hub **Eventos e Agenda → CRM e Atendimentos** (`/eventos?aba=crm`) com KPIs do funil, alternância entre **Funil Kanban**, **Lista completa** e **Agenda de Degustações e Retornos**, filtros por temperatura/consultor e modal de atendimento com linha do tempo, degustação, conversão e anexos.

4. **Testes e Qualidade:**
   - Testes unitários em `packages/shared/src/__tests__/crm.test.ts` e integração em `apps/server/src/__tests__/crm.test.ts`.
   - `npm run check:isolation` validando exclusividade integral do **ZiNC Buffet**.
