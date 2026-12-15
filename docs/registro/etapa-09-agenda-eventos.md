# ETAPA 09 — Agenda de Festas e Eventos

**Status:** Concluída  
**Escopo:** ZiNC Buffet (empresa única) — Gestão completa de agenda e eventos de buffet: calendário mensal interativo com leitura de datas livres e múltiplas festas simultâneas, cadastro de salões próprios e espaços parceiros com capacidade e intervalo mínimo de limpeza, pré-reservas com prazo de validade e alerta de vencimento, detecção em tempo real e bloqueio transacional de conflitos de espaço/horário (`409 CONFLICT`, com autorização excepcional restrita a `events:approve`), vínculo automático com o histórico do cliente (`ClientEventRecord`) e centro de custo (`CostCenter`), ficha detalhada do evento com checklist pré-evento (`D-30` a `Dia D`), cronograma de horários do Dia D, lista de convidados/RSVP com check-in e alertas de restrições alimentares para a cozinha, anexos (layout/croqui) e contador ao vivo no menu lateral.

## O que foi construído

### 1. Pacote Compartilhado (`packages/shared`)
- `packages/shared/src/events.ts`:
  - Domínio completo da agenda do ZiNC Buffet: 10 tipos de festa (`EVENT_TYPES`), situações (`pre_reserva`, `confirmado`, `em_execucao`, `realizado`, `adiado`, `cancelado`), 4 modalidades de espaço (`salao_proprio`, `salao_parceiro`, `externo_cliente`, `corporativo_in_company`), modelo padrão de checklist (`D-30`..`Dia D`) e roteiro padrão do Dia D.
  - Funções puras testadas (`packages/shared/src/__tests__/events.test.ts`): `doTimeWindowsOverlap` (considerando intervalo de limpeza e eventos após meia-noite), `detectEventConflicts` (bloqueante no mesmo espaço/horário e aviso informativo em locais diferentes na mesma data), `isPreReservationExpired` e `shiftIsoDate`.
  - Esquemas Zod para eventos, espaços, checagem de conflitos, troca de status/adiamento, checklist, cronograma e convidados.
- `packages/shared/src/people.ts`: extensão de `ATTACHMENT_ENTITY_TYPES` com `BuffetEvent`.
- `APP_INFO.schemaVersion` atualizado para `'8'`.

### 2. Banco de Dados (`apps/server/prisma`)
- Novos modelos em `schema.prisma` e migração `20261214100000_etapa9_agenda_eventos`:
  - `EventVenue` (salões próprios e parceiros com capacidade e intervalo de limpeza)
  - `BuffetEvent` (`EVT-xxxx` — evento principal vinculado a cliente, pacote, consultor, espaço, centro de custo e `ClientEventRecord`)
  - `BuffetEventChecklistItem` (tarefas pré-evento `D-30`..`D+1`)
  - `BuffetEventTimelineItem` (cronograma do Dia D por horário e responsável)
  - `BuffetEventGuest` (lista de convidados, faixa etária, mesa, RSVP, check-in e restrições alimentares)
- `apps/server/src/services/bootstrap.ts`: semeia o `Salão Principal ZiNC Buffet` padrão caso não exista nenhum espaço cadastrado.

### 3. APIs e Serviços (`apps/server`)
- `apps/server/src/services/events.ts` e `apps/server/src/routes/events.ts`:
  - `POST /api/v1/events/check-conflicts`: validação em tempo real de sobreposição antes de salvar.
  - `GET/POST/PUT/DELETE /api/v1/events/venues`: gestão de salões próprios e parceiros.
  - `GET /api/v1/events/overview`, `GET/POST/PUT/DELETE /api/v1/events`, `POST /api/v1/events/:id/status`: criação, edição, confirmação de pré-reserva, início de execução, conclusão, adiamento com remarcação e cancelamento com liberação automática da data — mantendo sincronia com `ClientEventRecord`, `CostCenter` e trilha `AuditLog`.
  - Rotas de checklist, cronograma Dia D, convidados/restrições alimentares e `GET /api/v1/events/summary-badges` para atualizar o contador do menu lateral.

### 4. Interface Web (`apps/web`)
- Módulo ativado em **Eventos e Agenda → Agenda de Festas** (`EventsAgendaHub.tsx`):
  1. **Calendário Mensal** (`EventCalendarPanel.tsx`): grade mensal `Dom–Sáb` com filtros por espaço/situação, destaque para hoje, datas livres clicáveis, dias com eventos simultâneos e abertura direta da ficha do evento.
  2. **Lista de Eventos**: tabela pesquisável com filtros por situação, progresso do checklist, convidados, valor contratado e exportação CSV.
  3. **Finais de Semana & Conflitos**: disponibilidade rápida dos próximos 45 dias (sextas, sábados e domingos livres ou ocupados) para atendimento comercial.
  4. **Salões e Espaços** (`VenuesPanel.tsx`): cadastro de capacidade, intervalo entre festas e taxa base.
  5. **Ficha Completa do Evento** (`EventDetailModal.tsx`): 5 abas (Resumo & Ações de status/adiamento, Checklist pré-evento, Cronograma Dia D visual em `Timeline`, Convidados/RSVP/Restrições alimentares para a cozinha e Vínculos de Estoque/Financeiro + Anexos via `AttachmentManager`).
